"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserById = exports.hardDeleteUser = exports.deleteUser = exports.editUser = exports.createUserSingleRole = exports.createUser = exports.resetUserPassword = exports.getUsers = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const validators_1 = require("../../../utils/validators");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
const getUsers = async (req, res) => {
    try {
        const { page = '1', limit = '10', search = '', sortBy = 'createdAt', order = 'desc', } = req.query;
        const pageNumber = parseInt(page);
        const pageSize = parseInt(limit);
        const skip = (pageNumber - 1) * pageSize;
        const whereClause = {};
        if (search) {
            whereClause.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [users, total] = await Promise.all([
            db_1.prisma.user.findMany({
                skip,
                take: pageSize,
                orderBy: {
                    [sortBy]: order,
                },
                where: whereClause,
                include: {
                    userRoles: {
                        select: {
                            id: true,
                            role: {
                                select: {
                                    id: true,
                                    key: true,
                                    name: true,
                                },
                            },
                        },
                    },
                    histories: true,
                    changedHistories: true,
                    auditLogs: true
                },
            }),
            db_1.prisma.user.count({ where: whereClause }),
        ]);
        (0, response_1.successResponse)(res, {
            page: pageNumber,
            totalPages: Math.ceil(total / pageSize),
            totalItems: total,
            users,
        }, {}, 'Users fetched successfully!', 200);
    }
    catch (error) {
        console.error('Error fetching users:', error);
        (0, response_1.errorResponse)(res, {}, error, 'Failed to fetch users', 500);
    }
};
exports.getUsers = getUsers;
const resetUserPassword = async (req, res) => {
    try {
        const { id } = req.params;
        const { newPassword } = req.body;
        if (!newPassword || !(0, validators_1.isValidPassword)(newPassword)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const user = await db_1.prisma.user.findUnique({ where: { id } });
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
        }
        const hashedPassword = await bcryptjs_1.default.hash(newPassword, 10);
        await db_1.prisma.user.update({
            where: { id },
            data: { password: hashedPassword },
        });
        (0, response_1.successResponse)(res, {}, {}, 'Password Reset Successfully!', 200);
    }
    catch (err) {
        console.error(err);
        (0, response_1.errorResponse)(res, {}, err, 'Failed to reset password', 500);
    }
};
exports.resetUserPassword = resetUserPassword;
// Create New User (by SuperAdmin Only)
const createUser = async (req, res) => {
    try {
        const { name, email, password, roleIds } = req.body; // Changed roleId to roleIds (array)
        if (!email || !(0, validators_1.isValidEmail)(email)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_EMAIL_ID, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const doesUserExist = await db_1.prisma.user.findUnique({ where: { email } });
        // Check if User already exists or not
        if (doesUserExist) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_EXIST, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate Password
        if (!password || !(0, validators_1.isValidPassword)(password)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check RoleIds - now expects array, but handle single role for backward compatibility
        let rolesToAssign = [];
        if (roleIds) {
            // Handle both single role (string) and multiple roles (array)
            rolesToAssign = Array.isArray(roleIds) ? roleIds : [roleIds];
        }
        else {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.ADMIN_MESSAGES.ROLE_NOT_FOUND, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Validate that at least one role is provided
        if (rolesToAssign.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.ADMIN_MESSAGES.ROLE_NOT_FOUND, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if all roles exist
        const roleRecords = await db_1.prisma.role.findMany({
            where: {
                id: { in: rolesToAssign },
                isActive: true
            },
        });
        if (roleRecords.length !== rolesToAssign.length) {
            const foundRoleIds = roleRecords.map(role => role.id);
            const missingRoleIds = rolesToAssign.filter(roleId => !foundRoleIds.includes(roleId));
            (0, response_1.errorResponse)(res, { missingRoleIds }, {}, `Roles not found: ${missingRoleIds.join(', ')}`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Hash password
        const hashedPassword = await bcryptjs_1.default.hash(password, 10);
        // Create user with roles in a transaction
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Create user
            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                },
            });
            // Create user-role relationships
            const userRoleData = rolesToAssign.map(roleId => ({
                userId: newUser.id,
                roleId: roleId,
            }));
            await tx.userRole.createMany({
                data: userRoleData,
            });
            // Return user with roles
            return await tx.user.findUnique({
                where: { id: newUser.id },
                include: {
                    userRoles: {
                        include: {
                            role: {
                                select: {
                                    id: true,
                                    name: true,
                                    key: true,
                                }
                            }
                        }
                    }
                },
            });
        });
        // Transform the response to make it cleaner
        const responseUser = {
            id: result.id,
            name: result.name,
            email: result.email,
            isActive: result.isActive,
            roles: result.userRoles.map(ur => ur.role),
            createdAt: result.createdAt,
            updatedAt: result.updatedAt,
        };
        (0, response_1.successResponse)(res, responseUser, {}, 'User Created Successfully!', statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (err) {
        console.error('Create user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createUser = createUser;
// Alternative version if you want to keep single role assignment for simplicity
const createUserSingleRole = async (req, res) => {
    try {
        const { name, email, password, roleId } = req.body;
        if (!email || !(0, validators_1.isValidEmail)(email)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_EMAIL_ID, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const doesUserExist = await db_1.prisma.user.findUnique({ where: { email } });
        if (doesUserExist) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_EXIST, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!password || !(0, validators_1.isValidPassword)(password)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!roleId) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.ADMIN_MESSAGES.ROLE_NOT_FOUND, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if role exists and is active
        const roleRecord = await db_1.prisma.role.findFirst({
            where: {
                id: roleId,
                isActive: true
            },
        });
        if (!roleRecord) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.ADMIN_MESSAGES.ROLE_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const hashedPassword = await bcryptjs_1.default.hash(password, 10);
        // Create user with role assignment in transaction
        const result = await db_1.prisma.$transaction(async (tx) => {
            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    userRoles: {
                        create: {
                            roleId: roleId,
                        }
                    }
                },
                include: {
                    userRoles: {
                        include: {
                            role: {
                                select: {
                                    id: true,
                                    name: true,
                                    key: true,
                                }
                            }
                        }
                    }
                },
            });
            return newUser;
        });
        const responseUser = {
            id: result.id,
            name: result.name,
            email: result.email,
            isActive: result.isActive,
            roles: result.userRoles.map(ur => ur.role),
            createdAt: result.createdAt,
            updatedAt: result.updatedAt,
        };
        (0, response_1.successResponse)(res, responseUser, {}, 'User Created Successfully!', statusCodes_1.HTTP_STATUS.CREATED);
    }
    catch (err) {
        console.error('Create user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createUserSingleRole = createUserSingleRole;
// Edit User API
const editUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, email, password, roleIds } = req.body;
        // Validate user ID
        if (!id) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if user exists
        const existingUser = await db_1.prisma.user.findUnique({
            where: { id },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });
        if (!existingUser) {
            (0, response_1.errorResponse)(res, {}, {}, 'User not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Validate email if provided
        if (email && !(0, validators_1.isValidEmail)(email)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_EMAIL_ID, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if email already exists for another user
        if (email && email !== existingUser.email) {
            const emailExists = await db_1.prisma.user.findUnique({
                where: {
                    email,
                    NOT: { id }
                }
            });
            if (emailExists) {
                (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.USER_EXIST, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
        }
        // Validate password if provided
        if (password && !(0, validators_1.isValidPassword)(password)) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.AUTH_MESSAGES.INVALID_PASSWORD, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Handle roles if provided
        let rolesToAssign = [];
        if (roleIds !== undefined) {
            if (roleIds === null || (Array.isArray(roleIds) && roleIds.length === 0)) {
                (0, response_1.errorResponse)(res, {}, {}, 'At least one role is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
                return;
            }
            rolesToAssign = Array.isArray(roleIds) ? roleIds : [roleIds];
            // Check if all roles exist
            const roleRecords = await db_1.prisma.role.findMany({
                where: {
                    id: { in: rolesToAssign },
                    isActive: true
                },
            });
            if (roleRecords.length !== rolesToAssign.length) {
                const foundRoleIds = roleRecords.map(role => role.id);
                const missingRoleIds = rolesToAssign.filter(roleId => !foundRoleIds.includes(roleId));
                (0, response_1.errorResponse)(res, { missingRoleIds }, {}, `Roles not found: ${missingRoleIds.join(', ')}`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
                return;
            }
        }
        // Prepare update data
        const updateData = {};
        if (name !== undefined)
            updateData.name = name;
        if (email !== undefined)
            updateData.email = email;
        if (password) {
            updateData.password = await bcryptjs_1.default.hash(password, 10);
        }
        // Update user in transaction
        const result = await db_1.prisma.$transaction(async (tx) => {
            // Update user basic info
            const updatedUser = await tx.user.update({
                where: { id },
                data: updateData,
            });
            // Update roles if provided
            if (roleIds !== undefined) {
                // Delete existing user-role relationships
                await tx.userRole.deleteMany({
                    where: { userId: id }
                });
                // Create new user-role relationships
                if (rolesToAssign.length > 0) {
                    const userRoleData = rolesToAssign.map(roleId => ({
                        userId: id,
                        roleId: roleId,
                    }));
                    await tx.userRole.createMany({
                        data: userRoleData,
                    });
                }
            }
            // Return updated user with roles
            return await tx.user.findUnique({
                where: { id },
                include: {
                    userRoles: {
                        include: {
                            role: {
                                select: {
                                    id: true,
                                    name: true,
                                    key: true,
                                }
                            }
                        }
                    }
                },
            });
        });
        // Transform the response
        const responseUser = {
            id: result.id,
            name: result.name,
            email: result.email,
            isActive: result.isActive,
            roles: result.userRoles.map(ur => ur.role),
            createdAt: result.createdAt,
            updatedAt: result.updatedAt,
        };
        (0, response_1.successResponse)(res, responseUser, {}, 'User updated successfully!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Edit user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.editUser = editUser;
// Delete User API (Soft Delete)
const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;
        // Validate user ID
        if (!id) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if user exists and is active
        const existingUser = await db_1.prisma.user.findUnique({
            where: { id }
        });
        if (!existingUser) {
            (0, response_1.errorResponse)(res, {}, {}, 'User not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        if (!existingUser.isActive) {
            (0, response_1.errorResponse)(res, {}, {}, 'User is already inactive', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Soft delete user (set isActive to false)
        const deletedUser = await db_1.prisma.user.update({
            where: { id },
            data: {
                isActive: false,
                updatedAt: new Date()
            },
            select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
                updatedAt: true
            }
        });
        (0, response_1.successResponse)(res, deletedUser, {}, 'User deleted successfully!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Delete user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.deleteUser = deleteUser;
// Hard Delete User API (Permanent deletion - use with caution)
const hardDeleteUser = async (req, res) => {
    try {
        const { id } = req.params;
        // Validate user ID
        if (!id) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Check if user exists
        const existingUser = await db_1.prisma.user.findUnique({
            where: { id }
        });
        if (!existingUser) {
            (0, response_1.errorResponse)(res, {}, {}, 'User not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Hard delete user and related data in transaction
        await db_1.prisma.$transaction(async (tx) => {
            // First delete user-role relationships
            await tx.userRole.deleteMany({
                where: { userId: id }
            });
            // Then delete the user
            await tx.user.delete({
                where: { id }
            });
        });
        (0, response_1.successResponse)(res, { id }, {}, 'User permanently deleted!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Hard delete user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.hardDeleteUser = hardDeleteUser;
// Get User by ID API (Bonus utility function)
const getUserById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id) {
            (0, response_1.errorResponse)(res, {}, {}, 'User ID is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        const user = await db_1.prisma.user.findUnique({
            where: { id },
            include: {
                userRoles: {
                    include: {
                        role: {
                            select: {
                                id: true,
                                name: true,
                                key: true,
                            }
                        }
                    }
                }
            },
        });
        if (!user) {
            (0, response_1.errorResponse)(res, {}, {}, 'User not found', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Transform the response
        const responseUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            isActive: user.isActive,
            roles: user.userRoles.map(ur => ur.role),
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
        (0, response_1.successResponse)(res, responseUser, {}, 'User retrieved successfully!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error('Get user error:', err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getUserById = getUserById;
