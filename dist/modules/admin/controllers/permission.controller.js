"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRolePermissions = exports.assignPermissionsToRole = exports.deletePermission = exports.updatePermission = exports.getPermission = exports.listPermissions = exports.createPermission = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
// Create Permission
const createPermission = async (req, res) => {
    try {
        const { name, key, resourceId, description } = req.body;
        const currentUserId = req.user?.id;
        // Validate input
        if (!name || !key || !resourceId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Name, key, and resourceId are required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User authentication required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if resource exists
        const resource = await db_1.prisma.resource.findUnique({
            where: { id: resourceId }
        });
        if (!resource) {
            (0, response_1.errorResponse)(res, {}, {}, 'Resource not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check if permission with same key already exists
        const existingPermission = await db_1.prisma.permission.findUnique({
            where: { key }
        });
        if (existingPermission) {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission with this key already exists', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const permission = await db_1.prisma.$transaction(async (tx) => {
            // Create permission
            const newPermission = await tx.permission.create({
                data: {
                    name,
                    key,
                    resourceId,
                    description
                },
                include: {
                    resource: {
                        select: {
                            id: true,
                            name: true,
                            description: true
                        }
                    }
                }
            });
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'create_permission',
                    meta: {
                        permissionId: newPermission.id,
                        permissionKey: newPermission.key,
                        resourceId: newPermission.resourceId
                    }
                }
            });
            return newPermission;
        });
        (0, response_1.successResponse)(res, permission, {}, 'Permission created successfully', statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (err) {
        console.error('Create permission error:', err);
        // Handle unique constraint violation
        if (err.code === 'P2002') {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission with this key already exists', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createPermission = createPermission;
// List Permissions
const listPermissions = async (req, res) => {
    try {
        const { resourceId, includeInactive } = req.query;
        const whereClause = {};
        if (resourceId) {
            whereClause.resourceId = resourceId;
        }
        // Only show active permissions by default
        if (includeInactive !== 'true') {
            whereClause.resource = {
                ...whereClause.resource
            };
        }
        const permissions = await db_1.prisma.permission.findMany({
            where: whereClause,
            include: {
                resource: {
                    select: {
                        id: true,
                        name: true,
                        description: true
                    }
                },
                rolePermissions: {
                    select: {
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
            orderBy: [
                { resource: { name: 'asc' } },
                { name: 'asc' }
            ]
        });
        const formattedPermissions = permissions.map(permission => ({
            id: permission.id,
            name: permission.name,
            key: permission.key,
            resource: permission.resource,
            description: permission.description,
            assignedRoles: permission.rolePermissions.map(rp => rp.role),
            createdAt: permission.createdAt,
            updatedAt: permission.updatedAt
        }));
        (0, response_1.successResponse)(res, {
            permissions: formattedPermissions,
            total: formattedPermissions.length
        }, {}, 'Permissions fetched successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('List permissions error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.listPermissions = listPermissions;
// Get Permission by ID
const getPermission = async (req, res) => {
    try {
        const { permissionId } = req.params;
        if (!permissionId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Valid permission ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const permission = await db_1.prisma.permission.findUnique({
            where: { id: permissionId },
            include: {
                resource: {
                    select: {
                        id: true,
                        name: true,
                        description: true
                    }
                },
                rolePermissions: {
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
            }
        });
        if (!permission) {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const formattedPermission = {
            id: permission.id,
            name: permission.name,
            key: permission.key,
            resource: permission.resource,
            assignedRoles: permission.rolePermissions.map(rp => rp.role),
            createdAt: permission.createdAt,
            updatedAt: permission.updatedAt
        };
        (0, response_1.successResponse)(res, formattedPermission, {}, 'Permission fetched successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Get permission error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getPermission = getPermission;
// Update Permission
const updatePermission = async (req, res) => {
    try {
        const { permissionId } = req.params;
        const { name, key, resourceId, description } = req.body;
        const currentUserId = req.user?.id;
        if (!permissionId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Valid permission ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User authentication required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if permission exists
        const existingPermission = await db_1.prisma.permission.findUnique({
            where: { id: permissionId }
        });
        if (!existingPermission) {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // If resourceId is provided, validate it exists
        if (resourceId) {
            const resource = await db_1.prisma.resource.findUnique({
                where: { id: resourceId }
            });
            if (!resource) {
                (0, response_1.errorResponse)(res, {}, {}, 'Resource not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
                return;
            }
        }
        // Check if new key conflicts with existing permissions (if key is being changed)
        if (key && key !== existingPermission.key) {
            const keyConflict = await db_1.prisma.permission.findUnique({
                where: { key }
            });
            if (keyConflict) {
                (0, response_1.errorResponse)(res, {}, {}, 'Permission with this key already exists', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        const updatedPermission = await db_1.prisma.$transaction(async (tx) => {
            const updated = await tx.permission.update({
                where: { id: permissionId },
                data: {
                    ...(name && { name }),
                    ...(key && { key }),
                    ...(resourceId && { resourceId }),
                    ...(description && { description })
                },
                include: {
                    resource: {
                        select: {
                            id: true,
                            name: true,
                            description: true
                        }
                    }
                }
            });
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'update_permission',
                    meta: {
                        permissionId: updated.id,
                        changes: {
                            ...(name && name !== existingPermission.name && { name: { old: existingPermission.name, new: name } }),
                            ...(key && key !== existingPermission.key && { key: { old: existingPermission.key, new: key } }),
                            ...(resourceId && resourceId !== existingPermission.resourceId && { resourceId: { old: existingPermission.resourceId, new: resourceId } }),
                            ...(description && description !== existingPermission.description && { description: { old: existingPermission.description, new: description } }),
                        }
                    }
                }
            });
            return updated;
        });
        (0, response_1.successResponse)(res, updatedPermission, {}, 'Permission updated successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Update permission error:', err);
        if (err.code === 'P2002') {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission with this key already exists', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.updatePermission = updatePermission;
// Delete Permission
const deletePermission = async (req, res) => {
    try {
        const { permissionId } = req.params;
        const currentUserId = req.user?.id;
        if (!permissionId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Valid permission ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User authentication required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if permission exists
        const permission = await db_1.prisma.permission.findUnique({
            where: { id: permissionId },
            include: {
                rolePermissions: {
                    include: {
                        role: {
                            select: {
                                name: true,
                                key: true
                            }
                        }
                    }
                }
            }
        });
        if (!permission) {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check if permission is assigned to any roles
        if (permission.rolePermissions.length > 0) {
            const assignedRoles = permission.rolePermissions.map(rp => rp.role.name);
            (0, response_1.errorResponse)(res, { assignedRoles }, {}, `Cannot delete permission. It is assigned to roles: ${assignedRoles.join(', ')}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        await db_1.prisma.$transaction(async (tx) => {
            // Delete the permission
            await tx.permission.delete({
                where: { id: permissionId }
            });
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'delete_permission',
                    meta: {
                        permissionId: permission.id,
                        permissionKey: permission.key,
                        permissionName: permission.name
                    }
                }
            });
        });
        (0, response_1.successResponse)(res, { deletedPermissionId: permissionId }, {}, 'Permission deleted successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Delete permission error:', err);
        if (err.code === 'P2003') {
            (0, response_1.errorResponse)(res, {}, {}, 'Cannot delete permission that is referenced by other records', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.deletePermission = deletePermission;
// Assign Permissions to Role
const assignPermissionsToRole = async (req, res) => {
    try {
        const { roleId, permissionIds } = req.body;
        const currentUserId = req.user?.id;
        // Validate input
        if (!roleId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Role ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!Array.isArray(permissionIds)) {
            (0, response_1.errorResponse)(res, {}, {}, 'Permission IDs must be an array', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User authentication required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if role exists and is active
        const role = await db_1.prisma.role.findFirst({
            where: {
                id: roleId,
                isActive: true
            },
            include: {
                rolePerms: {
                    include: {
                        permission: true
                    }
                }
            }
        });
        if (!role) {
            (0, response_1.errorResponse)(res, {}, {}, 'Role not found or inactive', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate all permissions exist
        if (permissionIds.length > 0) {
            const permissions = await db_1.prisma.permission.findMany({
                where: {
                    id: { in: permissionIds.map((id) => id) }
                },
                include: {
                    resource: true
                }
            });
            if (permissions.length !== permissionIds.length) {
                const foundIds = permissions.map(p => p.id);
                const missingIds = permissionIds.filter((id) => !foundIds.includes(id));
                (0, response_1.errorResponse)(res, { missingPermissionIds: missingIds }, {}, `Permissions not found: ${missingIds.join(', ')}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Get current permissions for comparison
        const currentPermissionIds = role.rolePerms.map(rp => rp.permission.id);
        const newPermissionIds = permissionIds.map((id) => id);
        const toAdd = newPermissionIds.filter(id => !currentPermissionIds.includes(id));
        const toRemove = currentPermissionIds.filter(id => !newPermissionIds.includes(id));
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Remove existing permissions
            await tx.rolePermission.deleteMany({
                where: { roleId }
            });
            // Add new permissions
            if (permissionIds.length > 0) {
                await tx.rolePermission.createMany({
                    data: permissionIds.map((permissionId) => ({
                        roleId,
                        permissionId: permissionId
                    })),
                    skipDuplicates: true
                });
            }
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'assign_permissions_to_role',
                    meta: {
                        roleId,
                        roleName: role.name,
                        addedPermissions: toAdd,
                        removedPermissions: toRemove,
                        finalPermissions: newPermissionIds
                    }
                }
            });
            // Return updated role with permissions
            return await tx.role.findUnique({
                where: { id: roleId },
                include: {
                    rolePerms: {
                        include: {
                            permission: {
                                include: {
                                    resource: true
                                }
                            }
                        }
                    }
                }
            });
        });
        const responseData = {
            role: {
                id: result.id,
                name: result.name,
                key: result.key
            },
            permissions: result.rolePerms.map(rp => ({
                id: rp.permission.id,
                name: rp.permission.name,
                key: rp.permission.key,
                resource: rp.permission.resource.name
            })),
            changes: {
                added: toAdd.length,
                removed: toRemove.length,
                total: result.rolePerms.length
            }
        };
        (0, response_1.successResponse)(res, responseData, {}, `Successfully assigned ${permissionIds.length} permissions to role`, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Assign permissions to role error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.assignPermissionsToRole = assignPermissionsToRole;
// Get Role Permissions
const getRolePermissions = async (req, res) => {
    try {
        const { roleId } = req.params;
        if (!roleId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Role ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const role = await db_1.prisma.role.findUnique({
            where: { id: roleId },
            include: {
                rolePerms: {
                    include: {
                        permission: {
                            include: {
                                resource: true
                            }
                        }
                    }
                }
            }
        });
        if (!role) {
            (0, response_1.errorResponse)(res, {}, {}, 'Role not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const responseData = {
            role: {
                id: role.id,
                name: role.name,
                key: role.key,
                isActive: role.isActive
            },
            permissions: role.rolePerms.map(rp => ({
                id: rp.permission.id,
                name: rp.permission.name,
                key: rp.permission.key,
                resource: {
                    id: rp.permission.resource.id,
                    name: rp.permission.resource.name,
                    description: rp.permission.resource.description
                },
                assignedAt: rp.createdAt
            })),
            totalPermissions: role.rolePerms.length
        };
        (0, response_1.successResponse)(res, responseData, {}, 'Role permissions fetched successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Get role permissions error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getRolePermissions = getRolePermissions;
