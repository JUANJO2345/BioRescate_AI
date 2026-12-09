import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getActiveThreshold,
  getAllThresholds,
  getThresholdById,
  postThreshold,
  putThreshold,
  removeThreshold,
} from '../controllers/thresholds.controller.js';

const router = Router();

router.use(authenticateJWT);

router.get('/', authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.ANALYST), getAllThresholds);
router.get(
  '/active',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.ANALYST),
  getActiveThreshold
);
router.get(
  '/:id',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.ANALYST),
  getThresholdById
);

router.post('/', authorizeRoles(ROLES.ADMIN), postThreshold);
router.put('/:id', authorizeRoles(ROLES.ADMIN), putThreshold);
router.delete('/:id', authorizeRoles(ROLES.ADMIN), removeThreshold);

export default router;
