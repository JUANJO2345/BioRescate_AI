import { Router } from 'express';
import { ROLES, ALL_ROLE_NAMES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateJWT);

router.get('/admin-config', authorizeRoles(ROLES.ADMIN), (req, res) => {
  res.json({
    module: 'admin-config',
    message: 'Acceso autorizado a configuración administrativa y seguridad.',
    role: req.user.role,
  });
});

router.get(
  '/command-center',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR),
  (req, res) => {
    res.json({
      module: 'command-center',
      message: 'Acceso autorizado al centro de mando de alertas e incidentes.',
      role: req.user.role,
    });
  }
);

router.get(
  '/analytics',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.ANALYST),
  (req, res) => {
    res.json({
      module: 'analytics',
      message: 'Acceso autorizado al panel analítico ambiental.',
      role: req.user.role,
    });
  }
);

router.get(
  '/field-ops',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.BRIGADIST),
  (req, res) => {
    res.json({
      module: 'field-ops',
      message: 'Acceso autorizado a operaciones de brigada en campo.',
      role: req.user.role,
    });
  }
);

router.get(
  '/drone-ops',
  authorizeRoles(ROLES.ADMIN, ROLES.COORDINATOR, ROLES.DRONE_OPERATOR),
  (req, res) => {
    res.json({
      module: 'drone-ops',
      message: 'Acceso autorizado a telemetría y misiones de dron.',
      role: req.user.role,
    });
  }
);

router.get(
  '/citizen-report',
  authorizeRoles(...ALL_ROLE_NAMES),
  (req, res) => {
    res.json({
      module: 'citizen-report',
      message: 'Acceso autorizado a reporte manual georreferenciado.',
      role: req.user.role,
    });
  }
);

export default router;
