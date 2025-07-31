import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { createRole, createUser, deleteRole, getRoles, getUsers, resetUserPassword, updateRole } from '../controllers/adminController';

const router = express.Router();

router.get('/users', verifyToken, getUsers);
router.get('/users/:id', verifyToken, getUsers);
router.post('/users', verifyToken, isSuperAdmin, createUser);
router.get('/roles', verifyToken, getRoles);
router.post('/roles', verifyToken, isSuperAdmin, createRole);
router.put('/roles/:id', verifyToken, isSuperAdmin, updateRole);
router.delete('/roles/:id', verifyToken, isSuperAdmin, deleteRole);
router.patch('/users/:id/reset-password', verifyToken, isSuperAdmin, resetUserPassword);


export default router;
