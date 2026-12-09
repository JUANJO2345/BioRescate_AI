import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sliders,
  Plus,
  Save,
  CheckCircle2,
  AlertCircle,
  Thermometer,
  Droplets,
  Wind,
  Clock,
  ClipboardList,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';

const EMPTY_FORM = {
  zoneCode: '',
  zoneName: '',
  season: 'Seca',
  tempWarningC: 20,
  tempCriticalC: 26,
  humidityMinWarningPct: 38,
  humidityMinCriticalPct: 24,
  smokeWarningPpm: 45,
  smokeCriticalPpm: 110,
  predictionIntervalMin: 15,
  alertCooldownSec: 60,
  soundAlertEnabled: true,
  visualAlertEnabled: true,
  isActive: true,
};

export default function ThresholdsPage() {
  const [profiles, setProfiles] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadProfiles(preferredId = null) {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/thresholds');
      const items = data.items || [];
      setProfiles(items);
      const target =
        items.find((p) => p.id === (preferredId ?? selectedId)) || items[0] || null;
      if (target) {
        setSelectedId(target.id);
        setForm({ ...target });
      } else {
        setSelectedId('new');
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los perfiles de umbrales.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfiles();
  }, []);

  function selectProfile(profile) {
    setSelectedId(profile.id);
    setForm({ ...profile });
    setError('');
    setSuccess('');
  }

  function startNewProfile() {
    setSelectedId('new');
    setForm({ ...EMPTY_FORM });
    setError('');
    setSuccess('');
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    const payload = {
      zoneCode: form.zoneCode,
      zoneName: form.zoneName,
      season: form.season,
      tempWarningC: Number(form.tempWarningC),
      tempCriticalC: Number(form.tempCriticalC),
      humidityMinWarningPct: Number(form.humidityMinWarningPct),
      humidityMinCriticalPct: Number(form.humidityMinCriticalPct),
      smokeWarningPpm: Number(form.smokeWarningPpm),
      smokeCriticalPpm: Number(form.smokeCriticalPpm),
      predictionIntervalMin: Number(form.predictionIntervalMin),
      alertCooldownSec: Number(form.alertCooldownSec),
      soundAlertEnabled: Boolean(form.soundAlertEnabled),
      visualAlertEnabled: Boolean(form.visualAlertEnabled),
      isActive: Boolean(form.isActive),
    };

    try {
      if (selectedId === 'new') {
        const res = await apiRequest('/thresholds', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess(
          `Perfil "${res.item.zoneCode}" creado correctamente y registrado en el log de auditoría.`
        );
        await loadProfiles(res.item.id);
      } else {
        const res = await apiRequest(`/thresholds/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess(
          `Umbrales de "${res.item.zoneCode}" actualizados y trazados en el log de auditoría.`
        );
        await loadProfiles(res.item.id);
      }
    } catch (err) {
      setError(err.message || 'Error al guardar la configuración de umbrales.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            HU-30 · Parametrización Ambiental (Solo Administrador)
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sliders className="w-6 h-6 text-emerald-400" />
            Umbrales, Intervalos y Alertas
          </h2>
          <p className="text-sm text-slate-400">
            Ajusta temperatura, humedad, humo e intervalo de predicción (5–60 min) por
            estación o páramo. Cada cambio queda auditado automáticamente.
          </p>
        </div>

        <button
          type="button"
          onClick={startNewProfile}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nuevo perfil de estación
        </button>
      </header>

      <div className="grid lg:grid-cols-3 gap-6">
        <aside className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Perfiles configurados ({profiles.length})
          </h3>
          {loading ? (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-400">
              Cargando perfiles...
            </div>
          ) : (
            profiles.map((prof) => {
              const active = selectedId === prof.id;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => selectProfile(prof)}
                  className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500/50'
                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white truncate">
                      {prof.zoneName}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        prof.isActive
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {prof.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-emerald-400 mt-1">
                    {prof.zoneCode}
                  </div>
                  <div className="text-xs text-slate-400 mt-2 flex flex-wrap gap-3">
                    <span>Temp: {prof.tempWarningC}/{prof.tempCriticalC}°C</span>
                    <span>Hum: {prof.humidityMinWarningPct}/{prof.humidityMinCriticalPct}%</span>
                    <span>Pred: {prof.predictionIntervalMin} min</span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">
              {selectedId === 'new'
                ? 'Crear nuevo perfil de estación'
                : `Editar perfil: ${form.zoneCode}`}
            </h3>
            <Link
              to="/auditoria"
              className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Ver historial en Auditoría
            </Link>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-sm">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Código de zona
              </label>
              <input
                type="text"
                required
                value={form.zoneCode}
                onChange={(e) => updateField('zoneCode', e.target.value.toUpperCase())}
                placeholder="PARAMO_SUR"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nombre de estación / páramo
              </label>
              <input
                type="text"
                required
                value={form.zoneName}
                onChange={(e) => updateField('zoneName', e.target.value)}
                placeholder="Páramo de Los Nevados"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Thermometer className="w-4 h-4" />
                Temperatura (°C)
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Preventivo (°C)
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.tempWarningC}
                  onChange={(e) => updateField('tempWarningC', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Crítico (°C &gt; preventivo)
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={form.tempCriticalC}
                  onChange={(e) => updateField('tempCriticalC', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Droplets className="w-4 h-4" />
                Humedad mínima (%)
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Preventivo (% máx. alerta)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={form.humidityMinWarningPct}
                  onChange={(e) => updateField('humidityMinWarningPct', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Crítico (% sequedad &lt; prev.)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={form.humidityMinCriticalPct}
                  onChange={(e) => updateField('humidityMinCriticalPct', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Wind className="w-4 h-4" />
                Humo (ppm)
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Preventivo (ppm)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={form.smokeWarningPpm}
                  onChange={(e) => updateField('smokeWarningPpm', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Crítico (ppm &gt; preventivo)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={form.smokeCriticalPpm}
                  onChange={(e) => updateField('smokeCriticalPpm', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                Intervalo predicción (5–60 min)
              </label>
              <input
                type="number"
                min="5"
                max="60"
                required
                value={form.predictionIntervalMin}
                onChange={(e) => updateField('predictionIntervalMin', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Ventana agrupación alertas (s)
              </label>
              <input
                type="number"
                min="10"
                max="600"
                required
                value={form.alertCooldownSec}
                onChange={(e) => updateField('alertCooldownSec', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Temporada climática
              </label>
              <select
                value={form.season}
                onChange={(e) => updateField('season', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              >
                <option value="Seca">Seca</option>
                <option value="Transición">Transición</option>
                <option value="Lluvias">Lluvias</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-sm text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.visualAlertEnabled)}
                onChange={(e) => updateField('visualAlertEnabled', e.target.checked)}
                className="accent-emerald-500"
              />
              Alerta visual en centro de mando
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.soundAlertEnabled)}
                onChange={(e) => updateField('soundAlertEnabled', e.target.checked)}
                className="accent-emerald-500"
              />
              Alerta sonora automática
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isActive)}
                onChange={(e) => updateField('isActive', e.target.checked)}
                className="accent-emerald-500"
              />
              Perfil activo
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
