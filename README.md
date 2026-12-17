# BioRescate AI — Sistema de Monitoreo y Gestión Temprana de Incendios en Páramos

Proyecto del curso **Ingeniería de Software 1 – Grupo 1** (Universidad Nacional de Colombia, Sede Manizales).

- **Tablero en Jira (Proyecto SCRUM - BioRescate IA):** https://bio-rescate-ai.atlassian.net/jira/software/projects/SCRUM/boards
- **Repositorio GitHub:** https://github.com/JUANJO2345/BioRescate_AI
- **Acta de Cierre Sprint 1:** [docs/cierre_sprint_1.md](docs/cierre_sprint_1.md) — **14 / 14 Historias de Usuario (`104 / 104 pts`) y 43 / 43 Subtareas completadas al 100 %.**

---

## Arquitectura y Estructura del Repositorio

| Directorio | Responsabilidad | Stack |
|---|---|---|
| `/frontend` | Aplicación web responsiva: autenticación RBAC, centro de mando, sensores IoT, mapa dinámico Leaflet + OpenStreetMap (con caché offline), reporte manual offline, umbrales, auditoría e incidentes. | React 19 + Vite + Tailwind CSS + Leaflet |
| `/backend` | API REST + WebSocket (`/ws`) sobre HTTPS/TLS 1.2+, JWT, RBAC (6 roles), `bcrypt` (12 rondas), auditoría inmutable (triggers PostgreSQL), motor de detección IA, alertas agrupadas y GeoJSON RFC 7946. | Node.js + Express + `ws` + PostgreSQL 17 |
| `/simulator` | Simulador IoT de sensores ambientales (`normal`, `anomaly`, `fire`, `mixed`) vía HTTPS hacia `/api/readings/ingest`. | Node.js |
| `/docs` | Colecciones Postman ([postman_biorescate_sprint1_completo.json](docs/postman_biorescate_sprint1_completo.json), [postman_bloque_A_biorescate.json](docs/postman_bloque_A_biorescate.json)), guiones de demo ([guia_demo_completa_sprint1.md](docs/guia_demo_completa_sprint1.md)) y acta de cierre ([cierre_sprint_1.md](docs/cierre_sprint_1.md)). | Markdown / JSON |

---

## Requisitos Previos

- **Node.js** v20+ (`v24.14.0` recomendado) y `npm`
- **PostgreSQL 17** (en local o WSL2 Debian con acceso TCP en `127.0.0.1:5432`)

---

## Puesta en Marcha Local (WSL2 + HTTPS + WSS)

1. **Iniciar PostgreSQL en WSL2 (mantener una pestaña WSL abierta en Windows):**
   ```powershell
   wsl -d Debian -u root -- service postgresql start
   ```
2. **Backend (`HTTPS :3443` + `WSS :3443/ws` + rechazo HTTP plano `426` en `:3000`):**
   ```powershell
   cd backend
   copy .env.example .env
   npm.cmd install
   npm.cmd run db:init
   npm.cmd run dev
   ```
3. **Frontend (`https://localhost:5173` con proxy `/api` y `/ws`):**
   ```powershell
   cd frontend
   copy .env.example .env
   npm.cmd install
   npm.cmd run dev
   ```
   *(Al abrir `https://localhost:5173` por primera vez, aceptar el certificado autofirmado generado automáticamente en `backend/certs/`).*
4. **Simulador IoT (opcional, en una tercera terminal):**
   ```powershell
   cd simulator
   npm.cmd run simulate -- --mode=mixed --interval=5000
   ```
   Modos soportados: `--mode=normal | anomaly | fire | mixed`, y bandera `--once` para enviar una sola ronda.

---

## Verificación de Pruebas, Seguridad y Build

```powershell
# Backend: 14 suites / 36 pruebas automatizadas (E2E, RBAC, TLS, triggers SQL, WS <10s, GeoJSON, incidentes)
cd backend
npm.cmd test
npm.cmd run audit:security

# Frontend: compilación de producción Vite
cd ..\frontend
npm.cmd run build
```

---

## Credenciales de Prueba por Rol (`HU-28`)

Contraseña común de desarrollo para las cuentas semilla: `BioRescate2026!`

