import { useEffect, useState } from 'react';
import {
  Cpu,
  MapPin,
  Plus,
  Power,
  Edit3,
  AlertCircle,
  CheckCircle2,
  WifiOff,
  Wifi,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const EMPTY_FORM = {
  code: '',
  name: '',
  sensorType: 'multivariable',
  zoneCode: 'PARAMO_LOS_NEVADOS',
  latitude: '4.885000',
  longitude: '-75.345000',
  elevationM: '3950',
  samplingIntervalSec: '5',
};

export default function SensorsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('Administrador');

  const [sensors, setSensors] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadSensors() {
    setLoading(true);
    setError('');
    try {
      const [sensorsData, notifData] = await Promise.all([
        apiRequest('/sensors'),
        hasRole('Administrador', 'Coordinador')
          ? apiRequest('/readings/notifications')
          : Promise.resolve({ items: [] }),
      ]);
      setSensors(sensorsData.items || []);
      setNotifications(notifData.items || []);
    } catch (err) {
      setError(err.message || 'No se pudo cargar el inventario de sensores.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResolveNotif(id) {
    try {
      await apiRequest(`/readings/notifications/${id}/resolve`, { method: 'PATCH' });
      await loadSensors();
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadSensors();
  }, []);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError('');
    setSuccess('');
  }

  function startEdit(sensor) {
    setEditingId(sensor.id);
    setForm({
      code: sensor.code,
      name: sensor.name,
      sensorType: sensor.sensorType,
      zoneCode: sensor.zoneCode,
      latitude: String(sensor.latitude),
      longitude: String(sensor.longitude),
      elevationM: String(sensor.elevationM),
      samplingIntervalSec: String(sensor.samplingIntervalSec),
    });
    setShowForm(true);
    setError('');
    setSuccess('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    const payload = {
      code: form.code,
      name: form.name,
      sensorType: form.sensorType,
      zoneCode: form.zoneCode,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      elevationM: Number(form.elevationM),
      samplingIntervalSec: Number(form.samplingIntervalSec),
    };

    try {
      if (editingId) {
        const res = await apiRequest(`/sensors/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess(`Sensor ${res.item.code} actualizado correctamente.`);
      } else {
        const res = await apiRequest('/sensors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess(`Sensor ${res.item.code} registrado en el inventario.`);
      }
      setShowForm(false);
      await loadSensors();
    } catch (err) {
      setError(err.message || 'Error guardando sensor.');
    }
  }

  async function toggleStatus(sensor) {
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/sensors/${sensor.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !sensor.isActive }),
      });
      setSuccess(
        `Sensor ${res.item.code} ${res.item.isActive ? 'activado' : 'desactivado lógicamente (historial conservado)'}.`
      );
      await loadSensors();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            HU-01 · Inventario Georreferenciado de Hardware
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Cpu className="w-6 h-6 text-emerald-400" />
            Sensores Ambientales
          </h2>
          <p className="text-sm text-slate-400">
            Registro, edición y desactivación lógica de estaciones ambientales sin perder
            su historial de lecturas.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar sensor
          </button>
        )}
      </header>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {notifications.length > 0 && (
        <div className="bg-amber-950/40 border border-amber-600/50 rounded-2xl p-4 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Notificaciones Técnicas por Lecturas Anómalas Consecutivas (HU-05)
          </div>
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100 bg-slate-950/50 px-3 py-2 rounded-lg"
            >
              <span>{n.message}</span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleResolveNotif(n.id)}
                  className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 cursor-pointer"
                >
                  Marcar atendida
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900/90 border border-emerald-700/40 rounded-2xl p-6 grid sm:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs text-slate-300 mb-1">Código</label>
            <input
              type="text"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="SEN-NEV-05"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white font-mono"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Nombre / Ubicación</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Estación Quebrada Nereidas"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Tipo</label>
            <select
              value={form.sensorType}
              onChange={(e) => setForm({ ...form, sensorType: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="multivariable">multivariable</option>
              <option value="temperatura">temperatura</option>
              <option value="humedad">humedad</option>
              <option value="humo">humo</option>
              <option value="viento">viento</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Latitud (Colombia)</label>
            <input
              type="number"
              step="0.000001"
              required
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Longitud (Colombia)</label>
            <input
              type="number"
              step="0.000001"
              required
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Zona (umbral)</label>
            <input
              type="text"
              required
              value={form.zoneCode}
              onChange={(e) => setForm({ ...form, zoneCode: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Elevación (msnm)</label>
            <input
              type="number"
              required
              value={form.elevationM}
              onChange={(e) => setForm({ ...form, elevationM: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white cursor-pointer"
            >
              {editingId ? 'Guardar cambios' : 'Crear sensor'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {loading ? (
          <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 text-slate-400">
            Cargando sensores...
          </div>
        ) : (
          sensors.map((sensor) => (
            <div
              key={sensor.id}
              className={`rounded-2xl p-5 border space-y-3 ${
                sensor.isActive
                  ? 'bg-slate-900/90 border-slate-800'
                  : 'bg-slate-900/40 border-slate-800/70 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                      {sensor.code}
                    </span>
                    <span className="text-xs text-slate-400">{sensor.sensorType}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white mt-1">{sensor.name}</h3>
                </div>

                <span
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium ${
                    !sensor.isActive
                      ? 'bg-slate-800 text-slate-400'
                      : sensor.isDelayed
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {sensor.isActive ? (
                    <Wifi className="w-3.5 h-3.5" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5" />
                  )}
                  {sensor.isActive
                    ? sensor.isDelayed
                      ? `Retraso (${sensor.delaySeconds}s)`
                      : 'Activo'
                    : 'Desactivado'}
                </span>
              </div>

              <div className="text-xs text-slate-400 flex flex-wrap gap-4">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  {sensor.latitude}, {sensor.longitude} ({sensor.elevationM} m)
                </span>
                <span>Zona: {sensor.zoneCode}</span>
              </div>

              {sensor.lastValidReading && (
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 flex flex-wrap gap-3">
                  <span>Temp: {sensor.lastValidReading.temperatureC}°C</span>
                  <span>Hum: {sensor.lastValidReading.humidityPct}%</span>
                  <span>Humo: {sensor.lastValidReading.smokePpm} ppm</span>
                  <span>Viento: {sensor.lastValidReading.windSpeedKmh} km/h</span>
                </div>
              )}

              {isAdmin && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => startEdit(sensor)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white border border-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStatus(sensor)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                      sensor.isActive
                        ? 'bg-rose-950/50 hover:bg-rose-900/60 text-rose-200 border-rose-800/60'
                        : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-200 border-emerald-800/60'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {sensor.isActive ? 'Desactivar' : 'Reactivar'}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
