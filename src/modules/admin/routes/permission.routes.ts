import express from 'express';
import { verifyToken, isSuperAdmin, requireRoles } from '../../../middleware/authMiddleware';
import { assignPermissionsToRole, createPermission, deletePermission, getPermission, getRolePermissions, listPermissions, updatePermission } from '../controllers/permission.controller';
import { RoleName } from '../../../constants/enums';
import { createResources, deleteResources, getResources, udpateResources } from '../controllers/resources.controller';

const router = express.Router();

router.post('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), createPermission);
router.get('/', verifyToken, requireRoles([RoleName.SUPERADMIN]), listPermissions);
router.get('/:permissionId', verifyToken, requireRoles([RoleName.SUPERADMIN]), getPermission);
router.put('/:permissionId', verifyToken, requireRoles([RoleName.SUPERADMIN]), updatePermission);
router.delete('/:permissionId', verifyToken, requireRoles([RoleName.SUPERADMIN]), deletePermission);

// Roles Permissions
router.post('/roles/assign-permissions', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT]), assignPermissionsToRole);
router.post('/roles/:roleId/permissions', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT]), getRolePermissions);

// Resources
router.post('/resources', verifyToken, requireRoles([RoleName.SUPERADMIN]), createResources);
router.get('/resources', verifyToken, requireRoles([RoleName.SUPERADMIN]), getResources);
router.put('/resources', verifyToken, requireRoles([RoleName.SUPERADMIN]), udpateResources);
router.delete('/resources', verifyToken, requireRoles([RoleName.SUPERADMIN]), deleteResources);



export default router;
