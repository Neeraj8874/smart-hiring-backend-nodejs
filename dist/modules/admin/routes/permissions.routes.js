"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const permission_controller_1 = require("../controllers/permission.controller");
const enums_1 = require("../../../constants/enums");
const router = express_1.default.Router();
router.post('/', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), permission_controller_1.createPermission);
router.get('/', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), permission_controller_1.listPermissions);
router.get('/:permissionId', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), permission_controller_1.getPermission);
router.put('/:permissionId', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), permission_controller_1.updatePermission);
router.delete('/:permissionId', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), permission_controller_1.deletePermission);
// Roles Permissions
router.post('/roles/assign-permissions', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT]), permission_controller_1.assignPermissionsToRole);
router.post('/roles/:roleId/permissions', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT]), permission_controller_1.getRolePermissions);
exports.default = router;
