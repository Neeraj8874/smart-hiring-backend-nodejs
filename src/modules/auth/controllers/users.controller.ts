import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../../../config/db'; // Adjust based on your setup
import { errorResponse, successResponse } from '../../../utils/response';
import { isValidEmail, isValidPassword } from '../../../utils/validators';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { AUTH_MESSAGES, ERROR_MESSAGES } from '../../../constants/messages';
import { RoleName } from '@prisma/client';

// Login
export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  try {
    // Validate Email ID
    if (!email || !isValidEmail(email)) {
      errorResponse(res, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Fetch User if already exist
    const user = await prisma.user.findUnique({
      where: { email },
      include: { loginAttempt: true, role: true },
    })

    // Check if user does exist or not
    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Lock account if user attempts wrong password multiple times
    const attempt = user.loginAttempt;

    if (attempt?.isLocked) {
      const now = new Date();
      if (attempt.lockExpiresAt && attempt.lockExpiresAt > now) {
        const waitTime = Math.ceil((attempt.lockExpiresAt.getTime() - now.getTime()) / 60000);
        errorResponse(res, `Account locked. Try again in ${waitTime} minute(s)`, 403);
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

        errorResponse(res, {}, {}, 'Account locked due to too many failed login attempts. Try again later.', 403);
        return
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

      errorResponse(res, {}, {}, 'Invalid Password!', 401);
      return;
    }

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
    
    const token = jwt.sign(
      { id: user.id, role: user.role.name },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    successResponse(res, { token }, {}, 'Login Successfully!', 200)
    // res.status(200).json({ token });
  } catch (err) {
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Signup
export const signup = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password, role = RoleName.TALENT_ACQUISITION } = req.body;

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
    const roleRecord = await prisma.role.findUnique({
      where: { name: role },
    });

    if (!roleRecord) {
      errorResponse(res, {}, {}, `Role '${role}' does not exist`, HTTP_STATUS.BAD_REQUEST);
      return
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId: roleRecord.id,
      },
      include: {
        role: true,
      },
    });

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    successResponse(res, { token }, {}, 'User Created Successfully!', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Create user error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Get User Details
export const getUserDetails = async (req: Request, res: Response): Promise<void> => {
  const id = req?.user?.id

  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: {
          select: {
            name: true, // This comes from the Role table (e.g., TA, SUPERADMIN, etc.)
          },
        },
      },
    });
    successResponse(res, user, {}, 'User Details Fetched Successfully!', HTTP_STATUS.OK)
  } catch (err) {
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
}

// Forgot Password
export const forgotPassword = async (req: Request, res: Response) => {
    const { email } = req.body;

    try {
        if (!email) {
            errorResponse(res, {}, {}, 'Email is Required!', 400)
            return
        }
      
        const user = await prisma.user.findUnique({ where: { email } });
      
        // Show generic message regardless
        if (!user) {
            errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND)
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
        console.log("email Reset link", resetLink)
    
        successResponse(res, {}, {}, 'If the email is registered, a password reset link has been sent.', HTTP_STATUS.OK)
        return
    } catch (err) {
        errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
    }
  };


  // Reset Password
  export const resetPassword = async (req: Request, res: Response) => {
    const { token, newPassword } = req.body;

    try {
        // Request payload validation
    if (!token || !newPassword) {
        errorResponse(res, {}, {}, 'Invalid input', 400)
        return
    }
  
    // Token Record
    const tokenRecord = await prisma.passwordResetToken.findUnique({ where: { token } });
  
    // Check if token record exist or not
    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
       errorResponse(res, {}, {}, 'Reset link is invalid or has expired.', HTTP_STATUS.BAD_REQUEST)
       return;
    }

     // Validate Password
     if (!newPassword || !isValidPassword(newPassword)) {
        errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
        return;
      }

        // Hash password using bcrypt
        const hashedPassword = await bcrypt.hash(newPassword, 10);
    
        await prisma.user.update({
        where: { id: tokenRecord.userId },
        data: { password: hashedPassword },
        });
    
        await prisma.passwordResetToken.delete({ where: { token } });
    
        successResponse(res, {}, {}, 'Password reset successfully', HTTP_STATUS.OK)
        return;
    } catch (err) {
        errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
    }
  };