import { Router } from 'express';
import { ALL_ROLE_NAMES, ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getAlertDetail,
  getAlerts,
  patchReviewAlert,
  postManualAlert,
} from '../controllers/alerts.controller.js';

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
router.post('/manual', authorizeRoles(...ALL_ROLE_NAMES), postManualAlert);
router.patch(
  '/:id/review',
  authorizeRoles(ROLES.COORDINATOR, ROLES.ADMIN),
  patchReviewAlert
);

export default router;
