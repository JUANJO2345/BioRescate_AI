import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Flame,
  ShieldCheck,
  LayoutDashboard,
  Radio,
  BarChart3,
  Users,
  Plane,
  AlertTriangle,
  LogOut,
  Sliders,
  ClipboardList,
  FileWarning,
  Cpu,
  Map,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AlertNotificationBanner from './AlertNotificationBanner.jsx';

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Panel Principal',
    icon: LayoutDashboard,
    roles: [],
  },
  {
    to: '/mapa',
    label: 'Mapa Dinámico',
    icon: Map,
    roles: [],
  },
  {
    to: '/centro-mando',
    label: 'Centro de Mando',
    icon: Radio,
    roles: ['Administrador', 'Coordinador'],
  },
  {
    to: '/incidentes',
    label: 'Incidentes y Bitácora',
    icon: FileWarning,
    roles: [
      'Administrador',
      'Coordinador',
      'Analista',
      'Brigadista',
      'Operador de dron',
    ],
  },
  {
    to: '/sensores',
    label: 'Sensores IoT',
    icon: Cpu,
    roles: [
      'Administrador',
      'Coordinador',
      'Analista',
      'Brigadista',
      'Operador de dron',
    ],
  },
  {
    to: '/analitica',
    label: 'Analítica Páramo',
    icon: BarChart3,
    roles: ['Administrador', 'Coordinador', 'Analista'],
  },
  {
    to: '/campo',
    label: 'Operaciones Brigada',
    icon: Flame,
    roles: ['Administrador', 'Coordinador', 'Brigadista'],
  },
  {
    to: '/drones',
    label: 'Telemetría Dron',
    icon: Plane,
    roles: ['Administrador', 'Coordinador', 'Operador de dron'],
  },
  {
    to: '/reporte-ciudadano',
    label: 'Reporte Manual',
    icon: AlertTriangle,
    roles: [
      'Administrador',
      'Coordinador',
      'Analista',
      'Brigadista',
      'Operador de dron',
      'Ciudadano',
    ],
  },
  {
    to: '/admin-config',
    label: 'Seguridad y Usuarios',
    icon: Users,
    roles: ['Administrador'],
  },
  {
    to: '/umbrales',
    label: 'Umbrales y Alertas',
    icon: Sliders,
    roles: ['Administrador'],
  },
  {
    to: '/auditoria',
    label: 'Log de Auditoría',
    icon: ClipboardList,
    roles: ['Administrador'],
  },
];

export default function Layout({ children }) {
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) => item.roles.length === 0 || hasRole(...item.roles)
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-72 bg-slate-900/90 border-b md:border-b-0 md:border-r border-emerald-900/50 flex flex-col justify-between">
        <div>
          <div className="p-5 border-b border-slate-800 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Flame className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight text-white">BioRescate AI</h1>
              <p className="text-xs text-emerald-400/90">Gestión Temprana en Páramos</p>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.soon && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      Pronto
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-emerald-400 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Sesión Autenticada</span>
            </div>
            <p className="text-sm font-semibold text-white truncate">{user?.fullName}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
            <span className="inline-block mt-2 text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              {user?.role}
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm bg-slate-800 hover:bg-rose-950/70 hover:text-rose-200 border border-slate-700 hover:border-rose-700/50 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        <AlertNotificationBanner />
        {children}
      </main>
    </div>
  );
}
