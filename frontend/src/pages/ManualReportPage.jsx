import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudOff,
  Compass,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import {
  enqueueOfflineReport,
  getOfflineReportQueue,
  removeOfflineReport,
} from '../utils/offlineReports.js';

export default function ManualReportPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('4.856200');
  const [longitude, setLongitude] = useState('-75.362100');
  const [severity, setSeverity] = useState('Alta');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queue, setQueue] = useState(() => getOfflineReportQueue());
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const effectiveOnline = isOnline && !simulateOffline;

  async function syncQueue() {
    const pending = getOfflineReportQueue();
    if (pending.length === 0 || !effectiveOnline) return;
    setSyncing(true);
    let syncedCount = 0;

    for (const item of pending) {
      try {
        await apiRequest('/alerts/manual', {
          method: 'POST',
          body: JSON.stringify(item),
        });
        removeOfflineReport(item.clientOfflineId);
        syncedCount += 1;
      } catch (err) {
        if (!err.status) break;
      }
    }

    setQueue(getOfflineReportQueue());
    setSyncing(false);
    if (syncedCount > 0) {
      setFeedback(
        `${syncedCount} reporte(s) almacenado(s) en caché offline sincronizados automáticamente con el centro de mando.`
      );
    }
  }

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
    }
    function handleOffline() {
      setIsOnline(false);
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (effectiveOnline && queue.length > 0) {
      syncQueue();
    }
  }, [effectiveOnline]);

  function captureGps() {
    setError('');
    if (!navigator.geolocation) {
      setError('Tu navegador no soporta geolocalización automática.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setFeedback('Coordenadas GPS capturadas correctamente.');
      },
      () => {
        setError('No se pudo obtener GPS automático; puedes editar las coordenadas manualmente.');
      }
    );
  }

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoDataUrl('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSubmitting(true);

    const payload = {
      title,
      description,
      latitude: Number(latitude),
      longitude: Number(longitude),
      severity,
      photoDataUrl: photoDataUrl || null,
      clientOfflineId: `MAN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };

    if (!effectiveOnline) {
      enqueueOfflineReport(payload);
      setQueue(getOfflineReportQueue());
      setTitle('');
      setDescription('');
      setPhotoDataUrl('');
      setSubmitting(false);
      setFeedback(
        'Sin conexión en campo: reporte guardado en caché local offline. Se sincronizará automáticamente al reconectar.'
      );
      return;
    }

    try {
      const res = await apiRequest('/alerts/manual', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTitle('');
      setDescription('');
      setPhotoDataUrl('');
      setFeedback(
        `Reporte ${res.alert.code} enviado al centro de mando para validación del Coordinador.`
      );
    } catch (err) {
      if (!err.status) {
        enqueueOfflineReport(payload);
        setQueue(getOfflineReportQueue());
        setFeedback(
          'Conexión interrumpida: reporte guardado en caché local offline para sincronización automática.'
        );
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            HU-08 · Reporte Humano en Campo (Modo Online / Offline)
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
            Reportar Posible Incendio
          </h2>
          <p className="text-sm text-slate-400">
            Envía ubicación GPS y fotografía opcional. Si pierdes señal en el páramo, se
            guarda en caché local y se sincroniza al volver la conexión.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSimulateOffline((v) => !v)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer shrink-0 ${
            effectiveOnline
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-500/20 border-amber-500/50 text-amber-200'
          }`}
        >
          {effectiveOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          {effectiveOnline ? 'En línea (clic simular offline)' : 'Modo Offline Simulado'}
        </button>
      </header>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm">
          {error}
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {queue.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-600/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-amber-200">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              {queue.length} reporte(s) pendiente(s) en caché local offline esperando
              conexión.
            </span>
          </div>
          {effectiveOnline && (
            <button
              type="button"
              disabled={syncing}
              onClick={syncQueue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar ahora
            </button>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">
              Título breve (opcional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Columna de humo blanco en cañón del río"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Severidad estimada</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="Baja">Baja</option>
              <option value="Media">Media</option>
              <option value="Alta">Alta</option>
              <option value="Crítica">Crítica</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Latitud GPS</label>
            <input
              type="number"
              step="0.000001"
              required
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Longitud GPS</label>
            <input
              type="number"
              step="0.000001"
              required
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
          <button
            type="button"
            onClick={captureGps}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-emerald-300 border border-slate-700 cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            Usar mi GPS
          </button>
        </div>

        <div>
          <label className="block text-xs text-slate-300 mb-1">
            Descripción de lo observado en terreno
          </label>
          <textarea
            rows={3}
            required
            minLength={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe presencia de llamas, humo, vegetación afectada o viento..."
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
          />
        </div>

        <div>
          <label className="flex items-center gap-2 text-xs text-slate-300 mb-1.5">
            <Camera className="w-4 h-4 text-emerald-400" />
            Fotografía de evidencia (opcional)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="block w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
          />
          {photoDataUrl && (
            <img
              src={photoDataUrl}
              alt="Vista previa reporte"
              className="mt-3 max-h-48 rounded-xl border border-slate-700 object-cover"
            />
          )}
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {effectiveOnline ? 'Enviar reporte al centro de mando' : 'Guardar en caché offline'}
          </button>
        </div>
      </form>
    </div>
  );
}
