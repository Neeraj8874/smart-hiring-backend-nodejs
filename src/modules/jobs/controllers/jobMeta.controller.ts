import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { successResponse, errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';

// Type for valid model names that support basic CRUD operations
type CrudModelName = 
  | 'jobRole' 
  | 'jobType' 
  | 'country' 
  | 'customer' 
  | 'employmentType' 
  | 'workingCondition' 
  | 'skillLevel' 
  | 'skill' 
  | 'qualification' 
  | 'role'
  | 'project'
  | 'benefitsPerks'
  | 'domain'
  | 'department'
  | 'seniorityLevel';

// Generic CRUD factory with proper typing
const createMetaHandlers = (modelName: CrudModelName) => {
  const modelDisplayName = modelName.charAt(0).toUpperCase() + modelName.slice(1);
  
  return {
    create: async (req: Request, res: Response) => {
      try {
        // Validate request body
        if (!req.body || Object.keys(req.body).length === 0) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'Request body is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        const entry = await (prisma as any)[modelName].create({ 
          data: {
            ...req.body,
            isActive: req.body.isActive !== undefined ? req.body.isActive : true
          }
        });
        
        successResponse(
          res, 
          entry, 
          {}, 
          `${modelDisplayName} created successfully`, 
          HTTP_STATUS.CREATED
        );
      } catch (error: any) {
        console.error(`Error creating ${modelName}:`, error);
        
        // Handle Prisma unique constraint violations
        if (error.code === 'P2002') {
           errorResponse(
            res, 
            {}, 
            error, 
            `${modelDisplayName} with this ${error.meta?.target?.[0]} already exists`, 
            HTTP_STATUS.CONFLICT
          );
          return
        }
        
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to create ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    getAll: async (req: Request, res: Response) => {
      try {
        const { 
          page = '1', 
          limit = '50', 
          search = '', 
          isActive = 'true',
          customerId = ''
        } = req.query;

        const pageNumber = parseInt(page as string, 10);
        const pageSize = parseInt(limit as string, 10);
        const skip = (pageNumber - 1) * pageSize;

        // Build where clause
        const where: any = {};
        
        // Filter by active status if the model has isActive field
        if (isActive !== 'all') {
          where.isActive = isActive === 'true';
        }

        // Add search functionality for models with 'name' field
        if (search && typeof search === 'string') {
          where.name = {
            contains: search,
            mode: 'insensitive'
          };
        }

        // Special handling for Stream model - filter by customerId
        if (modelName === 'project' && customerId && typeof customerId === 'string') {
          where.customerId = customerId;
        }

        // Get data with pagination
        const [items, total] = await Promise.all([
          (prisma as any)[modelName].findMany({
            where,
            skip,
            take: pageSize,
            orderBy: { createdAt: 'desc' },
            // Include customer relation for projects
            ...(modelName === 'project' ? {
              include: {
                customer: {
                  select: {
                    id: true,
                    name: true
                  }
                }
              }
            } : {})
          }),
          (prisma as any)[modelName].count({ where })
        ]);

        const responseData = {
          items,
          pagination: {
            page: pageNumber,
            limit: pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
            hasNext: pageNumber < Math.ceil(total / pageSize),
            hasPrev: pageNumber > 1
          }
        };

        successResponse(res, responseData, {}, `${modelDisplayName}s retrieved successfully`);
      } catch (error: any) {
        console.error(`Error fetching ${modelName}s:`, error);
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to fetch ${modelDisplayName}s`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    getById: async (req: Request, res: Response) => {
      const { id } = req.params;
      
      try {
        if (!id) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'ID parameter is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        const item = await (prisma as any)[modelName].findUnique({
          where: { id } // UUID string, not number
        });

        if (!item) {
           errorResponse(
            res, 
            {}, 
            {}, 
            `${modelDisplayName} not found`, 
            HTTP_STATUS.NOT_FOUND
          );
          return
        }

        successResponse(res, item, {}, `${modelDisplayName} retrieved successfully`);
      } catch (error: any) {
        console.error(`Error fetching ${modelName} by ID:`, error);
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to fetch ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    update: async (req: Request, res: Response) => {
      const { id } = req.params;
      
      try {
        if (!id) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'ID parameter is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        if (!req.body || Object.keys(req.body).length === 0) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'Request body is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        // Check if item exists first
        const existingItem = await (prisma as any)[modelName].findUnique({
          where: { id }
        });

        if (!existingItem) {
           errorResponse(
            res, 
            {}, 
            {}, 
            `${modelDisplayName} not found`, 
            HTTP_STATUS.NOT_FOUND
          );
          return
        }

        const updated = await (prisma as any)[modelName].update({
          where: { id }, // UUID string, not number
          data: {
            ...req.body,
            updatedAt: new Date()
          }
        });

        successResponse(
          res, 
          updated, 
          {}, 
          `${modelDisplayName} updated successfully`
        );
      } catch (error: any) {
        console.error(`Error updating ${modelName}:`, error);
        
        // Handle Prisma unique constraint violations
        if (error.code === 'P2002') {
           errorResponse(
            res, 
            {}, 
            error, 
            `${modelDisplayName} with this ${error.meta?.target?.[0]} already exists`, 
            HTTP_STATUS.CONFLICT
          );
          return
        }
        
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to update ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    // Soft delete (set isActive to false) instead of hard delete
    softDelete: async (req: Request, res: Response) => {
      const { id } = req.params;
      
      try {
        if (!id) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'ID parameter is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        // Check if item exists first
        const existingItem = await (prisma as any)[modelName].findUnique({
          where: { id }
        });

        if (!existingItem) {
           errorResponse(
            res, 
            {}, 
            {}, 
            `${modelDisplayName} not found`, 
            HTTP_STATUS.NOT_FOUND
          );
          return
        }

        const updated = await (prisma as any)[modelName].update({
          where: { id },
          data: { 
            isActive: false,
            updatedAt: new Date()
          }
        });

        successResponse(
          res, 
          updated, 
          {}, 
          `${modelDisplayName} deactivated successfully`
        );
      } catch (error: any) {
        console.error(`Error deactivating ${modelName}:`, error);
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to deactivate ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    // Hard delete (only use when really necessary)
    hardDelete: async (req: Request, res: Response) => {
      const { id } = req.params;
      
      try {
        if (!id) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'ID parameter is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        // Check if item exists first
        const existingItem = await (prisma as any)[modelName].findUnique({
          where: { id }
        });

        if (!existingItem) {
           errorResponse(
            res, 
            {}, 
            {}, 
            `${modelDisplayName} not found`, 
            HTTP_STATUS.NOT_FOUND
          );
          return
        }

        await (prisma as any)[modelName].delete({ 
          where: { id } 
        });

        successResponse(
          res, 
          {}, 
          {}, 
          `${modelDisplayName} deleted successfully`
        );
      } catch (error: any) {
        console.error(`Error deleting ${modelName}:`, error);
        
        // Handle foreign key constraint violations
        if (error.code === 'P2003') {
           errorResponse(
            res, 
            {}, 
            error, 
            `Cannot delete ${modelDisplayName} because it is referenced by other records`, 
            HTTP_STATUS.CONFLICT
          );
          return
        }
        
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to delete ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    },

    // Restore soft-deleted item
    restore: async (req: Request, res: Response) => {
      const { id } = req.params;
      
      try {
        if (!id) {
           errorResponse(
            res, 
            {}, 
            {}, 
            'ID parameter is required', 
            HTTP_STATUS.BAD_REQUEST
          );
          return
        }

        const restored = await (prisma as any)[modelName].update({
          where: { id },
          data: { 
            isActive: true,
            updatedAt: new Date()
          }
        });

        successResponse(
          res, 
          restored, 
          {}, 
          `${modelDisplayName} restored successfully`
        );
      } catch (error: any) {
        console.error(`Error restoring ${modelName}:`, error);
        errorResponse(
          res, 
          {}, 
          error, 
          `Failed to restore ${modelDisplayName}`, 
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }
    }
  };
};

// Export controllers for each model
export const jobRoleController = createMetaHandlers('jobRole');
export const jobTypeController = createMetaHandlers('jobType');
export const countryController = createMetaHandlers('country');
export const customerController = createMetaHandlers('customer');
export const employmentTypeController = createMetaHandlers('employmentType');
export const workingConditionController = createMetaHandlers('workingCondition');
export const skillLevelController = createMetaHandlers('skillLevel');
export const skillController = createMetaHandlers('skill');
export const qualificationController = createMetaHandlers('qualification');
export const projectController = createMetaHandlers('project');
export const benefitsPerksController = createMetaHandlers('benefitsPerks');
export const domainController = createMetaHandlers('domain');
export const departmentController = createMetaHandlers('department');
export const seniorityLevelController = createMetaHandlers('seniorityLevel');

// export const roleController = createMetaHandlers('role');