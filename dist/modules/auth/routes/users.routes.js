"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const users_controller_1 = require("../controllers/users.controller");
const router = express_1.default.Router();
router.get("/azure/login", users_controller_1.azureRedirect);
router.get("/azure/callback", users_controller_1.azureCallback);
// router.get("/azure/complete", completeAzureLogin);
router.post('/login', users_controller_1.login);
router.post('/signup', users_controller_1.signup);
router.get('/user/details', authMiddleware_1.verifyToken, users_controller_1.getUserDetails);
router.post('/forgot-password', users_controller_1.forgotPassword);
router.post('/reset-password', users_controller_1.resetPassword);
exports.default = router;
