import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { listAuditLogs } from '../controllers/audit.controller.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles(ROLES.ADMIN));

router.get('/', listAuditLogs);

export default router;
