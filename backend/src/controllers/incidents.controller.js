import {
  addIncidentLog,
  assignIncidentResource,
  closeIncident,
  createIncident,
  getIncidentById,
  listIncidents,
  releaseIncidentResource,
  updateIncidentStatus,
} from '../services/incidents.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getIncidents(req, res, next) {
  try {
    const { status = '', severity = '' } = req.query;
    const items = await listIncidents({
      status: String(status).trim(),
      severity: String(severity).trim(),
    });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getIncidentDetail(req, res, next) {
  try {
    const result = await getIncidentById(req.params.id);
    if (!result) {
      return res.status(404).json({ error: 'Incidente no encontrado.' });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function postIncident(req, res, next) {
  try {
    const result = await createIncident({
      ...req.body,
      user: req.user,
    });

    await recordAuditLog({
      req,
      user: req.user,
      action: 'INCIDENT_CREATED',
      entityType: 'incident',
      entityId: result.incident.id,
      details: {
        code: result.incident.code,
        severity: result.incident.severity,
        zoneName: result.incident.zoneName,
      },
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function patchIncidentStatus(req, res, next) {
  try {
    const result = await updateIncidentStatus({
      id: req.params.id,
      status: req.body?.status,
      escalationLevel: req.body?.escalationLevel,
      note: req.body?.note,
      user: req.user,
    });

    await recordAuditLog({
      req,
      user: req.user,
      action: 'INCIDENT_UPDATED',
      entityType: 'incident',
      entityId: result.incident.id,
      details: {
        code: result.incident.code,
        status: result.incident.status,
        escalationLevel: result.incident.escalationLevel,
      },
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function postIncidentLog(req, res, next) {
  try {
    const log = await addIncidentLog({
      id: req.params.id,
      eventType: req.body?.eventType,
      description: req.body?.description,
      metadata: req.body?.metadata,
      user: req.user,
    });
    return res.status(201).json({ log });
  } catch (err) {
    return next(err);
  }
}

export async function postIncidentResource(req, res, next) {
  try {
    const result = await assignIncidentResource({
      id: req.params.id,
      type: req.body?.type,
      name: req.body?.name,
      user: req.user,
    });

    await recordAuditLog({
      req,
      user: req.user,
      action: 'INCIDENT_RESOURCE_ASSIGNED',
      entityType: 'incident',
      entityId: result.incident.id,
      details: {
        code: result.incident.code,
        resource: result.resource,
      },
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function patchReleaseResource(req, res, next) {
  try {
    const result = await releaseIncidentResource({
      id: req.params.id,
      resourceId: req.params.resourceId,
      user: req.user,
    });

    await recordAuditLog({
      req,
      user: req.user,
      action: 'INCIDENT_RESOURCE_RELEASED',
      entityType: 'incident',
      entityId: result.incident.id,
      details: {
        code: result.incident.code,
        resource: result.resource,
      },
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function postCloseIncident(req, res, next) {
  try {
    const result = await closeIncident({
      id: req.params.id,
      closureSummary: req.body?.closureSummary,
      releaseAllResources: req.body?.releaseAllResources === true,
      user: req.user,
    });

    await recordAuditLog({
      req,
      user: req.user,
      action: 'INCIDENT_CLOSED',
      entityType: 'incident',
      entityId: result.incident.id,
      details: {
        code: result.incident.code,
        closureSummary: result.incident.closureSummary,
      },
    });

    return res.json(result);
  } catch (err) {
    if (err.status === 409 && err.pendingResources) {
      return res.status(409).json({
        error: err.message,
        pendingResources: err.pendingResources,
        canForceRelease: err.canForceRelease,
      });
    }
    return next(err);
  }
}