| Rol | Correo | Acceso principal |
|---|---|---|
| `Administrador` | `admin@biorescate.co` | Todos los módulos: `/mapa`, `/centro-mando`, `/sensores`, `/incidentes`, `/umbrales`, `/auditoria`, `/reporte-ciudadano` |
| `Coordinador` | `coordinador@biorescate.co` | `/mapa`, `/centro-mando` (confirmar/descartar alertas), `/sensores`, `/incidentes` (abrir/escalar/cerrar), `/reporte-ciudadano` |
| `Analista` | `analista@biorescate.co` | `/mapa`, `/sensores`, `/incidentes`, analítica y `/reporte-ciudadano` |
| `Brigadista` | `brigadista@biorescate.co` | `/mapa`, `/sensores`, operaciones de campo, bitácora de `/incidentes` y `/reporte-ciudadano` |
| `Operador de dron` | `dron@biorescate.co` | `/mapa`, `/sensores`, telemetría de dron, `/incidentes` y `/reporte-ciudadano` |
| `Ciudadano` | `ciudadano@biorescate.co` | Panel básico, `/mapa` y `/reporte-ciudadano` (con soporte offline) |

---

## Alcance Funcional Implementado (14 / 14 Historias del Sprint 1)

### Bloque A — Seguridad, Auditoría, Umbrales e Incidentes (`32 pts`)
- **`HU-28` (`SCRUM-53`) Autenticación & RBAC:** `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/roles`, `GET/POST /api/users`, middlewares `authenticateJWT` y `authorizeRoles`.
- **`HU-36` (`SCRUM-61`) TLS 1.2+ & bcrypt:** Hash `bcrypt` (12 rondas + `CHECK` constraint SQL), HTTPS en `:3443`, rechazo HTTP plano `426` en `:3000`.
- **`HU-29` (`SCRUM-54`) Auditoría Inmutable (`/auditoria`):** `GET /api/audit-logs`, triggers PostgreSQL bloqueando `UPDATE`/`DELETE`/`TRUNCATE` y rechazo API `403`.
- **`HU-30` (`SCRUM-55`) Umbrales e Intervalos (`/umbrales`):** `GET/POST/PUT/DELETE /api/thresholds` con rangos coherentes e intervalo `5–60 min`.
- **`HU-26` (`SCRUM-51`) Incidentes y Bitácora (`/incidentes`):** Apertura, bitácora cronológica, asignación/liberación de recursos y bloqueo `409` al cerrar con recursos pendientes.

### Bloque B — Red de Sensores IoT, Telemetría y Validación (`24 pts`)
- **`HU-01` (`SCRUM-26`) Inventario Georreferenciado (`/sensores`):** `GET/POST/PUT /api/sensors`, `PATCH /api/sensors/:id/status` (desactivación lógica y coordenadas Colombia).
- **`HU-02` (`SCRUM-27`) Ingesta & WebSocket `< 10 s`:** `POST /api/readings/ingest` (HTTPS/MQTT), `GET /api/readings/status`, `wsHub.js` (`/ws`), estado `DELAYED` preservando última lectura válida, y `simulator/sensor-simulator.js`.
- **`HU-05` (`SCRUM-30`) Validación Física & Notificaciones Técnicas:** Exclusión de lecturas anómalas (`is_valid = false`), alertas técnicas tras `>= 3` anomalías consecutivas (`GET /api/readings/notifications`, `PATCH /api/readings/notifications/:id/resolve`).

### Bloque C — Detección IA, Alertas, GeoJSON y Mapa Dinámico (`48 pts`)
- **`HU-06` (`SCRUM-31`) Detección por Umbrales e IA:** `GET /api/hotspots`, cálculo de score de ignición y radio de perímetro en `detection.service.js`.
- **`HU-07` (`SCRUM-32`) Alertas Automáticas `< 60 s` y Agrupación:** `GET /api/alerts`, cooldown anti-saturación (`groupedCount`), eventos WSS `ALERT_TRIGGERED` y alarma visual/sonora global (`AlertNotificationBanner.jsx`).
- **`HU-08` (`SCRUM-33`) Reporte Manual Offline (`/reporte-ciudadano`):** `POST /api/alerts/manual` (GPS + fotografía base64 + `clientOfflineId` idempotente) y cola offline `localStorage`.
- **`HU-09` (`SCRUM-34`) Revisión Humana (`/centro-mando`):** `PATCH /api/alerts/:id/review` exigiendo motivo obligatorio (`>= 5` caracteres) registrado en `audit_logs`.
- **`HU-45` (`SCRUM-70`) Capas GeoJSON RFC 7946:** `GET /api/geojson/{sensors,hotspots,alerts,incidents,layers}` incluyendo polígonos críticos orientados por viento.
- **`HU-13` (`SCRUM-38`) Mapa Dinámico (`/mapa`):** Leaflet + OpenStreetMap, capas GeoJSON filtrables, perímetros críticos y sensores diferenciados por color, actualización WSS `< 10 s` y modo caché local offline (`localStorage`).
