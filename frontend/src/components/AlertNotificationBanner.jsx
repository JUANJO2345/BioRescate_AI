import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Volume2, VolumeX, X } from 'lucide-react';

function playAlarmTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // El navegador puede requerir interacción previa para reproducir audio
  }
}

export default function AlertNotificationBanner() {
  const [activeAlert, setActiveAlert] = useState(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let ws;
    let reconnectTimer;
    let closed = false;

    function connect() {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ALERT_TRIGGERED' && msg.payload?.alert) {
            setActiveAlert({
              ...msg.payload.alert,
              grouped: Boolean(msg.payload.grouped),
            });
            if (!mutedRef.current && msg.payload.soundAlertEnabled !== false) {
              playAlarmTone();
            }
          }
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  if (!activeAlert) return null;

  return (
    <div className="mb-5 rounded-2xl bg-rose-950/80 border border-rose-500/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg shadow-rose-950/40 animate-pulse">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-rose-500/20 text-rose-300">
          <BellRing className="w-5 h-5" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-200">
            <span>{activeAlert.code}</span>
            <span>·</span>
            <span>Severidad {activeAlert.severity}</span>
            {activeAlert.groupedCount > 1 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/30">
                {activeAlert.groupedCount} detecciones agrupadas
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-white mt-0.5">{activeAlert.title}</p>
          <p className="text-xs text-rose-200/90">
            Ubicación: {activeAlert.latitude}, {activeAlert.longitude} · Hora:{' '}
            {new Date(activeAlert.lastDetectedAt).toLocaleTimeString('es-CO')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          title={muted ? 'Activar sonido' : 'Silenciar alarma'}
          className="p-2 rounded-lg bg-rose-900/60 hover:bg-rose-800/70 text-rose-100 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <Link
          to="/centro-mando"
          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
        >
          Revisar en Centro de Mando
        </Link>
        <button
          type="button"
          onClick={() => setActiveAlert(null)}
          className="p-1.5 rounded-lg hover:bg-rose-900/70 text-rose-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
