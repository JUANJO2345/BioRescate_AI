import { Router } from 'express';
import { login, me, listRoles } from '../controllers/auth.controller.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { ROLES } from '../config/roles.js';

const router = Router();

router.post('/login', login);
router.get('/me', authenticateJWT, me);
router.get('/roles', authenticateJWT, authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR), listRoles);

export default router;
