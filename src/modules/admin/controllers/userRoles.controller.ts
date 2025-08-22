import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { errorResponse, successResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { AUTH_MESSAGES, ERROR_MESSAGES, ADMIN_MESSAGES } from '../../../constants/messages';

// Assign Multiple Roles to a User
export const assignRolesToUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, roleIds } = req.body;
    const currentUserId = req.user?.id;

    // Validate input
    if (!userId) {
      errorResponse(res, {}, {}, 'User ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
      errorResponse(res, {}, {}, 'At least one role ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'Current user ID is required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if target user exists and is active
    const targetUser = await prisma.user.findFirst({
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
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate all roles exist and are active
    const roles = await prisma.role.findMany({
      where: {
        id: { in: roleIds },
        isActive: true
      }
    });

    if (roles.length !== roleIds.length) {
      const foundRoleIds = roles.map(r => r.id);
      const missingRoleIds = roleIds.filter(id => !foundRoleIds.includes(id));
      errorResponse(
        res,
        { missingRoleIds },
        {},
        `Invalid or inactive role IDs: ${missingRoleIds.join(', ')}`,
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    // Get current role assignments
    const currentRoleIds = targetUser.userRoles.map(ur => ur.roleId);
    const newRoleIds = roleIds.filter(roleId => !currentRoleIds.includes(roleId));
    const duplicateRoleIds = roleIds.filter(roleId => currentRoleIds.includes(roleId));

    if (newRoleIds.length === 0) {
      errorResponse(
        res,
        { duplicateRoles: duplicateRoleIds },
        {},
        'All specified roles are already assigned to this user',
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    // Use transaction for consistency
    const result = await prisma.$transaction(async (tx) => {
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
      errorResponse(res, {}, {}, 'Failed to assign roles', HTTP_STATUS.INTERNAL_SERVER_ERROR);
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

    successResponse(
      res,
      responseData,
      {},
      `Successfully assigned ${newRoleIds.length} new role(s) to user`,
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Assign roles error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Remove Roles from User
export const removeRolesFromUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, roleIds } = req.body;
    const currentUserId = req.user?.id;

    // Validate input
    if (!userId) {
      errorResponse(res, {}, {}, 'User ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
      errorResponse(res, {}, {}, 'At least one role ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'Current user ID is required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if target user exists
    const targetUser = await prisma.user.findFirst({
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
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Check which roles are currently assigned
    const currentUserRoles = targetUser.userRoles;
    const currentRoleIds = currentUserRoles.map(ur => ur.roleId);
    const rolesToRemove = roleIds.filter(roleId => currentRoleIds.includes(roleId));
    const nonExistentRoles = roleIds.filter(roleId => !currentRoleIds.includes(roleId));

    if (rolesToRemove.length === 0) {
      errorResponse(
        res,
        { nonExistentRoles },
        {},
        'None of the specified roles are currently assigned to this user',
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    // Prevent removing all roles (user must have at least one role)
    const remainingRoles = currentRoleIds.filter(roleId => !rolesToRemove.includes(roleId));
    if (remainingRoles.length === 0) {
      errorResponse(
        res,
        {},
        {},
        'Cannot remove all roles from user. User must have at least one role.',
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    // Use transaction for consistency
    const result = await prisma.$transaction(async (tx) => {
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
      errorResponse(res, {}, {}, 'Failed to remove roles', HTTP_STATUS.INTERNAL_SERVER_ERROR);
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

    successResponse(
      res,
      responseData,
      {},
      `Successfully removed ${rolesToRemove.length} role(s) from user`,
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Remove roles error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Update User Roles (Replace all roles)
export const updateUserRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, roleIds } = req.body;
    const currentUserId = req.user?.id;

    // Validate input
    if (!userId) {
      errorResponse(res, {}, {}, 'User ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
      errorResponse(res, {}, {}, 'At least one role ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'Current user ID is required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if target user exists
    const targetUser = await prisma.user.findFirst({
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
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate all new roles exist and are active
    const newRoles = await prisma.role.findMany({
      where: {
        id: { in: roleIds },
        isActive: true
      }
    });

    if (newRoles.length !== roleIds.length) {
      const foundRoleIds = newRoles.map(r => r.id);
      const missingRoleIds = roleIds.filter(id => !foundRoleIds.includes(id));
      errorResponse(
        res,
        { missingRoleIds },
        {},
        `Invalid or inactive role IDs: ${missingRoleIds.join(', ')}`,
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    const currentRoleIds = targetUser.userRoles.map(ur => ur.roleId);
    const rolesToAdd = roleIds.filter(roleId => !currentRoleIds.includes(roleId));
    const rolesToRemove = currentRoleIds.filter(roleId => !roleIds.includes(roleId));

    if (rolesToAdd.length === 0 && rolesToRemove.length === 0) {
      errorResponse(
        res,
        {},
        {},
        'No changes needed. User already has the specified roles.',
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    // Use transaction for consistency
    const result = await prisma.$transaction(async (tx) => {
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
      errorResponse(res, {}, {}, 'Failed to update user roles', HTTP_STATUS.INTERNAL_SERVER_ERROR);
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

    successResponse(
      res,
      responseData,
      {},
      `Successfully updated user roles. Added: ${rolesToAdd.length}, Removed: ${rolesToRemove.length}`,
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Update user roles error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Get User Roles
export const getUserRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;

    if (!userId) {
      errorResponse(res, {}, {}, 'User ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const user = await prisma.user.findFirst({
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
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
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

    successResponse(
      res,
      responseData,
      {},
      'User roles fetched successfully',
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Get user roles error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};