import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { createUser, getRoles, getUsers, resetUserPassword } from '../controllers/adminController';

const router = express.Router();

router.get('/users', verifyToken, getUsers);
router.get('/users/:id', verifyToken, getUsers);
router.get('/roles', getRoles);
router.patch('/users/:id/reset-password', verifyToken, isSuperAdmin, resetUserPassword);
router.post('/users/create', verifyToken, isSuperAdmin, createUser);

export default router;
