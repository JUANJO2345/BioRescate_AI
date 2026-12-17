import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getSensorDetail,
  getSensors,
  patchSensorStatus,
  postSensor,
  putSensor,
} from '../controllers/sensors.controller.js';

const router = Router();

router.use(authenticateJWT);

const READ_ROLES = [
  ROLES.ADMIN,
  ROLES.COORDINATOR,
  ROLES.ANALYST,
  ROLES.BRIGADIST,
  ROLES.DRONE_OPERATOR,
];

router.get('/', authorizeRoles(...READ_ROLES), getSensors);
router.get('/:id', authorizeRoles(...READ_ROLES), getSensorDetail);

router.post('/', authorizeRoles(ROLES.ADMIN), postSensor);
router.put('/:id', authorizeRoles(ROLES.ADMIN), putSensor);
router.patch('/:id/status', authorizeRoles(ROLES.ADMIN), patchSensorStatus);

export default router;
