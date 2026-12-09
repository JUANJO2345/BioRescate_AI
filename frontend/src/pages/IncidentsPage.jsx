import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  MapPin,
  Plus,
  Send,
  ShieldAlert,
  Unlock,
  Users,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const EVENT_COLORS = {
  APERTURA: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  ESTADO: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  ALERTA: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  PREDICCION: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  RUTA: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  RECURSO: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  MENSAJE: 'bg-slate-700/60 text-slate-200 border-slate-600',
  CIERRE: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

const SEVERITY_COLORS = {
  Baja: 'text-emerald-300 bg-emerald-500/15',
  Media: 'text-amber-300 bg-amber-500/15',
  Alta: 'text-orange-300 bg-orange-500/15',
  Crítica: 'text-rose-300 bg-rose-500/15',
};

export default function IncidentsPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole('Administrador', 'Coordinador');

  const [incidents, setIncidents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal/form abrir incidente
  const [showNewForm, setShowNewForm] = useState(false);
  const [newInc, setNewInc] = useState({
    title: '',
    zoneName: 'Páramo de Los Nevados',
    latitude: '4.892500',
    longitude: '-75.321400',
    severity: 'Alta',
    originAlertRef: '',
    initialResourceName: '',
    initialResourceType: 'Brigada',
  });

  // Formulario bitácora
  const [logEventType, setLogEventType] = useState('MENSAJE');
  const [logDescription, setLogDescription] = useState('');

  // Formulario recurso
  const [resType, setResType] = useState('Brigada');
  const [resName, setResName] = useState('');

  // Estado y cierre
  const [nextStatus, setNextStatus] = useState('En atención');
  const [nextEscalation, setNextEscalation] = useState(2);
  const [closureSummary, setClosureSummary] = useState('');
  const [pendingWarning, setPendingWarning] = useState(null);

  async function loadIncidents(preferredId = null) {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const data = await apiRequest(`/incidents${qs}`);
      const items = data.items || [];
      setIncidents(items);
      const targetId = preferredId ?? selectedId ?? items[0]?.id ?? null;
      if (targetId && items.some((i) => i.id === targetId)) {
        await loadDetail(targetId);
      } else if (items[0]) {
        await loadDetail(items[0].id);
      } else {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los incidentes.');
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id) {
    setSelectedId(id);
    setPendingWarning(null);
    try {
      const data = await apiRequest(`/incidents/${id}`);
      setDetail(data);
      if (data.incident.status !== 'Cerrado') {
        setNextStatus(data.incident.status);
        setNextEscalation(data.incident.escalationLevel);
      }
    } catch (err) {
      setError(err.message || 'No se pudo cargar el expediente.');
    }
  }

  useEffect(() => {
    loadIncidents();
  }, [statusFilter]);

  async function handleCreateIncident(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const resources = newInc.initialResourceName.trim()
        ? [{ type: newInc.initialResourceType, name: newInc.initialResourceName.trim() }]
        : [];
      const res = await apiRequest('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: newInc.title,
          zoneName: newInc.zoneName,
          latitude: Number(newInc.latitude),
          longitude: Number(newInc.longitude),
          severity: newInc.severity,
          originAlertRef: newInc.originAlertRef || null,
          resources,
        }),
      });
      setShowNewForm(false);
      setNewInc({
        title: '',
        zoneName: 'Páramo de Los Nevados',
        latitude: '4.892500',
        longitude: '-75.321400',
        severity: 'Alta',
        originAlertRef: '',
        initialResourceName: '',
        initialResourceType: 'Brigada',
      });
      setFeedback(`Expediente ${res.incident.code} abierto con bitácora iniciada.`);
      await loadIncidents(res.incident.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!detail) return;
    setError('');
    setFeedback('');
    try {
      await apiRequest(`/incidents/${detail.incident.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          escalationLevel: Number(nextEscalation),
        }),
      });
      setFeedback('Estado y escalamiento actualizados en la bitácora.');
      await loadIncidents(detail.incident.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddLog(e) {
    e.preventDefault();
    if (!detail || !logDescription.trim()) return;
    setError('');
    setFeedback('');
    try {
      await apiRequest(`/incidents/${detail.incident.id}/logs`, {
        method: 'POST',
        body: JSON.stringify({
          eventType: logEventType,
          description: logDescription.trim(),
        }),
      });
      setLogDescription('');
      setFeedback('Evento agregado cronológicamente a la bitácora.');
      await loadDetail(detail.incident.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssignResource(e) {
    e.preventDefault();
    if (!detail || !resName.trim()) return;
    setError('');
    setFeedback('');
    try {
      await apiRequest(`/incidents/${detail.incident.id}/resources`, {
        method: 'POST',
        body: JSON.stringify({ type: resType, name: resName.trim() }),
      });
      setResName('');
      setFeedback('Recurso asignado al incidente.');
      await loadIncidents(detail.incident.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReleaseResource(resourceId) {
    if (!detail) return;
    setError('');
    setFeedback('');
    try {
      await apiRequest(
        `/incidents/${detail.incident.id}/resources/${resourceId}/release`,
        { method: 'PATCH' }
      );
      setPendingWarning(null);
      setFeedback('Recurso liberado y registrado en la bitácora.');
      await loadIncidents(detail.incident.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCloseIncident(releaseAllResources = false) {
    if (!detail) return;
    setError('');
    setFeedback('');
    try {
      const res = await apiRequest(`/incidents/${detail.incident.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          closureSummary,
          releaseAllResources,
        }),
      });
      setClosureSummary('');
      setPendingWarning(null);
      setFeedback(`Incidente ${res.incident.code} cerrado correctamente.`);
      await loadIncidents(res.incident.id);
    } catch (err) {
      if (err.status === 409 && err.data?.pendingResources) {
        setPendingWarning(err.data);
      } else {
        setError(err.message);
      }
    }
  }

  const incident = detail?.incident;
  const logs = detail?.logs || [];
  const isClosed = incident?.status === 'Cerrado';

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            HU-26 · Expedientes y Trazabilidad Cronológica
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileWarning className="w-6 h-6 text-amber-400" />
            Gestión de Incidentes y Bitácora
          </h2>
          <p className="text-sm text-slate-400">
            Apertura, escalamiento, bitácora cronológica y cierre con verificación de
            liberación de recursos asignados.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
          >
            <option value="">Todos los estados</option>
            <option value="Abierto">Abierto</option>
            <option value="En atención">En atención</option>
            <option value="Escalado">Escalado</option>
            <option value="Controlado">Controlado</option>
            <option value="Cerrado">Cerrado</option>
          </select>

          {canManage && (
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Abrir Incidente
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {showNewForm && canManage && (
        <form
          onSubmit={handleCreateIncident}
          className="bg-slate-900/90 border border-emerald-700/40 rounded-2xl p-5 grid sm:grid-cols-3 gap-4"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Título del incidente</label>
            <input
              type="text"
              required
              minLength={5}
              value={newInc.title}
              onChange={(e) => setNewInc({ ...newInc, title: e.target.value })}
              placeholder="Ej: Foco activo en sector El Cisne"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Severidad</label>
            <select
              value={newInc.severity}
              onChange={(e) => setNewInc({ ...newInc, severity: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="Baja">Baja</option>
              <option value="Media">Media</option>
              <option value="Alta">Alta</option>
              <option value="Crítica">Crítica</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Zona / Sector</label>
            <input
              type="text"
              required
              value={newInc.zoneName}
              onChange={(e) => setNewInc({ ...newInc, zoneName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Latitud</label>
            <input
              type="number"
              step="0.000001"
              required
              value={newInc.latitude}
              onChange={(e) => setNewInc({ ...newInc, latitude: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Longitud</label>
            <input
              type="number"
              step="0.000001"
              required
              value={newInc.longitude}
              onChange={(e) => setNewInc({ ...newInc, longitude: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Tipo recurso inicial (opcional)</label>
            <select
              value={newInc.initialResourceType}
              onChange={(e) => setNewInc({ ...newInc, initialResourceType: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="Brigada">Brigada</option>
              <option value="Dron">Dron</option>
              <option value="Vehículo">Vehículo</option>
              <option value="Equipo">Equipo</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs text-slate-300 mb-1">Nombre recurso inicial (opcional)</label>
              <input
                type="text"
                value={newInc.initialResourceName}
                onChange={(e) => setNewInc({ ...newInc, initialResourceName: e.target.value })}
                placeholder="Ej: Brigada Páramo Bravo"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white cursor-pointer"
            >
              Crear expediente
            </button>
          </div>
        </form>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <aside className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Expedientes ({incidents.length})
          </h3>
          {loading ? (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-400">
              Cargando expedientes...
            </div>
          ) : incidents.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-400">
              No hay incidentes registrados.
            </div>
          ) : (
            incidents.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => loadDetail(item.id)}
                className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                  selectedId === item.id
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-emerald-400">{item.code}</span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                      SEVERITY_COLORS[item.severity] || 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.severity}
                  </span>
                </div>
                <div className="font-semibold text-sm text-white mt-1 line-clamp-2">
                  {item.title}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 mt-2">
                  <span>{item.status} · Nv.{item.escalationLevel}</span>
                  <span>{item.activeResourcesCount} rec. activos</span>
                </div>
              </button>
            ))
          )}
        </aside>

        <section className="lg:col-span-2 space-y-6">
          {!incident ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
              Selecciona un expediente para inspeccionar su bitácora y recursos.
            </div>
          ) : (
            <>
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                      <span>{incident.code}</span>
                      <span>·</span>
                      <span>Nivel escalamiento {incident.escalationLevel}</span>
                    </div>
                    <h3 className="text-xl font-bold text-white mt-1">{incident.title}</h3>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                      {incident.zoneName} ({incident.latitude}, {incident.longitude})
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      isClosed
                        ? 'bg-slate-800 text-slate-300 border border-slate-700'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {incident.status}
                  </span>
                </div>

                {canManage && !isClosed && (
                  <form
                    onSubmit={handleStatusUpdate}
                    className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800"
                  >
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                      <option value="Abierto">Abierto</option>
                      <option value="En atención">En atención</option>
                      <option value="Escalado">Escalado</option>
                      <option value="Controlado">Controlado</option>
                    </select>
                    <select
                      value={nextEscalation}
                      onChange={(e) => setNextEscalation(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                      <option value={1}>Escalamiento 1 (Local)</option>
                      <option value={2}>Escalamiento 2 (Sector)</option>
                      <option value={3}>Escalamiento 3 (Regional)</option>
                      <option value={4}>Escalamiento 4 (Crítico)</option>
                    </select>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white cursor-pointer"
                    >
                      Actualizar estado
                    </button>
                  </form>
                )}

                {isClosed && incident.closureSummary && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-slate-300">
                    <span className="font-semibold text-white">Acta de cierre: </span>
                    {incident.closureSummary}
                  </div>
                )}
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  Recursos Asignados ({incident.assignedResources.length})
                </h4>

                <div className="space-y-2">
                  {incident.assignedResources.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin recursos asignados.</p>
                  ) : (
                    incident.assignedResources.map((res) => (
                      <div
                        key={res.id}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-sm"
                      >
                        <div>
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-emerald-300 mr-2">
                            {res.type}
                          </span>
                          <span className="text-white font-medium">{res.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs ${
                              res.status === 'Asignado'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }`}
                          >
                            {res.status}
                          </span>
                          {canManage && !isClosed && res.status === 'Asignado' && (
                            <button
                              type="button"
                              onClick={() => handleReleaseResource(res.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-900/60 text-xs text-emerald-300 border border-slate-700 cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" />
                              Liberar
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {canManage && !isClosed && (
                  <>
                    <form onSubmit={handleAssignResource} className="flex flex-wrap gap-2 pt-2">
                      <select
                        value={resType}
                        onChange={(e) => setResType(e.target.value)}
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                      >
                        <option value="Brigada">Brigada</option>
                        <option value="Dron">Dron</option>
                        <option value="Vehículo">Vehículo</option>
                        <option value="Equipo">Equipo</option>
                      </select>
                      <input
                        type="text"
                        value={resName}
                        onChange={(e) => setResName(e.target.value)}
                        placeholder="Nombre recurso a asignar..."
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-white border border-slate-700 cursor-pointer"
                      >
                        Asignar recurso
                      </button>
                    </form>

                    <div className="pt-4 border-t border-slate-800 space-y-3">
                      <h5 className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                        Cierre del Incidente
                      </h5>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={closureSummary}
                          onChange={(e) => setClosureSummary(e.target.value)}
                          placeholder="Resumen / acta de cierre de la emergencia..."
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleCloseIncident(false)}
                          className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-sm font-semibold text-white cursor-pointer"
                        >
                          Cerrar incidente
                        </button>
                      </div>

                      {pendingWarning && (
                        <div className="p-4 rounded-xl bg-amber-950/50 border border-amber-600/60 text-amber-200 text-sm space-y-2">
                          <div className="flex items-center gap-2 font-semibold">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>{pendingWarning.error}</span>
                          </div>
                          <ul className="list-disc pl-5 text-xs space-y-0.5">
                            {pendingWarning.pendingResources.map((r) => (
                              <li key={r.id}>
                                [{r.type}] {r.name}
                              </li>
                            ))}
                          </ul>
                          <button
                            type="button"
                            onClick={() => handleCloseIncident(true)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-slate-950 cursor-pointer"
                          >
                            Liberar todos los recursos pendientes y cerrar incidente
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  Bitácora Cronológica ({logs.length} eventos)
                </h4>

                <ol className="relative border-l border-slate-700 ml-2 space-y-4 pl-5">
                  {logs.map((entry) => (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-4 ring-slate-900" />
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded border font-semibold ${
                            EVENT_COLORS[entry.eventType] || EVENT_COLORS.MENSAJE
                          }`}
                        >
                          {entry.eventType}
                        </span>
                        <span className="text-slate-400">
                          {new Date(entry.createdAt).toLocaleString('es-CO')}
                        </span>
                        <span className="text-slate-300 font-medium">
                          · {entry.authorName} ({entry.authorRole})
                        </span>
                      </div>
                      <p className="text-sm text-slate-200 mt-1">{entry.description}</p>
                    </li>
                  ))}
                </ol>

                {!isClosed && (
                  <form onSubmit={handleAddLog} className="flex flex-wrap gap-2 pt-3 border-t border-slate-800">
                    <select
                      value={logEventType}
                      onChange={(e) => setLogEventType(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                      <option value="MENSAJE">MENSAJE</option>
                      <option value="ALERTA">ALERTA</option>
                      <option value="PREDICCION">PREDICCION</option>
                      <option value="RUTA">RUTA</option>
                      <option value="RECURSO">RECURSO</option>
                    </select>
                    <input
                      type="text"
                      value={logDescription}
                      onChange={(e) => setLogDescription(e.target.value)}
                      placeholder="Registrar novedad cronológica en bitácora..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Registrar
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
