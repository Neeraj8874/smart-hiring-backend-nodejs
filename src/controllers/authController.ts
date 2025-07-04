import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/db'; // Adjust based on your setup
import { errorResponse, successResponse } from '../utils/response';
import { isValidEmail, isValidPassword } from '../utils/validators';

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  try {
    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, 'Invalid email address', 400);
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      errorResponse(res, {}, {}, 'User not found', 404);
      return;
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      errorResponse(res, {}, {}, 'Invalid Password!', 401);
      return;
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET!,
      { expiresIn: '1d' }
    );

    successResponse(res, { token }, {}, 'Login Successfully!', 200)
    // res.status(200).json({ token });
  } catch (error) {
    console.error('Login error:', error);
    errorResponse(res, {}, error, 'Internal Server Error!', 500);
  }
};

export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password, role = 'TA' } = req.body;

    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, 'Invalid email address', 400);
      return;
    }

    const doesUserExist = await prisma.user.findUnique({ where: { email } });

    if (doesUserExist) {
      errorResponse(res, {}, {}, 'User Already Exist!', 400);
      return;
    }

    if (!password || !isValidPassword(password)) {
      errorResponse(res, {}, {}, 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.', 400);
      return;
    }

    // Check if role exists
    const roleRecord = await prisma.role.findUnique({
      where: { name: role },
    });

    if (!roleRecord) {
      errorResponse(res, {}, {}, `Role '${role}' does not exist`, 400);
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
      { expiresIn: '1d' }
    );

    successResponse(res, { token }, {}, 'User Created Successfully!', 201);
  } catch (err) {
    console.error('Create user error:', err);
    errorResponse(res, {}, err, 'Internal Server Error!', 500);
  }
};

export const getRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const roles = await prisma.role.findMany()
    successResponse(res, { roles }, {}, 'Roles Fetched!', 200)
  } catch (err) {
    errorResponse(res, {}, err, 'Internal Server Error!', 500);
  }
}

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
            name: true, // This comes from the Role table (e.g., TA, SUPER_ADMIN, etc.)
          },
        },
      },
    });
    successResponse(res, user, {}, 'User Details Fetched Successfully!', 200)
  } catch (err) {
    errorResponse(res, {}, err, 'Internal Server Error!', 500)
  }
}

export const resetUserPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || !isValidPassword(newPassword)) {
      errorResponse(res, {}, {}, 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.', 400);
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      errorResponse(res, {}, {}, 'User not found', 404);
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    successResponse(res, {}, {}, 'Password Reset Successfully!', 200);
  } catch (err) {
    console.error(err);
    errorResponse(res, {}, err, 'Failed to reset password', 500);
  }
};