import express from 'express';
import { verifyToken, isSuperAdmin, requireRoles } from '../../../middleware/authMiddleware';
import { assignPermissionsToRole, createPermission, deletePermission, getPermission, getRolePermissions, listPermissions, updatePermission } from '../controllers/permission.controller';
import { RoleName } from '../../../constants/enums';
import { createResources, deleteResources, getResources, udpateResources } from '../controllers/resources.controller';

const router = express.Router();

// Resources
router.post('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), createResources);
router.get('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), getResources);
router.put('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), udpateResources);
router.delete('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), deleteResources);

export default router;
