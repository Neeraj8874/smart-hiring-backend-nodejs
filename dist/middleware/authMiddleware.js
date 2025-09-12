"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRoleOrPermission = exports.requireAuth = exports.hasRole = exports.hasPermission = exports.requirePermissions = exports.requireRoles = exports.isSuperAdmin = exports.verifyToken = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../config/db");
const response_1 = require("../utils/response");
const statusCodes_1 = require("../constants/statusCodes");
const messages_1 = require("../constants/messages");
const verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        (0, response_1.errorResponse)(res, {}, {}, 'Missing Token!', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
        return;
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        if (!decoded.id) {
            (0, response_1.errorResponse)(res, {}, {}, 'Invalid Token Payload!', 498);
            return;
        }
        // Fetch user with all roles and permissions
        const user = await db_1.prisma.user.findUnique({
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
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Filter active roles only
        const activeRoles = user.userRoles
            .filter(ur => ur.role.isActive)
            .map(ur => ur.role);
        if (activeRoles.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No active roles found for user', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        // Flatten permissions for easy access
        const permissions = activeRoles.reduce((acc, role) => {
            const rolePermissions = role.rolePerms.map(rp => `${rp.permission.resource.name}:${rp.permission.key}`);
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
    }
    catch (err) {
        console.error('Token verification error:', err);
        (0, response_1.errorResponse)(res, {}, {}, 'Invalid Token!', 498);
    }
};
exports.verifyToken = verifyToken;
// Updated SuperAdmin check
const isSuperAdmin = async (req, res, next) => {
    try {
        const user = req.user;
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, 'Unauthorized: User not found', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if user has SuperAdmin role
        const hasSuperAdminRole = user.roles.some(role => role.key === 'SUPERADMIN' || role.name === 'SUPERADMIN');
        if (!hasSuperAdminRole) {
            (0, response_1.errorResponse)(res, {}, {}, 'Only SuperAdmin allowed', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        next();
    }
    catch (error) {
        console.error('isSuperAdmin error:', error);
        (0, response_1.errorResponse)(res, {}, {}, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.isSuperAdmin = isSuperAdmin;
// Updated role-based access control
const requireRoles = (allowedRoleKeys) => {
    return (req, res, next) => {
        const user = req.user;
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, 'Unauthorized: User not authenticated', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if user has any of the required roles
        const hasRequiredRole = user.roles.some(role => allowedRoleKeys.includes(role.key) || allowedRoleKeys.includes(role.name));
        if (!hasRequiredRole) {
            (0, response_1.errorResponse)(res, {
                userRoles: user.roles.map(r => r.key),
                requiredRoles: allowedRoleKeys
            }, {}, 'Access Denied: Insufficient role permissions', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        next();
    };
};
exports.requireRoles = requireRoles;
// New permission-based access control
const requirePermissions = (requiredPermissions) => {
    return (req, res, next) => {
        const user = req.user;
        if (!user || !user.permissions) {
            (0, response_1.errorResponse)(res, {}, {}, 'Unauthorized: User not authenticated', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check if user has all required permissions
        const hasAllPermissions = requiredPermissions.every(permission => user.permissions.includes(permission));
        if (!hasAllPermissions) {
            const missingPermissions = requiredPermissions.filter(permission => !user.permissions.includes(permission));
            (0, response_1.errorResponse)(res, {
                userPermissions: user.permissions,
                missingPermissions
            }, {}, 'Access Denied: Insufficient permissions', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        next();
    };
};
exports.requirePermissions = requirePermissions;
// Utility function to check if user has specific permission
const hasPermission = (user, permission) => {
    return user.permissions?.includes(permission) || false;
};
exports.hasPermission = hasPermission;
// Utility function to check if user has specific role
const hasRole = (user, roleKey) => {
    return user.roles.some(role => role.key === roleKey || role.name === roleKey);
};
exports.hasRole = hasRole;
// Combined middleware for backward compatibility
const requireAuth = (allowedRoleKeys) => {
    return (0, exports.requireRoles)(allowedRoleKeys);
};
exports.requireAuth = requireAuth;
// Advanced access control - OR logic for roles/permissions
const requireRoleOrPermission = (allowedRoleKeys, allowedPermissions) => {
    return (req, res, next) => {
        const user = req.user;
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, 'Unauthorized: User not authenticated', statusCodes_1.HTTP_STATUS.UNAUTHORIZED);
            return;
        }
        // Check roles
        const hasRequiredRole = user.roles.some(role => allowedRoleKeys.includes(role.key) || allowedRoleKeys.includes(role.name));
        // Check permissions
        const hasRequiredPermission = allowedPermissions.some(permission => user.permissions?.includes(permission) || false);
        if (!hasRequiredRole && !hasRequiredPermission) {
            (0, response_1.errorResponse)(res, {
                userRoles: user.roles.map(r => r.key),
                userPermissions: user.permissions,
                requiredRoles: allowedRoleKeys,
                requiredPermissions: allowedPermissions
            }, {}, 'Access Denied: Insufficient role or permission', statusCodes_1.HTTP_STATUS.FORBIDDEN);
            return;
        }
        next();
    };
};
exports.requireRoleOrPermission = requireRoleOrPermission;
