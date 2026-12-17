import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { getAlertDetail, getAlerts } from '../controllers/alerts.controller.js';

const router = Router();

router.use(authenticateJWT);

const READ_ROLES = [
  ROLES.ADMIN,
  ROLES.COORDINATOR,
  ROLES.ANALYST,
  ROLES.BRIGADIST,
  ROLES.DRONE_OPERATOR,
];

router.get('/', authorizeRoles(...READ_ROLES), getAlerts);
router.get('/:id', authorizeRoles(...READ_ROLES), getAlertDetail);

export default router;
