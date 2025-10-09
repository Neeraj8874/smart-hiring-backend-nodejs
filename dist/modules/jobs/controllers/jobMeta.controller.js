"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seniorityLevelController = exports.departmentController = exports.domainController = exports.benefitsPerksController = exports.projectController = exports.qualificationController = exports.skillController = exports.skillLevelController = exports.employmentTypeController = exports.customerController = exports.countryController = exports.jobTypeController = exports.jobRoleController = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
// Generic CRUD factory with proper typing
const createMetaHandlers = (modelName) => {
    const modelDisplayName = modelName.charAt(0).toUpperCase() + modelName.slice(1);
    return {
        create: async (req, res) => {
            try {
                // Validate request body
                if (!req.body || Object.keys(req.body).length === 0) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Request body is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                const entry = await db_1.prisma[modelName].create({
                    data: {
                        ...req.body,
                        isActive: req.body.isActive !== undefined ? req.body.isActive : true
                    }
                });
                (0, response_1.successResponse)(res, entry, {}, `${modelDisplayName} created successfully`, statusCodes_1.HTTP_STATUS.CREATED);
            }
            catch (error) {
                console.error(`Error creating ${modelName}:`, error);
                // Handle Prisma unique constraint violations
                if (error.code === 'P2002') {
                    (0, response_1.errorResponse)(res, {}, error, `${modelDisplayName} with this ${error.meta?.target?.[0]} already exists`, statusCodes_1.HTTP_STATUS.CONFLICT);
                    return;
                }
                (0, response_1.errorResponse)(res, {}, error, `Failed to create ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        getAll: async (req, res) => {
            try {
                const { page = '1', limit = '50', search = '', isActive = 'true', customerId = '' } = req.query;
                const pageNumber = parseInt(page, 10);
                const pageSize = parseInt(limit, 10);
                const skip = (pageNumber - 1) * pageSize;
                // Build where clause
                const where = {};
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
                    db_1.prisma[modelName].findMany({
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
                    db_1.prisma[modelName].count({ where })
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
                (0, response_1.successResponse)(res, responseData, {}, `${modelDisplayName}s retrieved successfully`);
            }
            catch (error) {
                console.error(`Error fetching ${modelName}s:`, error);
                (0, response_1.errorResponse)(res, {}, error, `Failed to fetch ${modelDisplayName}s`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        getById: async (req, res) => {
            const { id } = req.params;
            try {
                if (!id) {
                    (0, response_1.errorResponse)(res, {}, {}, 'ID parameter is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                const item = await db_1.prisma[modelName].findUnique({
                    where: { id } // UUID string, not number
                });
                if (!item) {
                    (0, response_1.errorResponse)(res, {}, {}, `${modelDisplayName} not found`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
                    return;
                }
                (0, response_1.successResponse)(res, item, {}, `${modelDisplayName} retrieved successfully`);
            }
            catch (error) {
                console.error(`Error fetching ${modelName} by ID:`, error);
                (0, response_1.errorResponse)(res, {}, error, `Failed to fetch ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        update: async (req, res) => {
            const { id } = req.params;
            try {
                if (!id) {
                    (0, response_1.errorResponse)(res, {}, {}, 'ID parameter is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                if (!req.body || Object.keys(req.body).length === 0) {
                    (0, response_1.errorResponse)(res, {}, {}, 'Request body is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Check if item exists first
                const existingItem = await db_1.prisma[modelName].findUnique({
                    where: { id }
                });
                if (!existingItem) {
                    (0, response_1.errorResponse)(res, {}, {}, `${modelDisplayName} not found`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
                    return;
                }
                const updated = await db_1.prisma[modelName].update({
                    where: { id }, // UUID string, not number
                    data: {
                        ...req.body,
                        updatedAt: new Date()
                    }
                });
                (0, response_1.successResponse)(res, updated, {}, `${modelDisplayName} updated successfully`);
            }
            catch (error) {
                console.error(`Error updating ${modelName}:`, error);
                // Handle Prisma unique constraint violations
                if (error.code === 'P2002') {
                    (0, response_1.errorResponse)(res, {}, error, `${modelDisplayName} with this ${error.meta?.target?.[0]} already exists`, statusCodes_1.HTTP_STATUS.CONFLICT);
                    return;
                }
                (0, response_1.errorResponse)(res, {}, error, `Failed to update ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        // Soft delete (set isActive to false) instead of hard delete
        softDelete: async (req, res) => {
            const { id } = req.params;
            try {
                if (!id) {
                    (0, response_1.errorResponse)(res, {}, {}, 'ID parameter is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Check if item exists first
                const existingItem = await db_1.prisma[modelName].findUnique({
                    where: { id }
                });
                if (!existingItem) {
                    (0, response_1.errorResponse)(res, {}, {}, `${modelDisplayName} not found`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
                    return;
                }
                const updated = await db_1.prisma[modelName].update({
                    where: { id },
                    data: {
                        isActive: false,
                        updatedAt: new Date()
                    }
                });
                (0, response_1.successResponse)(res, updated, {}, `${modelDisplayName} deactivated successfully`);
            }
            catch (error) {
                console.error(`Error deactivating ${modelName}:`, error);
                (0, response_1.errorResponse)(res, {}, error, `Failed to deactivate ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        // Hard delete (only use when really necessary)
        hardDelete: async (req, res) => {
            const { id } = req.params;
            try {
                if (!id) {
                    (0, response_1.errorResponse)(res, {}, {}, 'ID parameter is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                // Check if item exists first
                const existingItem = await db_1.prisma[modelName].findUnique({
                    where: { id }
                });
                if (!existingItem) {
                    (0, response_1.errorResponse)(res, {}, {}, `${modelDisplayName} not found`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
                    return;
                }
                await db_1.prisma[modelName].delete({
                    where: { id }
                });
                (0, response_1.successResponse)(res, {}, {}, `${modelDisplayName} deleted successfully`);
            }
            catch (error) {
                console.error(`Error deleting ${modelName}:`, error);
                // Handle foreign key constraint violations
                if (error.code === 'P2003') {
                    (0, response_1.errorResponse)(res, {}, error, `Cannot delete ${modelDisplayName} because it is referenced by other records`, statusCodes_1.HTTP_STATUS.CONFLICT);
                    return;
                }
                (0, response_1.errorResponse)(res, {}, error, `Failed to delete ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        },
        // Restore soft-deleted item
        restore: async (req, res) => {
            const { id } = req.params;
            try {
                if (!id) {
                    (0, response_1.errorResponse)(res, {}, {}, 'ID parameter is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                    return;
                }
                const restored = await db_1.prisma[modelName].update({
                    where: { id },
                    data: {
                        isActive: true,
                        updatedAt: new Date()
                    }
                });
                (0, response_1.successResponse)(res, restored, {}, `${modelDisplayName} restored successfully`);
            }
            catch (error) {
                console.error(`Error restoring ${modelName}:`, error);
                (0, response_1.errorResponse)(res, {}, error, `Failed to restore ${modelDisplayName}`, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            }
        }
    };
};
// Export controllers for each model
exports.jobRoleController = createMetaHandlers('jobRole');
exports.jobTypeController = createMetaHandlers('jobType');
exports.countryController = createMetaHandlers('country');
exports.customerController = createMetaHandlers('customer');
exports.employmentTypeController = createMetaHandlers('employmentType');
exports.skillLevelController = createMetaHandlers('skillLevel');
exports.skillController = createMetaHandlers('skill');
exports.qualificationController = createMetaHandlers('qualification');
exports.projectController = createMetaHandlers('project');
exports.benefitsPerksController = createMetaHandlers('benefitsPerks');
exports.domainController = createMetaHandlers('domain');
exports.departmentController = createMetaHandlers('department');
exports.seniorityLevelController = createMetaHandlers('seniorityLevel');
// export const roleController = createMetaHandlers('role');
