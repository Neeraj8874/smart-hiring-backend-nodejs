"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserPermissions = getUserPermissions;
exports.assignRoleToUser = assignRoleToUser;
exports.revokeRoleFromUser = revokeRoleFromUser;
exports.userHasPermission = userHasPermission;
const db_1 = require("../../../config/db");
/**
 * Get effective permissions for a user (aggregate over all roles).
 */
async function getUserPermissions(userId) {
    const userRoles = await db_1.prisma.userRole.findMany({
        where: { userId },
        include: {
            role: {
                include: {
                    rolePerms: { include: { permission: true } }
                }
            }
        }
    });
    const perms = new Map();
    for (const ur of userRoles) {
        for (const rp of ur.role.rolePerms) {
            perms.set(rp.permission.id, { resource: rp.permission.resource, action: rp.permission.action });
        }
    }
    return Array.from(perms.values());
}
/**
 * assign role to user (idempotent) and write history + audit log
 */
async function assignRoleToUser(userId, roleId, changedById, reason) {
    return db_1.prisma.$transaction(async (tx) => {
        const existing = await tx.userRole.findUnique({ where: { userId_roleId: { userId, roleId } } }).catch(() => null);
        if (!existing) {
            await tx.userRole.create({ data: { userId, roleId } });
        }
        await tx.roleHistory.create({
            data: {
                userId,
                oldRoleId: existing ? existing.roleId : null,
                newRoleId: roleId,
                changedById,
                changeType: 'assigned',
                reason,
            }
        });
        await tx.auditLog.create({
            data: {
                actorId: changedById,
                action: 'assign_role',
                meta: { userId, roleId }
            }
        });
        return { alreadyExisted: !!existing };
    });
}
/**
 * revoke role from user and log
 */
async function revokeRoleFromUser(userId, roleId, changedById, reason) {
    return db_1.prisma.$transaction(async (tx) => {
        const deleted = await tx.userRole.deleteMany({ where: { userId, roleId } });
        if (deleted.count > 0) {
            await tx.roleHistory.create({
                data: {
                    userId,
                    oldRoleId: roleId,
                    newRoleId: null,
                    changedById,
                    changeType: 'revoked',
                    reason,
                }
            });
            await tx.auditLog.create({
                data: {
                    actorId: changedById,
                    action: 'revoke_role',
                    meta: { userId, roleId }
                }
            });
            return { revoked: true };
        }
        return { revoked: false };
    });
}
/**
 * Check if user has permission resource+action
 */
async function userHasPermission(userId, resource, action) {
    const perms = await db_1.prisma.rolePermission.findFirst({
        where: {
            role: {
                userRoles: { some: { userId } }
            },
            permission: { resource, action }
        },
        include: { permission: true }
    });
    return !!perms;
}
