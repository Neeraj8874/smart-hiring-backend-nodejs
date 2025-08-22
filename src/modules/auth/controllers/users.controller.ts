import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getMsalApp, OIDC_SCOPES } from "../../../middleware/auth/msal";
import { prisma } from '../../../config/db'; // Adjust based on your setup
import { errorResponse, successResponse } from '../../../utils/response';
import { isValidEmail, isValidPassword } from '../../../utils/validators';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { AUTH_MESSAGES, ERROR_MESSAGES } from '../../../constants/messages';
import { RoleName } from '@prisma/client';
import { challengeFromVerifier, generateVerifier } from '../../../middleware/auth/pkce';
const msalApp = getMsalApp();
const DEFAULT_ROLE_KEY = process.env.DEFAULT_ROLE_KEY || "TALENT_ACQUISITION";

// Login
export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  try {
    // Validate Email ID
    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Fetch User with roles
    const user = await prisma.user.findUnique({
      where: { email, isActive: true },
      include: {
        loginAttempt: true,
        userRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                key: true,
                isActive: true
              }
            }
          }
        }
      },
    });

    // Check if user exists
    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Check if user has any active roles
    const activeRoles = user.userRoles.filter(ur => ur.role.isActive);
    if (activeRoles.length === 0) {
      errorResponse(res, {}, {}, 'No active roles assigned to user', HTTP_STATUS.FORBIDDEN);
      return;
    }

    // Lock account if user attempts wrong password multiple times
    const attempt = user.loginAttempt;

    if (attempt?.isLocked) {
      const now = new Date();
      if (attempt.lockExpiresAt && attempt.lockExpiresAt > now) {
        const waitTime = Math.ceil((attempt.lockExpiresAt.getTime() - now.getTime()) / 60000);
        errorResponse(res, {}, {}, `Account locked. Try again in ${waitTime} minute(s)`, HTTP_STATUS.FORBIDDEN);
        return;
      }

      await prisma.userLoginAttempt.update({
        where: { userId: user.id },
        data: {
          isLocked: false,
          failedAttempts: 0,
          lockExpiresAt: null,
          lastFailedAt: null,
        },
      });
    }

    // Validate Password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      const newAttempts = (attempt?.failedAttempts || 0) + 1;
      if (newAttempts >= 3) {
        const lockUntil = new Date(Date.now() + 10 * 60 * 1000);
        await prisma.userLoginAttempt.upsert({
          where: { userId: user.id },
          update: {
            failedAttempts: newAttempts,
            isLocked: true,
            lockExpiresAt: lockUntil,
            lastFailedAt: new Date(),
          },
          create: {
            userId: user.id,
            failedAttempts: newAttempts,
            isLocked: true,
            lockExpiresAt: lockUntil,
            lastFailedAt: new Date(),
          },
        });

        errorResponse(res, {}, {}, 'Account locked due to too many failed login attempts. Try again later.', HTTP_STATUS.FORBIDDEN);
        return;
      }

      await prisma.userLoginAttempt.upsert({
        where: { userId: user.id },
        update: {
          failedAttempts: newAttempts,
          lastFailedAt: new Date(),
        },
        create: {
          userId: user.id,
          failedAttempts: newAttempts,
          lastFailedAt: new Date(),
        },
      });

      errorResponse(res, {}, {}, 'Invalid Password!', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Reset login attempts on successful login
    await prisma.userLoginAttempt.upsert({
      where: { userId: user.id },
      update: {
        failedAttempts: 0,
        lastFailedAt: null,
        isLocked: false,
        lockExpiresAt: null,
      },
      create: {
        userId: user.id,
        failedAttempts: 0,
      },
    });

    // Create JWT with user roles
    const roleKeys = activeRoles.map(ur => ur.role.key);
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        roles: roleKeys
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    // Prepare user data for response
    const userData = {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: activeRoles.map(ur => ({
        id: ur.role.id,
        name: ur.role.name,
        key: ur.role.key
      }))
    };

    successResponse(res, { token, user: userData }, {}, 'Login Successfully!', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Login error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Signup
export const signup = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password, roleKey = 'TALENT_ACQUISITION' } = req.body;

    // Validate Email ID
    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const doesUserExist = await prisma.user.findUnique({ where: { email } });

    if (doesUserExist) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_EXIST, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate Password
    if (!password || !isValidPassword(password)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Check if role exists
    const roleRecord = await prisma.role.findFirst({
      where: {
        key: roleKey,
        isActive: true
      },
    });

    if (!roleRecord) {
      errorResponse(res, {}, {}, `Role '${roleKey}' does not exist or is inactive`, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user with role assignment in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create user
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
        },
      });

      // Assign role to user
      await tx.userRole.create({
        data: {
          userId: newUser.id,
          roleId: roleRecord.id,
        },
      });

      // Return user with roles
      return await tx.user.findUnique({
        where: { id: newUser.id },
        include: {
          userRoles: {
            include: {
              role: {
                select: {
                  id: true,
                  name: true,
                  key: true
                }
              }
            }
          }
        },
      });
    });

    if (!result) {
      errorResponse(res, {}, {}, 'Failed to create user', HTTP_STATUS.INTERNAL_SERVER_ERROR);
      return;
    }

    // Create JWT token
    const roleKeys = result.userRoles.map(ur => ur.role.key);
    const token = jwt.sign(
      {
        id: result.id,
        email: result.email,
        roles: roleKeys
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    // Prepare user data for response
    const userData = {
      id: result.id,
      name: result.name,
      email: result.email,
      roles: result.userRoles.map(ur => ({
        id: ur.role.id,
        name: ur.role.name,
        key: ur.role.key
      }))
    };

    successResponse(res, { token, user: userData }, {}, 'User Created Successfully!', HTTP_STATUS.CREATED);
  } catch (err) {
    console.error('Signup error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Get User Details
export const getUserDetails = async (req: Request, res: Response): Promise<void> => {
  const id = req?.user?.id;

  try {
    if (!id) {
      errorResponse(res, {}, {}, 'User ID not found', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id, isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        userRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                key: true,
                isActive: true
              }
            }
          }
        }
      },
    });

    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Filter active roles
    const activeRoles = user.userRoles.filter(ur => ur.role.isActive);

    const userData = {
      ...user,
      roles: activeRoles.map(ur => ({
        id: ur.role.id,
        name: ur.role.name,
        key: ur.role.key
      })),
      userRoles: undefined // Remove userRoles from response
    };

    successResponse(res, userData, {}, 'User Details Fetched Successfully!', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Get user details error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Forgot Password
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  const { email } = req.body;

  try {
    if (!email) {
      errorResponse(res, {}, {}, 'Email is Required!', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email, isActive: true }
    });

    // Show generic message regardless
    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Delete existing tokens
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt,
      },
    });

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    // await sendResetEmail(user.email, resetLink);
    console.log("Password Reset link:", resetLink);

    successResponse(res, {}, {}, 'If the email is registered, a password reset link has been sent.', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Forgot password error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Reset Password
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const { token, newPassword } = req.body;

  try {
    // Request payload validation
    if (!token || !newPassword) {
      errorResponse(res, {}, {}, 'Token and new password are required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Token Record
    const tokenRecord = await prisma.passwordResetToken.findUnique({ where: { token } });

    // Check if token record exists and is not expired
    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      errorResponse(res, {}, {}, 'Reset link is invalid or has expired.', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate Password
    if (!newPassword || !isValidPassword(newPassword)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Hash password using bcrypt
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password and delete token in transaction
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { password: hashedPassword },
      });

      await tx.passwordResetToken.delete({ where: { token } });

      // Reset any login attempts
      await tx.userLoginAttempt.updateMany({
        where: { userId: tokenRecord.userId },
        data: {
          failedAttempts: 0,
          isLocked: false,
          lockExpiresAt: null,
          lastFailedAt: null,
        },
      });
    });

    successResponse(res, {}, {}, 'Password reset successfully', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Reset password error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

export const azureRedirect = async (req: Request, res: Response): Promise<void> => {
  try {
    const state = crypto.randomBytes(16).toString("hex");
    const isProd = process.env.NODE_ENV === "production";
    // PKCE
    const verifier = generateVerifier(64);
    const challenge = challengeFromVerifier(verifier);

    // Save for callback (cookies shown for simplicity)
    res.cookie("msal_state", state, { httpOnly: true, sameSite: "lax", secure: isProd, maxAge: 10 * 60 * 1000 });
    res.cookie("msal_pkce_v", verifier, { httpOnly: true, sameSite: "lax", secure: isProd, maxAge: 10 * 60 * 1000 });

    const msalApp = getMsalApp();

    const authCodeUrl = await msalApp.getAuthCodeUrl({
      scopes: OIDC_SCOPES,
      redirectUri: process.env.AZURE_REDIRECT_URI!,
      state,
      codeChallenge: challenge,              // ✅ the HASH, not the verifier
      codeChallengeMethod: "S256",
      prompt: "select_account",
    });

    return res.redirect(authCodeUrl);

  } catch (err) {
    console.log(err);

    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
}
export const azureCallback = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, state } = req.query as { code?: string; state?: string };

    const expectedState = req.cookies["msal_state"];
    const verifier = req.cookies["msal_pkce_v"];  // <- original verifier

    if (!code || !state || state !== expectedState) {
      res.status(400).send("Invalid state or code");
      return;
    }
    if (!verifier) {
      res.status(400).send("Missing PKCE verifier");
      return;
    }

    try {
      const msalApp = getMsalApp();
      const tokenResult = await msalApp.acquireTokenByCode({
        code,
        scopes: OIDC_SCOPES,
        redirectUri: process.env.AZURE_REDIRECT_URI!,
        codeVerifier: verifier,   // ✅ send the original verifier here
      });

      // ... your existing find-or-create user + issue your JWT ...
      res.clearCookie("msal_state");
      res.clearCookie("msal_pkce_v");
      return res.redirect(`/api/auth/azure/complete`);
    } catch (e) {
      console.error(e);
      res.status(401).send("Sign-in failed");
      return;
    }
  } catch (err) {
    console.log(err);

    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
}

export const completeAzureLogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const tokenResult = req.app.locals.azure as {
      idToken?: string;
      idTokenClaims?: any;
      accessToken?: string;
    };

    if (!tokenResult?.idTokenClaims) {
      errorResponse(res, {}, {}, "Missing ID token claims", HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    const claims = tokenResult.idTokenClaims;

    const oid: string = claims.oid;           // stable user id
    const tid: string = claims.tid;           // tenant id
    const email: string | undefined =
      claims.email || claims.preferred_username || claims.upn;

    const name: string | undefined = claims.name;

    // Look up by azureOid first; fall back to email if present
    let user = await prisma.user.findFirst({
      where: { OR: [{ azureOid: oid }, email ? { email } : { id: "" }] },
      include: { role: true },
    });

    if (!user) {
      // pick a default role or derive from domain/claims
      const defaultRole = await prisma.role.findUnique({ where: { name: "TALENT_ACQUISITION" } });
      if (!defaultRole) throw new Error("Default role missing");

      user = await prisma.user.create({
        data: {
          name: name || email || "Azure User",
          email: email ?? null,
          azureOid: oid,
          azureTid: tid,
          roleId: defaultRole.id,
          // password remains null for SSO users
        },
        include: { role: true },
      });
    } else if (!user.azureOid) {
      // link legacy local account to Azure identity
      user = await prisma.user.update({
        where: { id: user.id },
        data: { azureOid: oid, azureTid: tid },
        include: { role: true },
      });
    }

    // Issue your app JWT (exactly like your password login)
    const token = jwt.sign(
      { id: user.id, role: user.role.name, provider: "azure", oid, tid },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );

    // Optional: clear temp cookies
    res.clearCookie("msal_state");
    res.clearCookie("msal_pkce");

    // Return as JSON, or redirect to your FE with token in a fragment
    successResponse(res, { token }, {}, "Login Successfully!", 200);
    return;
  } catch (err) {
    console.error(err);
    errorResponse(res, {}, err, "Azure login failed", 500);
    return;
  }
};