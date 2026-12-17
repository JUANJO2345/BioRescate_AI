import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldAlert, Terminal } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const API_MODULES = [
  { path: '/geojson/layers', uiRoute: '/mapa', label: 'Mapa Dinámico GeoJSON (HU-13)', roles: ['Administrador', 'Coordinador', 'Analista', 'Brigadista', 'Operador de dron', 'Ciudadano'] },
  { path: '/modules/admin-config', uiRoute: '/admin-config', label: 'Configuración Admin', roles: ['Administrador'] },
  { path: '/thresholds', uiRoute: '/umbrales', label: 'Umbrales y Alertas (HU-30)', roles: ['Administrador'] },
  { path: '/audit-logs?limit=5', uiRoute: '/auditoria', label: 'Log de Auditoría (HU-29)', roles: ['Administrador'] },
  { path: '/incidents', uiRoute: '/incidentes', label: 'Incidentes y Bitácora (HU-26)', roles: ['Administrador', 'Coordinador', 'Analista', 'Brigadista', 'Operador de dron'] },
  { path: '/sensors', uiRoute: '/sensores', label: 'Sensores Ambientales (HU-01)', roles: ['Administrador', 'Coordinador', 'Analista', 'Brigadista', 'Operador de dron'] },
  { path: '/modules/command-center', uiRoute: '/centro-mando', label: 'Centro de Mando', roles: ['Administrador', 'Coordinador'] },
  { path: '/modules/analytics', uiRoute: '/analitica', label: 'Analítica Páramo', roles: ['Administrador', 'Coordinador', 'Analista'] },
  { path: '/modules/field-ops', uiRoute: '/campo', label: 'Operaciones Brigada', roles: ['Administrador', 'Coordinador', 'Brigadista'] },
  { path: '/modules/drone-ops', uiRoute: '/drones', label: 'Telemetría Dron', roles: ['Administrador', 'Coordinador', 'Operador de dron'] },
  { path: '/modules/citizen-report', uiRoute: '/reporte-ciudadano', label: 'Reporte Ciudadano', roles: ['Administrador', 'Coordinador', 'Analista', 'Brigadista', 'Operador de dron', 'Ciudadano'] },
];

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  const [probeResult, setProbeResult] = useState(null);

  async function testEndpoint(path) {
    try {
      const res = await apiRequest(path);
      setProbeResult({ path, status: 200, ok: true, message: res.message });
    } catch (err) {
      setProbeResult({ path, status: err.status || 403, ok: false, message: err.message });
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white">Panel Operativo BioRescate AI</h2>
          <p className="text-sm text-slate-400">
            Bienvenido, <span className="text-emerald-300 font-medium">{user?.fullName}</span> · Rol activo:{' '}
            <span className="text-white font-semibold">{user?.role}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(user?.permissions || []).map((perm) => (
            <span
              key={perm}
              className="text-[11px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300"
            >
              {perm}
            </span>
          ))}
        </div>
      </header>

      <section className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {API_MODULES.map((mod) => {
          const allowed = hasRole(...mod.roles);
          return (
            <div
              key={mod.path}
              className={`rounded-xl p-5 border flex flex-col justify-between space-y-4 ${
                allowed
                  ? 'bg-slate-900/90 border-emerald-800/50'
                  : 'bg-slate-900/40 border-slate-800/80 opacity-80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-white">{mod.label}</span>
                  {allowed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Lock className="w-5 h-5 text-rose-400" />
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Roles permitidos: {mod.roles.join(', ')}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  to={mod.uiRoute}
                  className={`flex-1 text-center text-xs font-medium px-3 py-2 rounded-lg border transition ${
                    allowed
                      ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-rose-300'
                  }`}
                >
                  {allowed ? 'Abrir vista' : 'Probar bloqueo UI'}
                </Link>
                <button
                  type="button"
                  onClick={() => testEndpoint(mod.path)}
                  className="text-xs font-medium px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                >
                  Probar API
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {probeResult && (
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 ${
            probeResult.ok
              ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
              : 'bg-rose-950/40 border-rose-700/60 text-rose-200'
          }`}
        >
          {probeResult.ok ? (
            <Terminal className="w-5 h-5 mt-0.5 shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
          )}
          <div className="text-sm">
            <div className="font-semibold">
              GET /api{probeResult.path} → HTTP {probeResult.status}
            </div>
            <div className="text-xs opacity-90 mt-0.5">{probeResult.message}</div>
          </div>
        </div>
      )}
    </div>
  );
}
