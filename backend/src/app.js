import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { query } from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import modulesRoutes from './routes/modules.routes.js';
import auditRoutes from './routes/audit.routes.js';
import thresholdsRoutes from './routes/thresholds.routes.js';
import incidentsRoutes from './routes/incidents.routes.js';
import sensorsRoutes from './routes/sensors.routes.js';
import readingsRoutes from './routes/readings.routes.js';
import hotspotsRoutes from './routes/hotspots.routes.js';
import alertsRoutes from './routes/alerts.routes.js';
import geojsonRoutes from './routes/geojson.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      return res.json({
        status: 'ok',
        service: 'biorescate-backend',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(503).json({
        status: 'degraded',
        error: 'Base de datos no disponible',
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/modules', modulesRoutes);
  app.use('/api/audit-logs', auditRoutes);
  app.use('/api/thresholds', thresholdsRoutes);
  app.use('/api/incidents', incidentsRoutes);
  app.use('/api/sensors', sensorsRoutes);
  app.use('/api/readings', readingsRoutes);
  app.use('/api/hotspots', hotspotsRoutes);
  app.use('/api/alerts', alertsRoutes);
  app.use('/api/geojson', geojsonRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Recurso no encontrado.' });
  });

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Error interno del servidor.',
    });
  });

  return app;
}
