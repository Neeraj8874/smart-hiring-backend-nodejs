import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { getUsers } from '../controllers/userController';

const router = express.Router();

router.get('/', verifyToken, getUsers);
router.get('/:id', verifyToken, getUsers);

export default router;
