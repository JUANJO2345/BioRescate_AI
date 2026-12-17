import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import UnauthorizedPage from './pages/UnauthorizedPage.jsx';
import AuditLogsPage from './pages/AuditLogsPage.jsx';
import ThresholdsPage from './pages/ThresholdsPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import SensorsPage from './pages/SensorsPage.jsx';
import ManualReportPage from './pages/ManualReportPage.jsx';
import AlertsCenterPage from './pages/AlertsCenterPage.jsx';
import MapPage from './pages/MapPage.jsx';

function RoleModulePlaceholder({ title, description }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-2">
      <h2 className="text-xl font-bold text-white">{title}</h2>
      <p className="text-sm text-slate-400">{description}</p>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout>
                  <DashboardPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/mapa"
            element={
              <ProtectedRoute
                allowedRoles={[
                  'Administrador',
                  'Coordinador',
                  'Analista',
                  'Brigadista',
                  'Operador de dron',
                  'Ciudadano',
                ]}
              >
                <Layout>
                  <MapPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/no-autorizado"
            element={
              <ProtectedRoute>
                <Layout>
                  <UnauthorizedPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin-config"
            element={
              <ProtectedRoute allowedRoles={['Administrador']}>
                <Layout>
                  <RoleModulePlaceholder
                    title="Seguridad y Gestión de Usuarios"
                    description="Módulo exclusivo para el rol Administrador."
                  />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/auditoria"
            element={
              <ProtectedRoute allowedRoles={['Administrador']}>
                <Layout>
                  <AuditLogsPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/umbrales"
            element={
              <ProtectedRoute allowedRoles={['Administrador']}>
                <Layout>
                  <ThresholdsPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/incidentes"
            element={
              <ProtectedRoute
                allowedRoles={[
                  'Administrador',
                  'Coordinador',
                  'Analista',
                  'Brigadista',
                  'Operador de dron',
                ]}
              >
                <Layout>
                  <IncidentsPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/sensores"
            element={
              <ProtectedRoute
                allowedRoles={[
                  'Administrador',
                  'Coordinador',
                  'Analista',
                  'Brigadista',
                  'Operador de dron',
                ]}
              >
                <Layout>
                  <SensorsPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/centro-mando"
            element={
              <ProtectedRoute allowedRoles={['Administrador', 'Coordinador']}>
                <Layout>
                  <AlertsCenterPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/analitica"
            element={
              <ProtectedRoute allowedRoles={['Administrador', 'Coordinador', 'Analista']}>
                <Layout>
                  <RoleModulePlaceholder
                    title="Analítica Ambiental del Páramo"
                    description="Autorizado para Administrador, Coordinador y Analista."
                  />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/campo"
            element={
              <ProtectedRoute allowedRoles={['Administrador', 'Coordinador', 'Brigadista']}>
                <Layout>
                  <RoleModulePlaceholder
                    title="Operaciones de Brigada en Campo"
                    description="Autorizado para Administrador, Coordinador y Brigadista."
                  />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/drones"
            element={
              <ProtectedRoute allowedRoles={['Administrador', 'Coordinador', 'Operador de dron']}>
                <Layout>
                  <RoleModulePlaceholder
                    title="Telemetría y Vuelos de Dron"
                    description="Autorizado para Administrador, Coordinador y Operador de dron."
                  />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/reporte-ciudadano"
            element={
              <ProtectedRoute
                allowedRoles={[
                  'Administrador',
                  'Coordinador',
                  'Analista',
                  'Brigadista',
                  'Operador de dron',
                  'Ciudadano',
                ]}
              >
                <Layout>
                  <ManualReportPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
