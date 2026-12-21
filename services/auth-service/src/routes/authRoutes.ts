import { Router, type Router as RouterType } from 'express';
import rateLimit from 'express-rate-limit';
import {
  signup,
  login,
  logout,
  me,
  allowSubdomain,
  getStoreBySlug,
  getStoreById,
  checkSubdomain,
  changeSubdomain,
} from '../controllers/authController.js';
import { checkReset, forgotPassword, resetPassword } from '../controllers/passwordController.js';
import { sendSignupCode } from '../controllers/signupCodeController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router: RouterType = Router();

const tooMany = { success: false, message: 'Too many tries. Wait 15 minutes, then try again.' };
const limit = (max: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false, message: tooMany });

router.post('/signup/code', limit(10), sendSignupCode);
router.post('/signup', limit(30), signup);
router.post('/login', login);
router.post('/logout', logout);
router.post('/forgot-password', limit(10), forgotPassword);
router.post('/reset-password/check', limit(60), checkReset);
router.post('/reset-password', limit(20), resetPassword);

router.get('/me', requireAuth, me);
router.get('/subdomains/allow', allowSubdomain);
router.get('/subdomains/check', checkSubdomain);
router.put('/store/subdomain', requireAuth, changeSubdomain);
router.get('/internal/stores/by-slug/:slug', getStoreBySlug);
router.get('/internal/stores/by-id/:id', getStoreById);

export default router;
