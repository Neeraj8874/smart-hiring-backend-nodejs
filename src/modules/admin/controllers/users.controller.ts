import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { isValidEmail, isValidPassword } from '../../../utils/validators';
import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { ADMIN_MESSAGES, AUTH_MESSAGES, ERROR_MESSAGES } from '../../../constants/messages';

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
          userRoles: {
            select: {
              id: true,
              role: {              // nested select for related role
                select: {
                  id: true,
                  key: true,
                  name: true,
                },
              },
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
    const { name, email, password, roleIds } = req.body; // Changed roleId to roleIds (array)

    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const doesUserExist = await prisma.user.findUnique({ where: { email } });

    // Check if User already exists or not
    if (doesUserExist) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_EXIST, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate Password
    if (!password || !isValidPassword(password)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Check RoleIds - now expects array, but handle single role for backward compatibility
    let rolesToAssign: string[] = [];
    
    if (roleIds) {
      // Handle both single role (string) and multiple roles (array)
      rolesToAssign = Array.isArray(roleIds) ? roleIds : [roleIds];
    } else {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Validate that at least one role is provided
    if (rolesToAssign.length === 0) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Check if all roles exist
    const roleRecords = await prisma.role.findMany({
      where: { 
        id: { in: rolesToAssign },
        isActive: true 
      },
    });

    if (roleRecords.length !== rolesToAssign.length) {
      const foundRoleIds = roleRecords.map(role => role.id);
      const missingRoleIds = rolesToAssign.filter(roleId => !foundRoleIds.includes(roleId));
      errorResponse(
        res, 
        { missingRoleIds }, 
        {}, 
        `Roles not found: ${missingRoleIds.join(', ')}`, 
        HTTP_STATUS.NOT_FOUND
      );
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user with roles in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create user
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
        },
      });

      // Create user-role relationships
      const userRoleData = rolesToAssign.map(roleId => ({
        userId: newUser.id,
        roleId: roleId,
      }));

      await tx.userRole.createMany({
        data: userRoleData,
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
                  key: true,
                }
              }
            }
          }
        },
      });
    });

    // Transform the response to make it cleaner
    const responseUser = {
      id: result!.id,
      name: result!.name,
      email: result!.email,
      isActive: result!.isActive,
      roles: result!.userRoles.map(ur => ur.role),
      createdAt: result!.createdAt,
      updatedAt: result!.updatedAt,
    };

    successResponse(res, responseUser, {}, 'User Created Successfully!', HTTP_STATUS.CREATED);
  } catch (err) {
    console.error('Create user error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Alternative version if you want to keep single role assignment for simplicity
export const createUserSingleRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password, roleId } = req.body;

    if (!email || !isValidEmail(email)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_EMAIL_ID, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const doesUserExist = await prisma.user.findUnique({ where: { email } });

    if (doesUserExist) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_EXIST, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!password || !isValidPassword(password)) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.INVALID_PASSWORD, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!roleId) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Check if role exists and is active
    const roleRecord = await prisma.role.findFirst({
      where: { 
        id: roleId,
        isActive: true 
      },
    });

    if (!roleRecord) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user with role assignment in transaction
    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          userRoles: {
            create: {
              roleId: roleId,
            }
          }
        },
        include: {
          userRoles: {
            include: {
              role: {
                select: {
                  id: true,
                  name: true,
                  key: true,
                }
              }
            }
          }
        },
      });

      return newUser;
    });

    const responseUser = {
      id: result.id,
      name: result.name,
      email: result.email,
      isActive: result.isActive,
      roles: result.userRoles.map(ur => ur.role),
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
    };

    successResponse(res, responseUser, {}, 'User Created Successfully!', HTTP_STATUS.CREATED);
  } catch (err) {
    console.error('Create user error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};