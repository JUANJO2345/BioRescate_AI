import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { listHotspots } from '../services/detection.service.js';

const router = Router();

router.use(authenticateJWT);

router.get(
  '/',
  authorizeRoles(
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.ANALYST,
    ROLES.BRIGADIST,
    ROLES.DRONE_OPERATOR
  ),
  async (req, res, next) => {
    try {
      const status = req.query.status === 'all' ? '' : req.query.status || 'activo';
      const items = await listHotspots({ status });
      return res.json({ items });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
