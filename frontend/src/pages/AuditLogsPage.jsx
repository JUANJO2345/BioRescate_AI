import { useEffect, useState } from 'react';
import { ClipboardList, Lock, RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../api/client.js';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function fetchLogs() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (actionFilter) params.set('action', actionFilter);
      if (roleFilter) params.set('role', roleFilter);
      if (search) params.set('search', search);
      params.set('limit', '50');
      const data = await apiRequest(`/audit-logs?${params.toString()}`);
      setLogs(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message || 'No se pudo cargar el log de auditoría.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs();
  }, [actionFilter, roleFilter]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    fetchLogs();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <Lock className="w-3.5 h-3.5" />
            HU-29 · Registro Inmutable (Solo Lectura)
          </div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-emerald-400" />
            Log de Auditoría del Sistema
          </h2>
          <p className="text-sm text-slate-400">
            Trazabilidad automática e inalterable de acciones críticas. Ningún usuario ni
            administrador puede editar o eliminar estos registros.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-100 border border-slate-700 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Actualizar ({total})
        </button>
      </header>

      <form
        onSubmit={handleSearchSubmit}
        className="grid sm:grid-cols-4 gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-4"
      >
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por usuario, entidad o detalle..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
        >
          <option value="">Todas las acciones</option>
          <option value="AUTH_LOGIN_SUCCESS">AUTH_LOGIN_SUCCESS</option>
          <option value="AUTH_LOGIN_FAILED">AUTH_LOGIN_FAILED</option>
          <option value="RBAC_ACCESS_DENIED">RBAC_ACCESS_DENIED</option>
          <option value="USER_CREATED">USER_CREATED</option>
          <option value="AUDIT_MUTATION_BLOCKED">AUDIT_MUTATION_BLOCKED</option>
          <option value="THRESHOLDS_UPDATED">THRESHOLDS_UPDATED</option>
          <option value="INCIDENT_CREATED">INCIDENT_CREATED</option>
          <option value="INCIDENT_CLOSED">INCIDENT_CLOSED</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
        >
          <option value="">Todos los roles</option>
          <option value="Administrador">Administrador</option>
          <option value="Coordinador">Coordinador</option>
          <option value="Analista">Analista</option>
          <option value="Brigadista">Brigadista</option>
          <option value="Operador de dron">Operador de dron</option>
          <option value="Ciudadano">Ciudadano</option>
        </select>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-sm">
          {error}
        </div>
      )}

      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Fecha / Hora</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Entidad</th>
                <th className="px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Cargando registros de auditoría...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No hay eventos registrados con los filtros actuales.
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-300">
                      {new Date(row.created_at).toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-white">
                      {row.username}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300">
                        {row.user_role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-400">
                      {row.ip_address}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-amber-300">
                      {row.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {row.entity_type}
                      {row.entity_id ? ` #${row.entity_id}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-400 max-w-xs truncate">
                      {JSON.stringify(row.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
