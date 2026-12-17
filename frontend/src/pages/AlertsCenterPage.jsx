import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  Eye,
  MapPin,
  Radio,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';

const STATUS_BADGES = {
  pendiente: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  confirmado: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  descartado: 'bg-slate-800 text-slate-400 border-slate-700',
};

export default function AlertsCenterPage() {
  const [alerts, setAlerts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  async function loadAlerts() {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const data = await apiRequest(`/alerts${qs}`);
      setAlerts(data.items || []);
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las alertas.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAlerts();
  }, [statusFilter]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ALERT_TRIGGERED' || msg.type === 'ALERT_REVIEWED') {
          loadAlerts();
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [statusFilter]);

  function openReviewModal(alert) {
    setSelectedAlert(alert);
    setReason(alert.reviewReason || '');
    setModalError('');
  }

  async function submitDecision(decision) {
    if (!selectedAlert) return;
    setModalError('');
    if (!reason.trim() || reason.trim().length < 5) {
      setModalError(
        'Debe ingresar obligatoriamente el motivo (mínimo 5 caracteres) antes de guardar.'
      );
      return;
    }

    try {
      const res = await apiRequest(`/alerts/${selectedAlert.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reason: reason.trim() }),
      });
      setSelectedAlert(null);
      setReason('');
      setFeedback(
        `Alerta ${res.item.code} marcada como "${res.item.status}" y registrada en el log de auditoría.`
      );
      await loadAlerts();
    } catch (err) {
      setModalError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            HU-07 · HU-09 · Centro de Mando en Tiempo Real
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Radio className="w-6 h-6 text-rose-400" />
            Centro de Alertas Tempranas
          </h2>
          <p className="text-sm text-slate-400">
            Revisión de alertas automáticas y reportes manuales con confirmación o
            descarte auditado.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
        >
          <option value="">Todas las alertas</option>
          <option value="pendiente">Pendientes</option>
          <option value="confirmado">Confirmadas</option>
          <option value="descartado">Descartadas</option>
        </select>
      </header>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm">
          {error}
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <Link
            to="/incidentes"
            className="text-xs font-semibold underline text-emerald-300"
          >
            Gestionar expediente en Incidentes →
          </Link>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {loading ? (
          <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 text-slate-400">
            Cargando alertas...
          </div>
        ) : alerts.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 text-slate-400">
            No hay alertas con el filtro actual.
          </div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-emerald-400">{alert.code}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {alert.source}
                    </span>
                    {alert.groupedCount > 1 && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        x{alert.groupedCount}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                      STATUS_BADGES[alert.status] || STATUS_BADGES.pendiente
                    }`}
                  >
                    {alert.status}
                  </span>
                </div>

                <h3 className="font-bold text-white">{alert.title}</h3>
                <p className="text-xs text-slate-300">{alert.description}</p>

                <div className="text-xs text-slate-400 flex flex-wrap gap-3 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                    {alert.latitude}, {alert.longitude}
                  </span>
                  <span>Severidad: {alert.severity}</span>
                  <span>Reporta: {alert.reporterName}</span>
                </div>

                {alert.reviewReason && (
                  <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-300">
                    <span className="font-semibold text-white">Motivo registrado: </span>
                    {alert.reviewReason}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => openReviewModal(alert)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-emerald-950/70 text-sm font-medium text-emerald-300 border border-slate-700 hover:border-emerald-500/40 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                {alert.status === 'pendiente'
                  ? 'Revisar / Validar alerta'
                  : 'Ver detalle / Actualizar'}
              </button>
            </div>
          ))
        )}
      </div>

      {selectedAlert && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                  <BellRing className="w-4 h-4 text-rose-400" />
                  <span>{selectedAlert.code}</span>
                  <span>·</span>
                  <span>{selectedAlert.source}</span>
                </div>
                <h3 className="text-xl font-bold text-white mt-1">
                  {selectedAlert.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm text-slate-300 space-y-2 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <p>{selectedAlert.description}</p>
              <p className="text-xs text-slate-400">
                Coordenadas: {selectedAlert.latitude}, {selectedAlert.longitude} ·
                Severidad: {selectedAlert.severity} · Lecturas agrupadas:{' '}
                {selectedAlert.groupedCount}
              </p>
              {selectedAlert.photoDataUrl && (
                <img
                  src={selectedAlert.photoDataUrl}
                  alt="Evidencia de alerta"
                  className="max-h-52 rounded-xl border border-slate-700 object-cover mt-2"
                />
              )}
            </div>

            {modalError && (
              <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-700/60 text-rose-200 text-xs">
                {modalError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Motivo obligatorio de confirmación o descarte (auditado en HU-29)
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej: Confirmado foco activo mediante sobrevuelo UAV / Descartado por falsa lectura de quema agrícola controlada..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => submitDecision('descartado')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-rose-950/70 text-sm font-semibold text-rose-200 border border-slate-700 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Descartar alerta
              </button>
              <button
                type="button"
                onClick={() => submitDecision('confirmado')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirmar alerta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
