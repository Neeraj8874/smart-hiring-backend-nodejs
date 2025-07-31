import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';
import { isValidEmail, isValidPassword } from '../utils/validators';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { HTTP_STATUS } from '../constants/statusCodes';
import { ADMIN_MESSAGES, AUTH_MESSAGES, ERROR_MESSAGES } from '../constants/messages';
import { error } from 'console';

export const getUsers = async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '10',
      search = '',
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query;

    const pageNumber = parseInt(page as string);
    const pageSize = parseInt(limit as string);
    const skip = (pageNumber - 1) * pageSize;

    const whereClause: any = {};

    if (search) {
      whereClause.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: pageSize,
        orderBy: {
          [sortBy as string]: order as 'asc' | 'desc',
        },
        where: whereClause,
        select: {
          id: true,
          name: true,
          email: true,
          role: {
            select: {
              id: true,
              name: true,
            },
          },
          createdAt: true,
        },
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    successResponse(res, {
      page: pageNumber,
      totalPages: Math.ceil(total / pageSize),
      totalItems: total,
      users,
    }, {}, 'Users fetched successfully!', 200);
  } catch (error) {
    console.error('Error fetching users:', error);
    errorResponse(res, {}, error, 'Failed to fetch users', 500);
  }
};

export const resetUserPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || !isValidPassword(newPassword)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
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

// Create New User (by SuperAdmin Only)
export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password, roleId } = req.body;

    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const doesUserExist = await prisma.user.findUnique({ where: { email } });

    // Check if User user already exist or not
    if (doesUserExist) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_EXIST, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate Password
    if (!password || !isValidPassword(password)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, 400);
      return;
    }

    // Check RoleId
    if (!roleId) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.NOT_FOUND)
      return;
    }

    // Check if role exists
    const roleRecord = await prisma.role.findUnique({
      where: { id: roleId },
    });

    if (!roleRecord) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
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

    successResponse(res, user, {}, 'User Created Successfully!', HTTP_STATUS.OK);
  } catch (err) {
    console.error('Create user error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Fetch All Roles
export const getRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const roles = await prisma.role.findMany({
      where : { isActive: true }
    })
    successResponse(res, { roles }, {}, 'Roles Fetched!', HTTP_STATUS.OK)
  } catch (err) {
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
}

// Create New Role
export const createRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name } = req.body;

    const role = await prisma.role.create({
      data: { name },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.ROLE_CREATED, HTTP_STATUS.OK)
  } catch (err) {
    console.log(err)
    errorResponse(res, {}, err, 'Failed to create role', HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
}

// Update Role
export const updateRole = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, isActive } = req.body;

    const role = await prisma.role.update({
      where: { id },
      data: {
        name,
        isActive
      },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.ROLE_UPDATED, HTTP_STATUS.OK)
  } catch (err) {
    errorResponse(res, {}, err, 'Failed to update role', HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
};

// Delete Role if No user is assigned with the role
export const deleteRole = async (req: Request, res: Response) => {

  try {
    const { id } = req.params;

     // Check if role has any users before deleting
    const users = await prisma.user.findMany({ where: { roleId: id } });
    if (users.length > 0) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_ASSIGNED_TO_USERS, HTTP_STATUS.BAD_REQUEST)
      return
    }

    // Soft delete
    const role = await prisma.role.update({
      where: { id },
      data: { isActive: false },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.ROLE_DELETED, HTTP_STATUS.OK)
    } catch (err) {
      errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR)
    }
};