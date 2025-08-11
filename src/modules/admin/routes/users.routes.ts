import express from 'express';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';
import { createUser, getUsers, resetUserPassword } from '../controllers/users.controller';

const router = express.Router();

router.get('/', verifyToken, getUsers);
router.get('/:id', verifyToken, getUsers);
router.post('/', verifyToken, isSuperAdmin, createUser);
router.patch('/:id/reset-password', verifyToken, isSuperAdmin, resetUserPassword);


export default router;
