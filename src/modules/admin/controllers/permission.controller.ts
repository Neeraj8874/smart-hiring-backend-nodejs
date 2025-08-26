import { Request, Response } from 'express';
import { prisma } from '../../../config/db';
import { errorResponse, successResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { ERROR_MESSAGES } from '../../../constants/messages';

// Create Permission
export const createPermission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, key, resourceId, description } = req.body;
    const currentUserId = req.user?.id;

    // Validate input
    if (!name || !key || !resourceId) {
      errorResponse(res, {}, {}, 'Name, key, and resourceId are required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'User authentication required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if resource exists
    const resource = await prisma.resource.findUnique({
      where: { id: resourceId }
    });

    if (!resource) {
      errorResponse(res, {}, {}, 'Resource not found', HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Check if permission with same key already exists
    const existingPermission = await prisma.permission.findUnique({
      where: { key }
    });

    if (existingPermission) {
      errorResponse(res, {}, {}, 'Permission with this key already exists', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const permission = await prisma.$transaction(async (tx) => {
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

    successResponse(
      res,
      permission,
      {},
      'Permission created successfully',
      HTTP_STATUS.CREATED
    );

  } catch (err: any) {
    console.error('Create permission error:', err);
    
    // Handle unique constraint violation
    if (err.code === 'P2002') {
      errorResponse(res, {}, {}, 'Permission with this key already exists', HTTP_STATUS.BAD_REQUEST);
      return;
    }
    
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// List Permissions
export const listPermissions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { resourceId, includeInactive } = req.query;

    const whereClause: any = {};
    
    if (resourceId) {
      whereClause.resourceId = resourceId as string;
    }

    // Only show active permissions by default
    if (includeInactive !== 'true') {
      whereClause.resource = {
        ...whereClause.resource
      };
    }

    const permissions = await prisma.permission.findMany({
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

    successResponse(
      res,
      {
        permissions: formattedPermissions,
        total: formattedPermissions.length
      },
      {},
      'Permissions fetched successfully',
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('List permissions error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Get Permission by ID
export const getPermission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { permissionId } = req.params;

    if (!permissionId) {
      errorResponse(res, {}, {}, 'Valid permission ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const permission = await prisma.permission.findUnique({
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
      errorResponse(res, {}, {}, 'Permission not found', HTTP_STATUS.NOT_FOUND);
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

    successResponse(
      res,
      formattedPermission,
      {},
      'Permission fetched successfully',
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Get permission error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Update Permission
export const updatePermission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { permissionId } = req.params;
    const { name, key, resourceId, description } = req.body;
    const currentUserId = req.user?.id;

    if (!permissionId) {
      errorResponse(res, {}, {}, 'Valid permission ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'User authentication required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if permission exists
    const existingPermission = await prisma.permission.findUnique({
      where: { id: permissionId }
    });

    if (!existingPermission) {
      errorResponse(res, {}, {}, 'Permission not found', HTTP_STATUS.NOT_FOUND);
      return;
    }

    // If resourceId is provided, validate it exists
    if (resourceId) {
      const resource = await prisma.resource.findUnique({
        where: { id: resourceId }
      });

      if (!resource) {
        errorResponse(res, {}, {}, 'Resource not found', HTTP_STATUS.NOT_FOUND);
        return;
      }
    }

    // Check if new key conflicts with existing permissions (if key is being changed)
    if (key && key !== existingPermission.key) {
      const keyConflict = await prisma.permission.findUnique({
        where: { key }
      });

      if (keyConflict) {
        errorResponse(res, {}, {}, 'Permission with this key already exists', HTTP_STATUS.BAD_REQUEST);
        return;
      }
    }

    const updatedPermission = await prisma.$transaction(async (tx) => {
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

    successResponse(
      res,
      updatedPermission,
      {},
      'Permission updated successfully',
      HTTP_STATUS.OK
    );

  } catch (err: any) {
    console.error('Update permission error:', err);
    
    if (err.code === 'P2002') {
      errorResponse(res, {}, {}, 'Permission with this key already exists', HTTP_STATUS.BAD_REQUEST);
      return;
    }
    
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Delete Permission
export const deletePermission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { permissionId } = req.params;
    const currentUserId = req.user?.id;

    if (!permissionId) {
      errorResponse(res, {}, {}, 'Valid permission ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'User authentication required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if permission exists
    const permission = await prisma.permission.findUnique({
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
      errorResponse(res, {}, {}, 'Permission not found', HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Check if permission is assigned to any roles
    if (permission.rolePermissions.length > 0) {
      const assignedRoles = permission.rolePermissions.map(rp => rp.role.name);
      errorResponse(
        res,
        { assignedRoles },
        {},
        `Cannot delete permission. It is assigned to roles: ${assignedRoles.join(', ')}`,
        HTTP_STATUS.BAD_REQUEST
      );
      return;
    }

    await prisma.$transaction(async (tx) => {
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

    successResponse(
      res,
      { deletedPermissionId: permissionId },
      {},
      'Permission deleted successfully',
      HTTP_STATUS.OK
    );

  } catch (err: any) {
    console.error('Delete permission error:', err);
    
    if (err.code === 'P2003') {
      errorResponse(res, {}, {}, 'Cannot delete permission that is referenced by other records', HTTP_STATUS.BAD_REQUEST);
      return;
    }
    
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Assign Permissions to Role
export const assignPermissionsToRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const { roleId, permissionIds } = req.body;
    const currentUserId = req.user?.id;

    // Validate input
    if (!roleId) {
      errorResponse(res, {}, {}, 'Role ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!Array.isArray(permissionIds)) {
      errorResponse(res, {}, {}, 'Permission IDs must be an array', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    if (!currentUserId) {
      errorResponse(res, {}, {}, 'User authentication required', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if role exists and is active
    const role = await prisma.role.findFirst({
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
      errorResponse(res, {}, {}, 'Role not found or inactive', HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Validate all permissions exist
    if (permissionIds.length > 0) {
      const permissions = await prisma.permission.findMany({
        where: {
          id: { in: permissionIds.map((id: any) => id) }
        },
        include: {
          resource: true
        }
      });

      if (permissions.length !== permissionIds.length) {
        const foundIds = permissions.map(p => p.id);
        const missingIds = permissionIds.filter((id: any) => !foundIds.includes(id));
        errorResponse(
          res,
          { missingPermissionIds: missingIds },
          {},
          `Permissions not found: ${missingIds.join(', ')}`,
          HTTP_STATUS.BAD_REQUEST
        );
        return;
      }
    }

    // Get current permissions for comparison
    const currentPermissionIds = role.rolePerms.map(rp => rp.permission.id);
    const newPermissionIds = permissionIds.map((id: any) => id);
    
    const toAdd = newPermissionIds.filter(id => !currentPermissionIds.includes(id));
    const toRemove = currentPermissionIds.filter(id => !newPermissionIds.includes(id));

    const result = await prisma.$transaction(async (tx) => {
      // Remove existing permissions
      await tx.rolePermission.deleteMany({
        where: { roleId }
      });

      // Add new permissions
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId: any) => ({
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
        id: result!.id,
        name: result!.name,
        key: result!.key
      },
      permissions: result!.rolePerms.map(rp => ({
        id: rp.permission.id,
        name: rp.permission.name,
        key: rp.permission.key,
        resource: rp.permission.resource.name
      })),
      changes: {
        added: toAdd.length,
        removed: toRemove.length,
        total: result!.rolePerms.length
      }
    };

    successResponse(
      res,
      responseData,
      {},
      `Successfully assigned ${permissionIds.length} permissions to role`,
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Assign permissions to role error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Get Role Permissions
export const getRolePermissions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { roleId } = req.params;

    if (!roleId) {
      errorResponse(res, {}, {}, 'Role ID is required', HTTP_STATUS.BAD_REQUEST);
      return;
    }

    const role = await prisma.role.findUnique({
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
      errorResponse(res, {}, {}, 'Role not found', HTTP_STATUS.NOT_FOUND);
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

    successResponse(
      res,
      responseData,
      {},
      'Role permissions fetched successfully',
      HTTP_STATUS.OK
    );

  } catch (err) {
    console.error('Get role permissions error:', err);
    errorResponse(res, {}, err, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};