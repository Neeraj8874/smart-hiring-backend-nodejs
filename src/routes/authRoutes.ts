import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { createUser, getRoles, getUserDetails, login, resetUserPassword } from '../controllers/authController';

const router = express.Router();

router.post('/login', login);
router.post('/signup', createUser);
router.post('/user/create', verifyToken, isSuperAdmin, createUser);
router.patch('/user/:id/reset-password', verifyToken, isSuperAdmin, resetUserPassword);
router.get('/roles', getRoles);
router.get('/user/details', verifyToken, getUserDetails);

export default router;