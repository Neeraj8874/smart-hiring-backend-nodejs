"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteResources = exports.udpateResources = exports.createResources = exports.getResources = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
const misc_1 = require("../../../utils/misc");
// Fetch All Roles
const getResources = async (req, res) => {
    try {
        const resource = await db_1.prisma.resource.findMany({
            where: { isActive: true }
        });
        if (!resource) {
            (0, response_1.errorResponse)(res, {}, {}, 'Resource not found!', statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        (0, response_1.successResponse)(res, { data: resource }, {}, messages_1.ADMIN_MESSAGES.RESOURCE_FETCHED, 200);
    }
    catch (error) {
        (0, response_1.errorResponse)(res, {}, error, 'Failed to retrieve resource', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.getResources = getResources;
// Create New Role
const createResources = async (req, res) => {
    try {
        const { name, description } = req.body;
        const role = await db_1.prisma.resource.create({
            data: {
                name: (0, misc_1.upperCaseUnderScore)(name),
                description
            },
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.RESOURCE_CREATED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.log(err);
        (0, response_1.errorResponse)(res, {}, err, 'Failed to create resource', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.createResources = createResources;
// Update Role
const udpateResources = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, isActive } = req.body;
        const updateData = { isActive };
        if (name) {
            updateData.name = name;
            updateData.description = description;
        }
        const role = await db_1.prisma.resource.update({
            where: { id }, // ensure id is number
            data: updateData,
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.RESOURCE_UPDATED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        (0, response_1.errorResponse)(res, {}, err, 'Failed to update resource', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.udpateResources = udpateResources;
// Delete Role if No user is assigned with the role
const deleteResources = async (req, res) => {
    try {
        const { id } = req.params;
        const resourceId = id;
        // Soft delete
        const role = await db_1.prisma.resource.update({
            where: { id: resourceId },
            data: { isActive: false },
        });
        (0, response_1.successResponse)(res, { role }, {}, messages_1.ADMIN_MESSAGES.RESOURCE_DELETED, statusCodes_1.HTTP_STATUS.OK);
    }
    catch (err) {
        console.error(err);
        (0, response_1.errorResponse)(res, {}, err, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.deleteResources = deleteResources;
