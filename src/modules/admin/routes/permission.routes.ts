import express from 'express';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';
import { createPermission, deletePermission, listPermissions } from '../controllers/permission.controller';

const router = express.Router();

router.get('/', verifyToken, isSuperAdmin, listPermissions);
router.post('/', verifyToken, isSuperAdmin, createPermission);
// router.put('/:id', verifyToken, isSuperAdmin, update);
router.delete('/:id', verifyToken, isSuperAdmin, deletePermission);


export default router;
