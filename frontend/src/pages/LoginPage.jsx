import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Flame, Lock, Mail, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  { role: 'Administrador', email: 'admin@biorescate.co' },
  { role: 'Coordinador', email: 'coordinador@biorescate.co' },
  { role: 'Analista', email: 'analista@biorescate.co' },
  { role: 'Brigadista', email: 'brigadista@biorescate.co' },
  { role: 'Operador de dron', email: 'dron@biorescate.co' },
  { role: 'Ciudadano', email: 'ciudadano@biorescate.co' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('admin@biorescate.co');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'No fue posible iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail) {
    setEmail(demoEmail);
    setPassword('BioRescate2026!');
    setError('');
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/40 via-slate-950 to-slate-950">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 md:p-8 shadow-2xl">
        <div className="flex flex-col justify-between space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium mb-4">
              <ShieldCheck className="w-4 h-4" />
              HU-28 · Control de Acceso por 6 Roles
            </div>
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
                <Flame className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">BioRescate AI</h1>
                <p className="text-xs text-slate-400">Monitoreo y Gestión Temprana de Incendios</p>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ingresa con tus credenciales institucionales o comunitarias. Cada módulo y endpoint
              verifica tu identidad mediante JWT y restricciones por rol.
            </p>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Cuentas de demostración (clic para autocompletar)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="text-left px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-emerald-950/60 border border-slate-800 hover:border-emerald-500/40 transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-emerald-300">{acc.role}</div>
                  <div className="text-[11px] text-slate-400 truncate">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 flex flex-col justify-center space-y-4">
          <h2 className="text-xl font-semibold text-white">Iniciar sesión</h2>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@biorescate.co"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm transition cursor-pointer"
          >
            {submitting ? 'Autenticando...' : 'Ingresar al sistema'}
          </button>
        </form>
      </div>
    </div>
  );
}
