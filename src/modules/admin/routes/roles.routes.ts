import express from 'express';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';
import { createRole, deleteRole, getRoles, updateRole } from '../controllers/roles.controller';

const router = express.Router();

router.get('/', verifyToken, getRoles);
router.post('/', verifyToken, isSuperAdmin, createRole);
router.put('/:id', verifyToken, isSuperAdmin, updateRole);
router.delete('/:id', verifyToken, isSuperAdmin, deleteRole);


export default router;
