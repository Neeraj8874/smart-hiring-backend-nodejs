import { prisma } from "../../../config/db";


/**
 * Get effective permissions for a user (aggregate over all roles).
 */
export async function getUserPermissions(userId: string) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          rolePerms: { include: { permission: true } }
        }
      }
    }
  });

  const perms = new Map<string, {resource:string, action:string}>();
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
export async function assignRoleToUser(userId: string, roleId: string, changedById: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.userRole.findUnique({ where: { userId_roleId: { userId, roleId } } as any }).catch(()=>null);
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
export async function revokeRoleFromUser(userId: string, roleId: string, changedById: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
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
export async function userHasPermission(userId: string, resource: string, action: string) {
  const perms = await prisma.rolePermission.findFirst({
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
