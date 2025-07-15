import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { getUserDetails, login, signup } from '../controllers/authController';

const router = express.Router();

router.post('/login', login);
router.post('/signup', signup);
router.get('/user/details', verifyToken, getUserDetails);

export default router;