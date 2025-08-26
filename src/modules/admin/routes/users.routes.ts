import express from 'express';
import { verifyToken, isSuperAdmin, requireRoles } from '../../../middleware/authMiddleware';
import { createUser, deleteUser, editUser, getUsers, resetUserPassword } from '../controllers/users.controller';
import { assignRoleToUser } from '../services/rbacServices';
import { assignRolesToUser, getUserRoles, removeRolesFromUser, updateUserRoles } from '../controllers/userRoles.controller';
import { RoleName } from '../../../constants/enums';

const router = express.Router();

router.get('/', verifyToken, getUsers);
router.get('/:id', verifyToken, getUsers);
router.post('/', verifyToken, isSuperAdmin, createUser);
router.patch('/:id/reset-password', verifyToken, isSuperAdmin, resetUserPassword);
router.put('/:id', verifyToken, isSuperAdmin, editUser)
router.delete('/:id', verifyToken, isSuperAdmin, deleteUser)

// User Roles
router.post('/assign-roles', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT]), assignRolesToUser);
router.post('/remove-roles', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT]), removeRolesFromUser);
router.put('/roles', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT]), updateUserRoles);
router.get('/:userId/roles', verifyToken, requireRoles([RoleName.SUPERADMIN, RoleName.ADMIN_IT, RoleName.HIRING_MANAGER]), getUserRoles);


export default router;
