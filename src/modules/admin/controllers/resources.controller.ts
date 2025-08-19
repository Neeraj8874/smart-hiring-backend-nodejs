import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { ADMIN_MESSAGES, ERROR_MESSAGES } from '../../../constants/messages';
import { upperCaseUnderScore } from '../../../utils/misc';


// Fetch All Roles
export const getResources = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
    
        const resource = await prisma.resource.findUnique({
          where: { id },
          include: {
            permissions: {
              select: {
                id: true,
                name: true,
              }
            }
          }
        });
    
        if (!resource) {
            errorResponse(res, {}, {}, 'Resource not found!', HTTP_STATUS.NOT_FOUND)
            return
        }
    
        successResponse(res, {data: resource}, {}, ADMIN_MESSAGES.RESOURCE_FETCHED, 200)
      } catch (error) {
        errorResponse(res, {}, error, 'Failed to retrieve resource', HTTP_STATUS.INTERNAL_SERVER_ERROR);
      }
}


// Create New Role
export const createResources = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, description } = req.body;

    const role = await prisma.resource.create({
      data: { 
        name: upperCaseUnderScore(name),
        description
      },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.RESOURCE_CREATED, HTTP_STATUS.OK)
  } catch (err) {
    console.log(err)
    errorResponse(res, {}, err, 'Failed to create resource', HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
}

// Update Role
export const udpateResources = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, isActive } = req.body;

    const updateData: any = { isActive };

    if (name) {
      updateData.name = name;
      updateData.description = description;
    }

    const role = await prisma.resource.update({
      where: { id },   // ensure id is number
      data: updateData,
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.RESOURCE_UPDATED, HTTP_STATUS.OK)
  } catch (err) {
    errorResponse(res, {}, err, 'Failed to update resource', HTTP_STATUS.INTERNAL_SERVER_ERROR)
  }
};

// Delete Role if No user is assigned with the role
export const deleteResources = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const resourceId = id;

    // Soft delete
    const role = await prisma.resource.update({
      where: { id: resourceId },
      data: { isActive: false },
    });

    successResponse(res, { role }, {}, ADMIN_MESSAGES.RESOURCE_DELETED, HTTP_STATUS.OK);
  } catch (err) {
    console.error(err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};
