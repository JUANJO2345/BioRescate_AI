import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { blockAuditMutation, listAuditLogs } from '../controllers/audit.controller.js';

const router = Router();

router.use(authenticateJWT);

router.get('/', authorizeRoles(ROLES.ADMIN), listAuditLogs);

router.put('/', blockAuditMutation);
router.put('/:id', blockAuditMutation);
router.patch('/', blockAuditMutation);
router.patch('/:id', blockAuditMutation);
router.delete('/', blockAuditMutation);
router.delete('/:id', blockAuditMutation);

export default router;
