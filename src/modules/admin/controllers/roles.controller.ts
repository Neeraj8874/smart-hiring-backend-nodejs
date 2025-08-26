import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { ADMIN_MESSAGES, ERROR_MESSAGES } from '../../../constants/messages';
import { upperCaseUnderScore } from '../../../utils/misc';


// Fetch All Roles
export const getRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const roles = await prisma.role.findMany({
      where : { isActive: true },
      include: {
        userRoles: true,
        rolePerms: true
      }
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
      data: { 
        name,
        key: upperCaseUnderScore(name),  // auto-generate key
      },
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

    const updateData: any = { isActive };

    if (name) {
      updateData.name = name;
      updateData.key = upperCaseUnderScore(name);  // update key too if name changes
    }

    const role = await prisma.role.update({
      where: { id },   // ensure id is number
      data: updateData,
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
    const roleId = id;

    // Check if role has any users before deleting
    const users = await prisma.user.findMany({
      where: {
        userRoles: {
          some: { id: roleId },  // ✅ check if any UserRole points to this role
        },
      },
    });

    if (users.length > 0) {
      errorResponse(res, {}, {}, ADMIN_MESSAGES.ROLE_ASSIGNED_TO_USERS, HTTP_STATUS.BAD_REQUEST);
      return;
    }

    // Soft delete
    const role = await prisma.role.update({
      where: { id: roleId },
      data: { isActive: false },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.ROLE_DELETED, HTTP_STATUS.OK);
  } catch (err) {
    console.error(err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};
