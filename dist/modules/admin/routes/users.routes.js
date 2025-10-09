"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const users_controller_1 = require("../controllers/users.controller");
const userRoles_controller_1 = require("../controllers/userRoles.controller");
const enums_1 = require("../../../constants/enums");
const router = express_1.default.Router();
router.get('/', authMiddleware_1.verifyToken, users_controller_1.getUsers);
router.get('/:id', authMiddleware_1.verifyToken, users_controller_1.getUsers);
router.post('/', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, users_controller_1.createUser);
router.patch('/:id/reset-password', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, users_controller_1.resetUserPassword);
router.put('/:id', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, users_controller_1.editUser);
router.delete('/:id', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, users_controller_1.deleteUser);
// User Roles
router.post('/assign-roles', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT]), userRoles_controller_1.assignRolesToUser);
router.post('/remove-roles', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT]), userRoles_controller_1.removeRolesFromUser);
router.put('/roles', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT]), userRoles_controller_1.updateUserRoles);
router.get('/:userId/roles', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN, enums_1.RoleName.ADMIN_IT, enums_1.RoleName.HIRING_MANAGER]), userRoles_controller_1.getUserRoles);
exports.default = router;
