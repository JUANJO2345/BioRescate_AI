import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function UnauthorizedPage() {
  const { user } = useAuth();
  const location = useLocation();
  const attemptedPath = location.state?.attemptedPath || 'esta ruta';
  const requiredRoles = location.state?.requiredRoles || [];

  return (
    <div className="max-w-lg mx-auto mt-16 bg-slate-900 border border-rose-800/60 rounded-2xl p-8 text-center space-y-4">
      <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
        <ShieldAlert className="w-7 h-7" />
      </div>
      <h2 className="text-2xl font-bold text-white">403 — Acceso Restringido</h2>
      <p className="text-sm text-slate-300">
        Acceso restringido para el rol <strong className="text-rose-300">{user?.role}</strong> en{' '}
        <code className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">{attemptedPath}</code>.
      </p>
      {requiredRoles.length > 0 && (
        <p className="text-xs text-slate-400">
          Roles autorizados: {requiredRoles.join(', ')}
        </p>
      )}
      <div className="pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-white border border-slate-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al panel principal
        </Link>
      </div>
    </div>
  );
}
