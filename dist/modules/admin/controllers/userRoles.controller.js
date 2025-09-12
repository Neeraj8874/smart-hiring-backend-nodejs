"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserRoles = exports.updateUserRoles = exports.removeRolesFromUser = exports.assignRolesToUser = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
// Assign Multiple Roles to a User
const assignRolesToUser = async (req, res) => {
    try {
        const { userId, roleIds } = req.body;
        const currentUserId = req.user?.id;
        // Validate input
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'At least one role ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Current user ID is required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if target user exists and is active
        const targetUser = await db_1.prisma.user.findFirst({
            where: {
                id: userId,
                isActive: true
            },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });
        if (!targetUser) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate all roles exist and are active
        const roles = await db_1.prisma.role.findMany({
            where: {
                id: { in: roleIds },
                isActive: true
            }
        });
        if (roles.length !== roleIds.length) {
            const foundRoleIds = roles.map(r => r.id);
            const missingRoleIds = roleIds.filter(id => !foundRoleIds.includes(id));
            (0, response_1.errorResponse)(res, { missingRoleIds }, {}, `Invalid or inactive role IDs: ${missingRoleIds.join(', ')}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Get current role assignments
        const currentRoleIds = targetUser.userRoles.map(ur => ur.roleId);
        const newRoleIds = roleIds.filter(roleId => !currentRoleIds.includes(roleId));
        const duplicateRoleIds = roleIds.filter(roleId => currentRoleIds.includes(roleId));
        if (newRoleIds.length === 0) {
            (0, response_1.errorResponse)(res, { duplicateRoles: duplicateRoleIds }, {}, 'All specified roles are already assigned to this user', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Use transaction for consistency
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Create new role assignments
            const newUserRoles = await tx.userRole.createMany({
                data: newRoleIds.map(roleId => ({
                    userId: userId,
                    roleId: roleId
                })),
                skipDuplicates: true
            });
            // Create role history entries
            await tx.roleHistory.createMany({
                data: newRoleIds.map(roleId => ({
                    userId: userId,
                    newRoleId: roleId,
                    changedById: currentUserId,
                    changeType: 'assigned',
                    reason: 'Role assigned via API'
                }))
            });
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'assign_roles',
                    meta: {
                        targetUserId: userId,
                        assignedRoleIds: newRoleIds,
                        duplicateRoleIds: duplicateRoleIds.length > 0 ? duplicateRoleIds : undefined
                    }
                }
            });
            // Return updated user with roles
            return await tx.user.findUnique({
                where: { id: userId },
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
                }
            });
        });
        if (!result) {
            (0, response_1.errorResponse)(res, {}, {}, 'Failed to assign roles', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        const responseData = {
            user: {
                id: result.id,
                name: result.name,
                email: result.email,
                roles: result.userRoles.map(ur => ur.role)
            },
            assignedRoles: newRoleIds.length,
            duplicateRoles: duplicateRoleIds.length,
            details: {
                newlyAssigned: roles.filter(r => newRoleIds.includes(r.id)).map(r => ({ id: r.id, name: r.name, key: r.key })),
                alreadyAssigned: duplicateRoleIds.length > 0 ?
                    roles.filter(r => duplicateRoleIds.includes(r.id)).map(r => ({ id: r.id, name: r.name, key: r.key })) : []
            }
        };
        (0, response_1.successResponse)(res, responseData, {}, `Successfully assigned ${newRoleIds.length} new role(s) to user`, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Assign roles error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.assignRolesToUser = assignRolesToUser;
// Remove Roles from User
const removeRolesFromUser = async (req, res) => {
    try {
        const { userId, roleIds } = req.body;
        const currentUserId = req.user?.id;
        // Validate input
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'At least one role ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Current user ID is required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if target user exists
        const targetUser = await db_1.prisma.user.findFirst({
            where: {
                id: userId,
                isActive: true
            },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });
        if (!targetUser) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Check which roles are currently assigned
        const currentUserRoles = targetUser.userRoles;
        const currentRoleIds = currentUserRoles.map(ur => ur.roleId);
        const rolesToRemove = roleIds.filter(roleId => currentRoleIds.includes(roleId));
        const nonExistentRoles = roleIds.filter(roleId => !currentRoleIds.includes(roleId));
        if (rolesToRemove.length === 0) {
            (0, response_1.errorResponse)(res, { nonExistentRoles }, {}, 'None of the specified roles are currently assigned to this user', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Prevent removing all roles (user must have at least one role)
        const remainingRoles = currentRoleIds.filter(roleId => !rolesToRemove.includes(roleId));
        if (remainingRoles.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'Cannot remove all roles from user. User must have at least one role.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Use transaction for consistency
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Remove role assignments
            await tx.userRole.deleteMany({
                where: {
                    userId: userId,
                    roleId: { in: rolesToRemove }
                }
            });
            // Create role history entries
            await tx.roleHistory.createMany({
                data: rolesToRemove.map(roleId => ({
                    userId: userId,
                    oldRoleId: roleId,
                    changedById: currentUserId,
                    changeType: 'revoked',
                    reason: 'Role removed via API'
                }))
            });
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'remove_roles',
                    meta: {
                        targetUserId: userId,
                        removedRoleIds: rolesToRemove,
                        nonExistentRoleIds: nonExistentRoles.length > 0 ? nonExistentRoles : undefined
                    }
                }
            });
            // Return updated user with roles
            return await tx.user.findUnique({
                where: { id: userId },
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
                }
            });
        });
        if (!result) {
            (0, response_1.errorResponse)(res, {}, {}, 'Failed to remove roles', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        const removedRoleDetails = currentUserRoles
            .filter(ur => rolesToRemove.includes(ur.roleId))
            .map(ur => ({ id: ur.role.id, name: ur.role.name, key: ur.role.key }));
        const responseData = {
            user: {
                id: result.id,
                name: result.name,
                email: result.email,
                roles: result.userRoles.map(ur => ur.role)
            },
            removedRoles: rolesToRemove.length,
            nonExistentRoles: nonExistentRoles.length,
            details: {
                removed: removedRoleDetails,
                notFound: nonExistentRoles
            }
        };
        (0, response_1.successResponse)(res, responseData, {}, `Successfully removed ${rolesToRemove.length} role(s) from user`, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Remove roles error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.removeRolesFromUser = removeRolesFromUser;
// Update User Roles (Replace all roles)
const updateUserRoles = async (req, res) => {
    try {
        const { userId, roleIds } = req.body;
        const currentUserId = req.user?.id;
        // Validate input
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'At least one role ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!currentUserId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Current user ID is required', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if target user exists
        const targetUser = await db_1.prisma.user.findFirst({
            where: {
                id: userId,
                isActive: true
            },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });
        if (!targetUser) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate all new roles exist and are active
        const newRoles = await db_1.prisma.role.findMany({
            where: {
                id: { in: roleIds },
                isActive: true
            }
        });
        if (newRoles.length !== roleIds.length) {
            const foundRoleIds = newRoles.map(r => r.id);
            const missingRoleIds = roleIds.filter(id => !foundRoleIds.includes(id));
            (0, response_1.errorResponse)(res, { missingRoleIds }, {}, `Invalid or inactive role IDs: ${missingRoleIds.join(', ')}`, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const currentRoleIds = targetUser.userRoles.map(ur => ur.roleId);
        const rolesToAdd = roleIds.filter(roleId => !currentRoleIds.includes(roleId));
        const rolesToRemove = currentRoleIds.filter(roleId => !roleIds.includes(roleId));
        if (rolesToAdd.length === 0 && rolesToRemove.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No changes needed. User already has the specified roles.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Use transaction for consistency
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Remove old role assignments
            if (rolesToRemove.length > 0) {
                await tx.userRole.deleteMany({
                    where: {
                        userId: userId,
                        roleId: { in: rolesToRemove }
                    }
                });
                // Create history for removed roles
                await tx.roleHistory.createMany({
                    data: rolesToRemove.map(roleId => ({
                        userId: userId,
                        oldRoleId: roleId,
                        changedById: currentUserId,
                        changeType: 'revoked',
                        reason: 'Role update - removed via API'
                    }))
                });
            }
            // Add new role assignments
            if (rolesToAdd.length > 0) {
                await tx.userRole.createMany({
                    data: rolesToAdd.map(roleId => ({
                        userId: userId,
                        roleId: roleId
                    }))
                });
                // Create history for added roles
                await tx.roleHistory.createMany({
                    data: rolesToAdd.map(roleId => ({
                        userId: userId,
                        newRoleId: roleId,
                        changedById: currentUserId,
                        changeType: 'assigned',
                        reason: 'Role update - assigned via API'
                    }))
                });
            }
            // Create audit log
            await tx.auditLog.create({
                data: {
                    actorId: currentUserId,
                    action: 'update_user_roles',
                    meta: {
                        targetUserId: userId,
                        addedRoleIds: rolesToAdd,
                        removedRoleIds: rolesToRemove,
                        finalRoleIds: roleIds
                    }
                }
            });
            // Return updated user with roles
            return await tx.user.findUnique({
                where: { id: userId },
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
                }
            });
        });
        if (!result) {
            (0, response_1.errorResponse)(res, {}, {}, 'Failed to update user roles', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
            return;
        }
        const addedRoleDetails = newRoles.filter(r => rolesToAdd.includes(r.id));
        const removedRoleDetails = targetUser.userRoles
            .filter(ur => rolesToRemove.includes(ur.roleId))
            .map(ur => ur.role);
        const responseData = {
            user: {
                id: result.id,
                name: result.name,
                email: result.email,
                roles: result.userRoles.map(ur => ur.role)
            },
            changes: {
                added: addedRoleDetails.map(r => ({ id: r.id, name: r.name, key: r.key })),
                removed: removedRoleDetails.map(r => ({ id: r.id, name: r.name, key: r.key }))
            },
            summary: {
                rolesAdded: rolesToAdd.length,
                rolesRemoved: rolesToRemove.length,
                totalRoles: result.userRoles.length
            }
        };
        (0, response_1.successResponse)(res, responseData, {}, `Successfully updated user roles. Added: ${rolesToAdd.length}, Removed: ${rolesToRemove.length}`, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Update user roles error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.updateUserRoles = updateUserRoles;
// Get User Roles
const getUserRoles = async (req, res) => {
    try {
        const { userId } = req.params;
        if (!userId) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const user = await db_1.prisma.user.findFirst({
            where: {
                id: userId,
                isActive: true
            },
            include: {
                userRoles: {
                    include: {
                        role: {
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
                        }
                    }
                }
            }
        });
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const activeUserRoles = user.userRoles.filter(ur => ur.role.isActive);
        const responseData = {
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            },
            roles: activeUserRoles.map(ur => ({
                id: ur.role.id,
                name: ur.role.name,
                key: ur.role.key,
                assignedAt: ur.assignedAt,
                permissions: ur.role.rolePerms.map(rp => ({
                    id: rp.permission.id,
                    name: rp.permission.name,
                    key: rp.permission.key,
                    resource: rp.permission.resource.name
                }))
            })),
            totalRoles: activeUserRoles.length
        };
        (0, response_1.successResponse)(res, responseData, {}, 'User roles fetched successfully', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Get user roles error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getUserRoles = getUserRoles;
