# Acta de Cierre — Sprint 1 (Incremento Funcional)

- **Proyecto:** BioRescate AI — Sistema de Monitoreo y Gestión Temprana de Incendios en Páramos
- **Proyecto en Jira:** `SCRUM` (`BioRescate IA`, `https://bio-rescate-ai.atlassian.net`)
- **Repositorio GitHub:** https://github.com/JUANJO2345/BioRescate_AI
- **Sprint:** `SCRUM Sprint 1` (ID `36`)
- **Objetivo del Sprint:** Entregar el primer incremento funcional verificable cubriendo seguridad y auditoría (Bloque A), red de sensores IoT e ingesta en tiempo real (Bloque B), y motor de detección, alertas, cartografía GeoJSON y mapa dinámico (Bloque C).

---

## 1. Métricas Finales del Sprint 1

| Indicador | Resultado Alcanzado | Observación |
|---|---|---|
| **Historias comprometidas** | **14** (31,1 % del Product Backlog de 45 HU) | Bloques A (5 HU), B (3 HU) y C (6 HU) |
| **Historias terminadas (`Finalizada` / Done)** | **14 / 14 (100 %)** | Cumplimiento total de criterios de aceptación y pruebas |
| **Historias pendientes** | **0 / 14** | Sin arrastre para Sprint 2 |
| **Puntos de historia (Planning Poker)** | **104 / 104 puntos (100 %)** | 33,8 % de los 308 puntos totales del Product Backlog |
| **Subtareas técnicas (`ST-01` a `ST-43`)** | **43 / 43 (`Finalizada`)** | Trazabilidad completa con commits atómicos en GitHub y Jira (`SCRUM-73` a `SCRUM-115`) |
| **Suites de pruebas automatizadas (`backend/`)** | **14 suites / 36 pruebas (0 fallos)** | Incluye pruebas de seguridad, triggers SQL, WebSocket `< 10 s`, GeoJSON y flujo E2E |
| **Compilación Frontend (`frontend/`)** | **Exitosa (`vite build`)** | Empaquetado limpio de React 19 + Tailwind CSS + Leaflet |

---

## 2. Trazabilidad Completa de las 14 Historias de Usuario

### Bloque A — Seguridad, Auditoría, Umbrales e Incidentes (32 pts)
| HU | Clave Jira | Resumen en Jira / Alcance | Puntos | Subtareas (`ST`) | Entregables principales | Suite de prueba |
|---|---|---|---|---|---|---|
| **HU-28** | `SCRUM-53` | Autenticación JWT y autorización RBAC para 6 roles | 8 | `ST-01..04` (`SCRUM-73..76`) | Migración `001_users_and_roles.sql`, 6 roles semilla, middlewares `authenticateJWT` / `authorizeRoles`, vistas `LoginPage`, `ProtectedRoute`, `Layout`, `DashboardPage`, `UnauthorizedPage` | `rbac.test.js` |
| **HU-36** | `SCRUM-61` | Cifrado TLS 1.2+ en tránsito y `bcrypt` 12 rondas en contraseñas | 5 | `ST-05..06` (`SCRUM-77..78`) | Migración `002_password_hash_constraint.sql`, `password.service.js`, HTTPS `:3443` + rechazo HTTP `:3000` (`426`), `audit-security.js` | `security-tls-hash.test.js` |
| **HU-29** | `SCRUM-54` | Log de auditoría automático e inmutable | 5 | `ST-07..09` (`SCRUM-79..81`) | Migración `003_audit_logs_immutable.sql` (triggers bloqueando `UPDATE`/`DELETE`/`TRUNCATE`), `audit.service.js`, `/api/audit-logs` solo lectura, `AuditLogsPage.jsx` | `audit-immutability.test.js` |
| **HU-30** | `SCRUM-55` | Umbrales ambientales e intervalo de actualización (`5–60 min`) | 6 | `ST-10..12` (`SCRUM-82..84`) | Migración `004_environmental_thresholds.sql`, validación de rangos coherentes (`thresholds.service.js`), `/api/thresholds`, `ThresholdsPage.jsx` | `thresholds.test.js` |
| **HU-26** | `SCRUM-51` | Expediente de incidentes, bitácora cronológica y control de recursos | 8 | `ST-13..15` (`SCRUM-85..87`) | Migración `005_incidents_and_logbook.sql`, ciclo completo y bloqueo `409 Conflict` al cerrar con recursos `Asignado`, `IncidentsPage.jsx` | `incidents.test.js` |

