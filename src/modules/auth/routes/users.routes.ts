import express from 'express';
import { verifyToken } from '../../../middleware/authMiddleware';
import { azureCallback, azureRedirect, completeAzureLogin, forgotPassword, getUserDetails, login, resetPassword, signup } from '../controllers/users.controller';

const router = express.Router();
router.get("/azure/login", azureRedirect);
router.get("/azure/callback", azureCallback);
// router.get("/azure/complete", completeAzureLogin);
router.post('/login', login);
router.post('/signup', signup);
router.get('/user/details', verifyToken, getUserDetails);
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)


export default router;