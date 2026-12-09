import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getIncidentDetail,
  getIncidents,
  patchIncidentStatus,
  patchReleaseResource,
  postCloseIncident,
  postIncident,
  postIncidentLog,
  postIncidentResource,
} from '../controllers/incidents.controller.js';

const router = Router();

router.use(authenticateJWT);

const READ_ROLES = [
  ROLES.ADMIN,
  ROLES.COORDINATOR,
  ROLES.ANALYST,
  ROLES.BRIGADIST,
  ROLES.DRONE_OPERATOR,
];
const MANAGE_ROLES = [ROLES.COORDINATOR, ROLES.ADMIN];

router.get('/', authorizeRoles(...READ_ROLES), getIncidents);
router.get('/:id', authorizeRoles(...READ_ROLES), getIncidentDetail);

router.post('/', authorizeRoles(...MANAGE_ROLES), postIncident);
router.patch('/:id/status', authorizeRoles(...MANAGE_ROLES), patchIncidentStatus);
router.post('/:id/logs', authorizeRoles(...READ_ROLES), postIncidentLog);
router.post('/:id/resources', authorizeRoles(...MANAGE_ROLES), postIncidentResource);
router.patch(
  '/:id/resources/:resourceId/release',
  authorizeRoles(...MANAGE_ROLES),
  patchReleaseResource
);
router.post('/:id/close', authorizeRoles(...MANAGE_ROLES), postCloseIncident);

export default router;
