import express from 'express';
import { verifyToken, isSuperAdmin } from '../middleware/authMiddleware';
import { forgotPassword, getUserDetails, login, resetPassword, signup } from '../controllers/authController';

const router = express.Router();

router.post('/login', login);
router.post('/signup', signup);
router.get('/user/details', verifyToken, getUserDetails);
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)


export default router;