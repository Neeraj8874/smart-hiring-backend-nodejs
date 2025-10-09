"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteRole = exports.updateRole = exports.createRole = exports.getRoles = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
const misc_1 = require("../../../utils/misc");
// Fetch All Roles
const getRoles = async (req, res) => {
    try {
        const roles = await db_1.prisma.role.findMany({
            where: { isActive: true },
            include: {
                userRoles: true,
                rolePerms: true
            }
        });
        (0, response_1.successResponse)(res, { roles }, {}, 'Roles Fetched!', statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getRoles = getRoles;
// Create New Role
const createRole = async (req, res) => {
    try {
        const { name } = req.body;
        const role = await db_1.prisma.role.create({
            data: {
                name,
                key: (0, misc_1.upperCaseUnderScore)(name), // auto-generate key
            },
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.ROLE_CREATED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.log(err);
        (0, response_1.errorResponse)(res, {}, err, 'Failed to create role', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createRole = createRole;
// Update Role
const updateRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, isActive } = req.body;
        const updateData = { isActive };
        if (name) {
            updateData.name = name;
            updateData.key = (0, misc_1.upperCaseUnderScore)(name); // update key too if name changes
        }
        const role = await db_1.prisma.role.update({
            where: { id }, // ensure id is number
            data: updateData,
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.ROLE_UPDATED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        (0, response_1.errorResponse)(res, {}, err, 'Failed to update role', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.updateRole = updateRole;
// Delete Role if No user is assigned with the role
const deleteRole = async (req, res) => {
    try {
        const { id } = req.params;
        const roleId = id;
        // Check if role has any users before deleting
        const users = await db_1.prisma.user.findMany({
            where: {
                userRoles: {
                    some: { id: roleId }, // ✅ check if any UserRole points to this role
                },
            },
        });
        if (users.length > 0) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.ADMIN_MESSAGES.ROLE_ASSIGNED_TO_USERS, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Soft delete
        const role = await db_1.prisma.role.update({
            where: { id: roleId },
            data: { isActive: false },
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.ROLE_DELETED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error(err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.deleteRole = deleteRole;
