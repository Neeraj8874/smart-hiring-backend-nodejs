"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const enums_1 = require("../../../constants/enums");
const resources_controller_1 = require("../controllers/resources.controller");
const router = express_1.default.Router();
// Resources
router.post('/', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), resources_controller_1.createResources);
router.get('/', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), resources_controller_1.getResources);
router.put('/:id', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), resources_controller_1.udpateResources);
router.delete('/:id', authMiddleware_1.verifyToken, (0, authMiddleware_1.requireRoles)([enums_1.RoleName.SUPERADMIN]), resources_controller_1.deleteResources);
exports.default = router;