### Bloque B — Red de Sensores IoT, Telemetría y Validación (24 pts)
| HU | Clave Jira | Alcance | Puntos | Subtareas (`ST`) | Entregables principales | Suite de prueba |
|---|---|---|---|---|---|---|
| **HU-01** | `SCRUM-26` | Inventario georreferenciado de sensores y activación/desactivación lógica | 8 | `ST-16..19` (`SCRUM-88..91`) | Migración `006_sensors_inventory.sql` (4 sensores semilla), validación de coordenadas en Colombia, `/api/sensors`, `SensorsPage.jsx` (`/sensores`) | `sensors.test.js` |
| **HU-02** | `SCRUM-27` | Ingesta HTTPS/MQTT, reflejo WebSocket `< 10 s` y estado `DELAYED` | 8 | `ST-20..25` (`SCRUM-92..97`) | Migración `007_sensor_readings_and_notifications.sql`, `wsHub.js` (`/ws`), `/api/readings/ingest`, `simulator/sensor-simulator.js` (`normal`, `anomaly`, `fire`, `mixed`) | `readings-ws.test.js` |
| **HU-05** | `SCRUM-30` | Validación física, exclusión de anomalías y notificaciones técnicas | 8 | `ST-26..28` (`SCRUM-98..100`) | `readingValidator.service.js`, marcado `is_valid = false`, alerta técnica automática tras `>= 3` anomalías consecutivas y banner en `/sensores` | `readings-validation.test.js` |

### Bloque C — Detección, Alertas, GeoJSON y Mapa Dinámico (48 pts)
| HU | Clave Jira | Alcance | Puntos | Subtareas (`ST`) | Entregables principales | Suite de prueba |
|---|---|---|---|---|---|---|
| **HU-06** | `SCRUM-31` | Motor de detección por umbrales + score de ignición IA (`fire_hotspots`) | 13 | `ST-34..36` (`SCRUM-106..108`) | Migración `008_hotspots_and_alerts.sql`, `detection.service.js` (`computeIgnitionScore`, `evaluateReadingForHotspot`), `/api/hotspots` | `detection.test.js` |
| **HU-07** | `SCRUM-32` | Alertas automáticas `< 60 s` con agrupación anti-saturación y alarma sonora | 8 | `ST-37..38` (`SCRUM-109..110`) | `alerts.service.js` (cooldown y `grouped_count`), evento WSS `ALERT_TRIGGERED`, `AlertNotificationBanner.jsx` (Web Audio API) | `alerts-auto.test.js` |
| **HU-08** | `SCRUM-33` | Reporte manual con GPS, foto base64 opcional y cola offline idempotente | 8 | `ST-31..33` (`SCRUM-103..105`) | `POST /api/alerts/manual` con `clientOfflineId`, `offlineReports.js` (`localStorage`), `ManualReportPage.jsx` (`/reporte-ciudadano`) | `manual-report.test.js` |
| **HU-09** | `SCRUM-34` | Confirmación/descarte de alertas con motivo obligatorio y auditoría | 5 | `ST-39..40` (`SCRUM-111..112`) | `PATCH /api/alerts/:id/review` (mínimo 5 caracteres), `AlertsCenterPage.jsx` (`/centro-mando`) | `alert-review.test.js` |
| **HU-45** | `SCRUM-70` | API REST JSON y capas estándar GeoJSON (RFC 7946) | 6 | `ST-29..30` (`SCRUM-101..102`) | `geojson.service.js`, `/api/geojson/{sensors,hotspots,alerts,incidents,layers}` con polígonos orientados por viento, `postman_biorescate_sprint1_completo.json` | `geojson.test.js` |
| **HU-13** | `SCRUM-38` | Mapa dinámico Leaflet + OpenStreetMap, perímetros por color y caché offline | 8 | `ST-41..43` (`SCRUM-113..115`) | `MapPage.jsx` (`/mapa`), `mapOfflineCache.js` (`localStorage`), leyenda por severidad/conectividad, sincronización WSS `< 10 s` | `e2e-sprint1-flow.test.js` |

