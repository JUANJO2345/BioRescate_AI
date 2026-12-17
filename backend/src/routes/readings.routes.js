import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { env } from '../config/env.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getSensorReadings,
  getSensorsConnectivity,
  postIngestReading,
} from '../controllers/readings.controller.js';

const router = Router();

function authenticateIngest(req, res, next) {
  const simKey = req.headers['x-simulator-key'];
  if (simKey && simKey === env.simulatorKey) {
    req.user = {
      id: null,
      email: 'simulator@biorescate.co',
      fullName: 'Simulador IoT',
      role: 'Operador de dron',
    };
    return next();
  }
  return authenticateJWT(req, res, () =>
    authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.DRONE_OPERATOR)(req, res, next)
  );
}

const READ_ROLES = [
  ROLES.ADMIN,
  ROLES.COORDINATOR,
  ROLES.ANALYST,
  ROLES.BRIGADIST,
  ROLES.DRONE_OPERATOR,
];

router.post('/ingest', authenticateIngest, postIngestReading);
router.get('/status', authenticateJWT, authorizeRoles(...READ_ROLES), getSensorsConnectivity);
router.get(
  '/sensor/:sensorId',
  authenticateJWT,
  authorizeRoles(...READ_ROLES),
  getSensorReadings
);

export default router;
