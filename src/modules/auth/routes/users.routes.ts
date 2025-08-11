import express from 'express';
import { verifyToken } from '../../../middleware/authMiddleware';
import { forgotPassword, getUserDetails, login, resetPassword, signup } from '../controllers/authUsers.controller';

const router = express.Router();

router.post('/login', login);
router.post('/signup', signup);
router.get('/user/details', verifyToken, getUserDetails);
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)


export default router;