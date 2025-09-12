"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const roles_controller_1 = require("../controllers/roles.controller");
const router = express_1.default.Router();
router.get('/', authMiddleware_1.verifyToken, roles_controller_1.getRoles);
router.post('/', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, roles_controller_1.createRole);
router.put('/:id', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, roles_controller_1.updateRole);
router.delete('/:id', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, roles_controller_1.deleteRole);
exports.default = router;
