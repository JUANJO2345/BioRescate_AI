import { Router } from 'express';
import { ALL_ROLE_NAMES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import {
  getAlertsGeoJson,
  getConsolidatedGeoJsonLayers,
  getHotspotsGeoJson,
  getIncidentsGeoJson,
  getSensorsGeoJson,
} from '../services/geojson.service.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles(...ALL_ROLE_NAMES));

router.get('/sensors', async (_req, res, next) => {
  try {
    return res.json(await getSensorsGeoJson());
  } catch (err) {
    return next(err);
  }
});

router.get('/hotspots', async (_req, res, next) => {
  try {
    return res.json(await getHotspotsGeoJson());
  } catch (err) {
    return next(err);
  }
});

router.get('/alerts', async (_req, res, next) => {
  try {
    return res.json(await getAlertsGeoJson());
  } catch (err) {
    return next(err);
  }
});

router.get('/incidents', async (_req, res, next) => {
  try {
    return res.json(await getIncidentsGeoJson());
  } catch (err) {
    return next(err);
  }
});

router.get('/layers', async (_req, res, next) => {
  try {
    return res.json(await getConsolidatedGeoJsonLayers());
  } catch (err) {
    return next(err);
  }
});

export default router;