---

## 3. Principales Logros del Incremento Funcional

1. **Arquitectura desacoplada y segura de punta a punta:** Backend Node.js + Express con HTTPS (TLSv1.2/TLSv1.3 en puerto `3443`, rechazo HTTP `426 Upgrade Required` en `3000`), JWT por 6 roles, `bcrypt` (12 rondas + `CHECK` en PostgreSQL) y bitácora `audit_logs` protegida por triggers SQL inmutables.
2. **Pipeline completo IoT → Validación → IA → Alerta → Mapa → Incidente:** Desde la ingestión HTTPS/MQTT (`simulator/sensor-simulator.js`) hasta la detección heurística/IA de focos (`fire_hotspots`), emisión en `< 10 s` por WebSocket (`/ws`), agrupación por cooldown, revisión humana con motivo obligatorio en `/centro-mando`, visualización georreferenciada GeoJSON RFC 7946 en `/mapa` y trazabilidad completa en `/incidentes`.
3. **Resiliencia en campo (conectividad intermitente en páramos):**
   - Detección automática de retraso de paquetes (`DELAYED`) preservando la última lectura válida del sensor.
   - Cola offline idempotente en `localStorage` para reportes ciudadanos/brigadistas (`HU-08`).
   - Caché geográfica offline en `localStorage` para las capas GeoJSON del mapa dinámico (`HU-13`).

---

## 4. Dificultades Técnicas Superadas

- **Conectividad PostgreSQL 17 en WSL2 desde Windows:** Se configuró `listen_addresses = '*'`, autenticación `scram-sha-256` en `pg_hba.conf`, soporte SSL/TLSv1.3 y persistencia controlada del entorno WSL2 para ejecutar migraciones y las 14 suites en paralelo de manera determinista.
- **Compatibilidad React 19 + Leaflet en Vite:** Se integró `leaflet` directamente mediante `useRef` + `L.geoJSON` + `L.circleMarker` y polígonos estilizados por severidad, evitando conflictos de peer-dependencies y rutas rotas de iconos PNG en empaquetadores Vite.
- **Política de ejecución PowerShell en Windows (`PSSecurityException`):** Estandarización del uso de `npm.cmd`, comandos desacoplados y certificados TLS autofirmados locales reproducibles con `npm run certs:generate`.
- **Reorganización del equipo:** Asunción e integración completa de los 3 bloques (`A`, `B` y `C`), manteniendo la granularidad de las 43 subtareas en Jira (`SCRUM-73` a `SCRUM-115`), ramas por historia (`feat/HU-XX-...`) y commits atómicos vinculados.

---

## 5. Retrospectiva de Cierre (Sprint 1 → Sprint 2)

- **Seguir haciendo:**
  - Mantener ramas por historia (`feat/HU-XX-...`), commits atómicos vinculados al código de historia y subtarea (`[SCRUM-XX] ST-XX`), y merge `--no-ff` a `main`.
  - Escribir pruebas automatizadas reales contra PostgreSQL y WebSocket para cada criterio de aceptación antes de pasar historias a `Finalizada`.
- **Dejar de hacer:**
  - Postergar la actualización del tablero Jira y la creación de subtareas técnicas al final del sprint o depender de entregas sin integración temprana entre módulos.
- **Empezar a hacer en Sprint 2:**
  - Implementar módulos de **Predicción de Propagación (`HU-14`, `HU-15`)**, **Despacho de Brigadas y Telemetría UAV/Dron (`HU-18`–`HU-22`)**, y **Analítica Histórica del Páramo**.
  - Automatizar un pipeline CI (GitHub Actions + servicio PostgreSQL) que ejecute las pruebas backend, auditoría de seguridad y compilación Vite en cada Pull Request hacia `main`.
