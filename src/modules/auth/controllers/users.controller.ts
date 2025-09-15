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
// import { RoleName } from '@prisma/client';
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

    const verifier = generateVerifier(64);
    const challenge = challengeFromVerifier(verifier);

    const cookieOpts = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: isProd, // false on localhost
      maxAge: 10 * 60 * 1000,
    };

    res.cookie("msal_state", state, cookieOpts);
    res.cookie("msal_pkce_v", verifier, cookieOpts);

    const msalApp = getMsalApp();
    const redirectUri = process.env.AZURE_REDIRECT_URI!;
    if (!redirectUri) throw new Error("AZURE_REDIRECT_URI is missing");

    const url = await msalApp.getAuthCodeUrl({
      scopes: OIDC_SCOPES,
      redirectUri,
      state,
      codeChallenge: challenge,      // HASH(verifier)
      codeChallengeMethod: "S256",
      prompt: "select_account",
    });

    res.redirect(url);
  } catch (err) {
    console.error("azureRedirect error:", err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

export const azureCallback = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, state } = req.query as { code?: string; state?: string };
    const expectedState = req.cookies["msal_state"];
    const verifier = req.cookies["msal_pkce_v"];

    if (!code || !state || state !== expectedState) {
      errorResponse(res, {}, {}, "Invalid state or code", HTTP_STATUS.BAD_REQUEST);
      return;
    }
    if (!verifier) {
      errorResponse(res, {}, {}, "Missing PKCE verifier", HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const msalApp = getMsalApp();
    const redirectUri = process.env.AZURE_REDIRECT_URI!;
    if (!redirectUri) throw new Error("AZURE_REDIRECT_URI is missing");

    const tokenResult = await msalApp.acquireTokenByCode({
      code,
      scopes: OIDC_SCOPES,
      redirectUri,
      codeVerifier: verifier,        // original verifier
    });

    const claims = tokenResult.idTokenClaims as any;
    if (!claims) {
      errorResponse(res, {}, {}, "Missing ID token claims", HTTP_STATUS.UNAUTHORIZED);
    }
    console.log(claims);


    const oid: string = claims.oid; // stable AAD user id
    const tid: string = claims.tid; // tenant id
    const email: string | undefined =
      claims.email || claims.preferred_username || claims.upn || undefined;
    const name: string | undefined = claims.name;

    // Find by Azure OID first; fallback to email
    let user =
      (await prisma.user.findFirst({
        where: { azureOid: oid },
        include: {
          userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
        },
      })) ||
      (email
        ? await prisma.user.findUnique({
          where: { email },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        })
        : null);

    if (!user) {
      // Create SSO user + default role
      user = await prisma.$transaction(async (tx) => {
        const defaultRole = await tx.role.findFirst({
          where: { key: DEFAULT_ROLE_KEY, isActive: true },
          select: { id: true, name: true, key: true },
        });
        if (!defaultRole) throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);

        const created = await tx.user.create({
          data: {
            name: name || email || "Azure User",
            email: email || "",
            password: 'Vrize#1232025*', // SSO-only
            azureOid: oid,
            azureTid: tid,
          },
        });

        await tx.userRole.create({ data: { userId: created.id, roleId: defaultRole.id } });

        return tx.user.findUnique({
          where: { id: created.id },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      });
    } else {
      // Link legacy local account if needed
      if (!user.azureOid) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { azureOid: oid, azureTid: tid },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      }
      // Ensure at least one role
      if (!user.userRoles?.length) {
        const defaultRole = await prisma.role.findFirst({
          where: { key: DEFAULT_ROLE_KEY, isActive: true },
          select: { id: true },
        });
        if (!defaultRole) throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);

        await prisma.userRole.create({ data: { userId: user.id, roleId: defaultRole.id } });

        user = await prisma.user.findUnique({
          where: { id: user.id },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      }
    }

    const roleKeys = user!.userRoles.map((ur) => ur.role.key);
    const token = jwt.sign(
      { id: user!.id, email: user!.email, roles: roleKeys, provider: "azure", oid, tid },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );
    console.log(token);

    const userData = {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      roles: user!.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        key: ur.role.key,
      })),
    };

    // clear temp cookies
    res.clearCookie("msal_state");
    res.clearCookie("msal_pkce_v");

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    res.redirect(`${frontendUrl}/login#token=${token}`);
  } catch (err) {
    console.error("azureCallback error:", err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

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
    const oid: string = claims.oid;               // stable AAD user id
    const tid: string = claims.tid;               // tenant id
    const email: string | undefined =
      claims.email || claims.preferred_username || claims.upn || undefined;
    const name: string | undefined = claims.name;

    // Always try OID first (preferred), then email (may be undefined/mutable)
    let user =
      (await prisma.user.findFirst({
        where: { azureOid: oid },
        include: {
          userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
        },
      })) ||
      (email
        ? await prisma.user.findUnique({
          where: { email },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        })
        : null);

    if (!user) {
      // Create new SSO user + attach default role in a transaction
      user = await prisma.$transaction(async (tx) => {
        const defaultRole = await tx.role.findFirst({
          where: { key: DEFAULT_ROLE_KEY, isActive: true },
          select: { id: true, name: true, key: true },
        });
        if (!defaultRole) throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);

        const created = await tx.user.create({
          data: {
            name: name || email || "Azure User",
            email: email || "",
            password: '',          // SSO only - placeholder password
            azureOid: oid,
            azureTid: tid,
          },
        });

        await tx.userRole.create({
          data: { userId: created.id, roleId: defaultRole.id },
        });

        return tx.user.findUnique({
          where: { id: created.id },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      });
    } else {
      // Link legacy local account to Azure identity if not already linked
      if (!user.azureOid) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { azureOid: oid, azureTid: tid },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      }

      // Ensure the user still has at least one active role; if not, attach default
      if (!user.userRoles?.length) {
        const defaultRole = await prisma.role.findFirst({
          where: { key: DEFAULT_ROLE_KEY, isActive: true },
          select: { id: true },
        });
        if (!defaultRole) throw new Error(`Default role '${DEFAULT_ROLE_KEY}' not found or inactive`);

        await prisma.userRole.create({ data: { userId: user.id, roleId: defaultRole.id } });

        user = await prisma.user.findUnique({
          where: { id: user.id },
          include: {
            userRoles: { include: { role: { select: { id: true, name: true, key: true } } } },
          },
        });
      }
    }

    if (!user) {
      errorResponse(res, {}, {}, "Failed to sign in user", HTTP_STATUS.INTERNAL_SERVER_ERROR);
      return;
    }

    // Create JWT identical to signup: { id, email, roles: string[] }
    const roleKeys = user.userRoles.map((ur) => ur.role.key);
    const token = jwt.sign(
      { id: user.id, email: user.email, roles: roleKeys, provider: "azure", oid, tid },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );

    // Prepare response user shape identical to signup
    const userData = {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: user.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        key: ur.role.key,
      })),
    };

    // Clear temp cookies (use the names you actually set; clearing both is harmless)
    res.clearCookie("msal_state");
    res.clearCookie("msal_pkce");
    res.clearCookie("msal_pkce_v");

    successResponse(res, { token, user: userData }, {}, "Login Successfully!", HTTP_STATUS.OK);
    return;
  } catch (err) {
    console.error("Azure login failed:", err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    return;
  }
};