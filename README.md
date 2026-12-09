# BioRescate AI — Sistema de Monitoreo y Gestión Temprana de Incendios en Páramos

Proyecto del curso **Ingeniería de Software 1 – Grupo 1** (Universidad Nacional de Colombia, Sede Manizales).

- **Tablero en Jira (Proyecto SCRUM - BioRescate IA):** https://bio-rescate-ai.atlassian.net/jira/software/projects/SCRUM/boards
- **Repositorio GitHub:** https://github.com/JUANJO2345/BioRescate_AI

## Arquitectura y Estructura del Repositorio

| Directorio | Responsabilidad | Stack |
|---|---|---|
| `/frontend` | Aplicación web responsiva, vistas diferenciadas por rol, auditoría, umbrales, incidentes y mapa dinámico Leaflet. | React + Vite + Tailwind CSS |
| `/backend` | API REST desacoplada sobre HTTPS/TLS 1.2+, autenticación JWT, RBAC por 6 roles, hash `bcrypt`, log inmutable de auditoría, umbrales e incidentes. | Node.js + Express + PostgreSQL 17 |
| `/simulator` | Simulador de sensores IoT ambientales (escenarios normal, lectura inconsistente, foco de incendio). | Node.js / Python |
| `/docs` | Colección Postman ([postman_bloque_A_biorescate.json](docs/postman_bloque_A_biorescate.json)), guía de demo ([guia_demo_3A_juan_jose.md](docs/guia_demo_3A_juan_jose.md)) y actas de cierre. | Markdown / JSON |

## Requisitos Previos

- **Node.js** v20+ (`v24.14.0` recomendado) y `npm`
- **PostgreSQL 17** (en local o WSL2 Debian con acceso TCP en `127.0.0.1:5432`)

## Puesta en Marcha Local (WSL2 + HTTPS)

1. **Iniciar PostgreSQL en WSL (mantener una pestaña WSL abierta en Windows):**
   ```powershell
   wsl -d Debian -u root -- service postgresql start
   ```
2. **Backend (`HTTPS :3443` + bloqueo HTTP plano `426` en `:3000`):**
   ```powershell
   cd backend
   copy .env.example .env
   npm.cmd install
   npm.cmd run db:init
   npm.cmd run dev
   ```
3. **Frontend (`https://localhost:5173`):**
   ```powershell
   cd frontend
   copy .env.example .env
   npm.cmd install
   npm.cmd run dev
   ```
   *(Al abrir `https://localhost:5173` por primera vez, aceptar el certificado autofirmado de desarrollo generado en `backend/certs/`).*

## Verificación de Pruebas y Seguridad

```powershell
cd backend
npm.cmd test            # Ejecuta las 5 suites (21 pruebas de RBAC, TLS/bcrypt, auditoría, umbrales e incidentes)
npm.cmd run audit:security  # Audita 0 contraseñas en texto plano, constraint BD, SSL PostgreSQL y TLS 1.2+/426
```

## Credenciales de Prueba por Rol (`HU-28`)

Contraseña común de desarrollo para las cuentas semilla: `BioRescate2026!`

| Rol | Correo | Acceso principal |
|---|---|---|
| `Administrador` | `admin@biorescate.co` | Todos los módulos, usuarios, `/umbrales`, `/auditoria`, `/incidentes` |
| `Coordinador` | `coordinador@biorescate.co` | Centro de mando, apertura/cierre de `/incidentes`, analítica, campo y drones |
| `Analista` | `analista@biorescate.co` | Analítica ambiental, lectura de umbrales y bitácora de incidentes |
| `Brigadista` | `brigadista@biorescate.co` | Operaciones en campo, bitácora de incidentes y reporte manual |
| `Operador de dron` | `dron@biorescate.co` | Telemetría de dron, bitácora de incidentes y reporte manual |
| `Ciudadano` | `ciudadano@biorescate.co` | Panel básico y reporte manual de incendios |

## Endpoints e Integración entre Bloques (Bloque A listo)

- **Seguridad y Autenticación (`HU-28`, `HU-36`):**
  - `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/roles`
  - `GET/POST /api/users` (solo `Administrador`), `GET /api/modules/*`
  - Middleware reutilizable: `authenticateJWT` y `authorizeRoles(...)` en `backend/src/middlewares/auth.middleware.js`.
- **Auditoría Inmutable (`HU-29`):**
  - `GET /api/audit-logs` (solo lectura `Administrador`; `PUT/PATCH/DELETE` bloqueados con `403` + triggers PostgreSQL).
  - Helper reutilizable para otros bloques (`HU-09` de Santiago): `recordAuditLog` / `auditCriticalAction` en `backend/src/services/audit.service.js`.
- **Umbrales e Intervalos (`HU-30`):**
  - `GET /api/thresholds`, `GET /api/thresholds/active`, `POST/PUT/DELETE /api/thresholds`
  - Helper reutilizable para motor de detección (`HU-06` de Santiago): `getActiveThresholdProfile(zoneCode)` en `backend/src/services/thresholds.service.js`.
- **Incidentes y Bitácora (`HU-26`):**
  - `GET /api/incidents`, `GET /api/incidents/:id`, `POST /api/incidents`, `PATCH /api/incidents/:id/status`, `POST /api/incidents/:id/logs`, `POST /api/incidents/:id/resources`, `PATCH /api/incidents/:id/resources/:resourceId/release`, `POST /api/incidents/:id/close`.

## Equipo de Desarrollo (Sprint 1)

- **Juan Jose Arias Maestre** — Bloque A: `HU-28`, `HU-36`, `HU-29`, `HU-30`, `HU-26`.
- **Wilmer Steeven Acosta Mier** — Bloque B: `HU-01`, `HU-02`, `HU-05`.
- **Santiago Felipe Quitiaquez Guacas** — Bloque C: `HU-06`, `HU-07`, `HU-08`, `HU-09`, `HU-13`, `HU-45`.
