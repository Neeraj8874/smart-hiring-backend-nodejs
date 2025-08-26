import express from 'express';
import { verifyToken, requireRoles } from '../../../middleware/authMiddleware';
import { RoleName } from '../../../constants/enums';
import { createResources, deleteResources, getResources, udpateResources } from '../controllers/resources.controller';

const router = express.Router();

// Resources
router.post('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), createResources);
router.get('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), getResources);
router.put('/:id', verifyToken, requireRoles([RoleName.SUPERADMIN]), udpateResources);
router.delete('/:id', verifyToken, requireRoles([RoleName.SUPERADMIN]), deleteResources);

export default router;
