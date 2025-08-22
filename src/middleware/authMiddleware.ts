import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { errorResponse } from '../utils/response';
import { HTTP_STATUS } from '../constants/statusCodes';
import { AUTH_MESSAGES, ERROR_MESSAGES } from '../constants/messages';

// Updated interface to handle multiple roles
interface JwtPayload {
  id: string;
  email: string;
  roles: string[]; // Array of role keys/names
}

// User data with roles for request context
interface UserWithRoles {
  id: string;
  email: string;
  name: string;
  roles: {
    id: string;
    name: string;
    key: string;
  }[];
  permissions?: string[]; // Optional: flattened permissions for easy access
}

// Extend Request to include `user` with roles
declare global {
  namespace Express {
    interface Request {
      user?: UserWithRoles;
    }
  }
}

export const verifyToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    errorResponse(res, {}, {}, 'Missing Token!', HTTP_STATUS.UNAUTHORIZED);
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    
    if (!decoded.id) {
      errorResponse(res, {}, {}, 'Invalid Token Payload!', 498);
      return;
    }

    // Fetch user with all roles and permissions
    const user = await prisma.user.findUnique({
      where: { id: decoded.id, isActive: true },
      include: {
        userRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                key: true,
                isActive: true,
                rolePerms: {
                  include: {
                    permission: {
                      select: {
                        id: true,
                        name: true,
                        key: true,
                        resource: {
                          select: {
                            name: true
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
    });

    if (!user) {
      errorResponse(res, {}, {}, AUTH_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
      return;
    }

    // Filter active roles only
    const activeRoles = user.userRoles
      .filter(ur => ur.role.isActive)
      .map(ur => ur.role);

    if (activeRoles.length === 0) {
      errorResponse(res, {}, {}, 'No active roles found for user', HTTP_STATUS.FORBIDDEN);
      return;
    }

    // Flatten permissions for easy access
    const permissions = activeRoles.reduce((acc: string[], role) => {
      const rolePermissions = role.rolePerms.map(rp => 
        `${rp.permission.resource.name}:${rp.permission.key}`
      );
      return [...acc, ...rolePermissions];
    }, []);

    // Set user context
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      roles: activeRoles.map(role => ({
        id: role.id,
        name: role.name,
        key: role.key
      })),
      permissions: [...new Set(permissions)] // Remove duplicates
    };

    next();
  } catch (err) {
    console.error('Token verification error:', err);
    errorResponse(res, {}, {}, 'Invalid Token!', 498);
  }
};

// Updated SuperAdmin check
export const isSuperAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = req.user;

    if (!user) {
      errorResponse(res, {}, {}, 'Unauthorized: User not found', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if user has SuperAdmin role
    const hasSuperAdminRole = user.roles.some(role => 
      role.key === 'SUPER_ADMIN' || role.name === 'SUPERADMIN'
    );

    if (!hasSuperAdminRole) {
      errorResponse(res, {}, {}, 'Only SuperAdmin allowed', HTTP_STATUS.FORBIDDEN);
      return;
    }

    next();
  } catch (error) {
    console.error('isSuperAdmin error:', error);
    errorResponse(res, {}, {}, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// Updated role-based access control
export const requireRoles = (allowedRoleKeys: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user) {
      errorResponse(res, {}, {}, 'Unauthorized: User not authenticated', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if user has any of the required roles
    const hasRequiredRole = user.roles.some(role => 
      allowedRoleKeys.includes(role.key) || allowedRoleKeys.includes(role.name)
    );

    if (!hasRequiredRole) {
      errorResponse(
        res, 
        { 
          userRoles: user.roles.map(r => r.key),
          requiredRoles: allowedRoleKeys 
        }, 
        {}, 
        'Access Denied: Insufficient role permissions', 
        HTTP_STATUS.FORBIDDEN
      );
      return;
    }

    next();
  };
};

// New permission-based access control
export const requirePermissions = (requiredPermissions: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user || !user.permissions) {
      errorResponse(res, {}, {}, 'Unauthorized: User not authenticated', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check if user has all required permissions
    const hasAllPermissions = requiredPermissions.every(permission => 
      user.permissions!.includes(permission)
    );

    if (!hasAllPermissions) {
      const missingPermissions = requiredPermissions.filter(permission => 
        !user.permissions!.includes(permission)
      );
      
      errorResponse(
        res, 
        { 
          userPermissions: user.permissions,
          missingPermissions 
        }, 
        {}, 
        'Access Denied: Insufficient permissions', 
        HTTP_STATUS.FORBIDDEN
      );
      return;
    }

    next();
  };
};

// Utility function to check if user has specific permission
export const hasPermission = (user: UserWithRoles, permission: string): boolean => {
  return user.permissions?.includes(permission) || false;
};

// Utility function to check if user has specific role
export const hasRole = (user: UserWithRoles, roleKey: string): boolean => {
  return user.roles.some(role => role.key === roleKey || role.name === roleKey);
};

// Combined middleware for backward compatibility
export const requireAuth = (allowedRoleKeys: string[]) => {
  return requireRoles(allowedRoleKeys);
};

// Advanced access control - OR logic for roles/permissions
export const requireRoleOrPermission = (
  allowedRoleKeys: string[], 
  allowedPermissions: string[]
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user) {
      errorResponse(res, {}, {}, 'Unauthorized: User not authenticated', HTTP_STATUS.UNAUTHORIZED);
      return;
    }

    // Check roles
    const hasRequiredRole = user.roles.some(role => 
      allowedRoleKeys.includes(role.key) || allowedRoleKeys.includes(role.name)
    );

    // Check permissions
    const hasRequiredPermission = allowedPermissions.some(permission => 
      user.permissions?.includes(permission) || false
    );

    if (!hasRequiredRole && !hasRequiredPermission) {
      errorResponse(
        res, 
        { 
          userRoles: user.roles.map(r => r.key),
          userPermissions: user.permissions,
          requiredRoles: allowedRoleKeys,
          requiredPermissions: allowedPermissions
        }, 
        {}, 
        'Access Denied: Insufficient role or permission', 
        HTTP_STATUS.FORBIDDEN
      );
      return;
    }

    next();
  };
};