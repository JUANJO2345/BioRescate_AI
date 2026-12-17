# Guion de Demostración Completa — Sprint 1 BioRescate AI (~12 minutos)

Cubre **el 100 % del incremento funcional del Sprint 1**: las **14 Historias de Usuario** (`104` pts) y sus **43 Subtareas Técnicas** distribuidas en los Bloques A, B y C.

---

## Preparación previa (antes de grabar)

1. Iniciar PostgreSQL en WSL2 (`Debian`):
   ```powershell
   wsl -d Debian -u root -- service postgresql start
   ```
   *(Mantener la ventana WSL abierta o una sesión activa para que WSL2 no se suspenda).*
2. **Terminal 1 (`backend/`):**
   ```powershell
   cd backend
   npm.cmd run dev
   ```
   *(Inicia HTTPS + WSS en `https://localhost:3443` y bloqueo HTTP `426` en `http://localhost:3000`).*
3. **Terminal 2 (`frontend/`):**
   ```powershell
   cd frontend
   npm.cmd run dev
   ```
   *(Inicia Vite en `https://localhost:5173`; aceptar el certificado autofirmado una primera vez).*
4. **Terminal 3 (`simulator/` - lista para Secciones 3B y 3C):**
   ```powershell
   cd simulator
   npm.cmd run simulate -- --mode=mixed --interval=5000
   ```

---

## Sección 1 — Introducción y Arquitectura (0:00 – 1:30)
- Mostrar `README.md` y la estructura `/backend`, `/frontend`, `/simulator`, `/docs`.
- Explicar el stack: React 19 + Tailwind CSS + Leaflet (Frontend), Node.js + Express + WebSockets (`ws`) sobre TLS 1.2+ (Backend) y PostgreSQL 17 con triggers de inmutabilidad e inventario georreferenciado.

## Sección 2 — Tablero Jira y Trazabilidad GitHub (1:30 – 3:00)
- Abrir Jira (`https://bio-rescate-ai.atlassian.net/jira/software/projects/SCRUM/boards`): mostrar las **14 historias** en columna **Finalizada** (`104/104 pts`) con sus **43 subtareas** (`SCRUM-73` a `SCRUM-115`) y enlaces a ramas/commits.
- Abrir GitHub (`https://github.com/JUANJO2345/BioRescate_AI`): mostrar el historial limpio en `main` con ramas `feat/HU-XX-...` y commits `[SCRUM-XX] ST-XX`.

## Sección 3A — Demo en Vivo Bloque A: Seguridad, Auditoría, Umbrales e Incidentes (3:00 – 5:30)
1. **`HU-28` (Autenticación & RBAC 6 roles):** Iniciar con `ciudadano@biorescate.co` (`BioRescate2026!`) -> menú limitado, **Probar API** en `Configuración Admin` devuelve `HTTP 403` y **Probar bloqueo UI** redirige a `/no-autorizado`. Cambiar a `admin@biorescate.co`.
2. **`HU-36` (TLS 1.2+ & bcrypt):** En terminal `backend/`: ejecutar `npm.cmd run audit:security` -> muestra `"ok": true`, `"negotiatedProtocol": "TLSv1.3"`, `"plainHttpRejectionStatus": 426`, `"plaintextOrWeakCount": 0`, `"checkConstraintActive": true`.
3. **`HU-30` (Umbrales e intervalos 5–60 min):** Ir a `/umbrales`. Probar guardar intervalo `3` min (error de validación). Ajustar a `10` min y guardar con éxito.
4. **`HU-29` (Auditoría inmutable):** Ir a `/auditoria`. Mostrar registros recientes (`THRESHOLDS_UPDATED`, `RBAC_ACCESS_DENIED`, `AUTH_LOGIN_SUCCESS`) con IP, rol y JSON, sin controles de edición/borrado.
5. **`HU-26` (Incidentes, bitácora y recursos):** Ir a `/incidentes`, abrir `INC-2026-001`, agregar entrada `MENSAJE`, intentar cerrar con recurso `Asignado` -> alerta de bloqueo (`409`); liberar recurso y cerrar correctamente.

## Sección 3B — Demo en Vivo Bloque B: Sensores IoT, Telemetría y Validación (5:30 – 7:30)
1. **`HU-01` (Inventario georreferenciado):** Ir a `/sensores`. Mostrar los 4 sensores sembrados en PNN Los Nevados (`SEN-NEV-01`, `SEN-OTUN-02`, `SEN-CISNE-03`, `SEN-RUIZ-04`), registrar un nuevo sensor con coordenadas válidas y probar desactivación/reactivación lógica conservando historial.
2. **`HU-02` & `HU-05` (Ingesta `< 10 s`, retraso y anomalías):** En Terminal 3, lanzar `npm.cmd run simulate -- --mode=anomaly --once` tres veces para generar notificación técnica por lecturas anómalas excluidas (`is_valid = false`), visible en el banner técnico de `/sensores`. Luego lanzar `--mode=normal` y mostrar actualización instantánea por WebSocket.

## Sección 3C — Demo en Vivo Bloque C: Detección IA, Alertas, GeoJSON y Mapa Dinámico (7:30 – 10:00)
1. **`HU-06` & `HU-07` (Detección IA, alerta `< 60 s` + sonido y agrupación):** En `/mapa` o desde Terminal 3 (`npm.cmd run simulate -- --mode=fire`), enviar lectura crítica de incendio. Observar en `< 10 s`:
   - El banner superior rojo con alarma sonora Web Audio (`AlertNotificationBanner`).
   - El evento WSS `ALERT_TRIGGERED` y la aparición automática del **perímetro poligonal crítico** y el foco en el mapa Leaflet.
2. **`HU-08` (Reporte manual offline):** Ir a `/reporte-ciudadano`, activar **Simular sin conexión**, registrar un avistamiento con coordenadas GPS y foto; mostrarlo en la cola local (`localStorage`) y luego desactivar modo offline para sincronizar con el backend.
3. **`HU-09` (Revisión humana con motivo obligatorio):** Ir a `/centro-mando`, intentar confirmar o descartar sin motivo (validación), e ingresar motivo válido para confirmar la alerta (verificando registro `ALERT_CONFIRMED` en `/auditoria`).
4. **`HU-45` & `HU-13` (GeoJSON RFC 7946 + Mapa Leaflet + Caché Offline):** Volver a `/mapa`, inspeccionar popups de sensores (`ONLINE`/`DELAYED`), polígonos de perímetro por severidad y filtros de capas; activar **Modo Caché Local Offline** para demostrar persistencia en navegador sin servidor.

## Sección 4 — Verificación de Pruebas Automatizadas y Postman (10:00 – 11:15)
- En terminal `backend/`: ejecutar `npm.cmd test` mostrando **14 suites / 36 pruebas pasando (0 fallos)** incluyendo `e2e-sprint1-flow.test.js`.
- Mostrar `docs/postman_biorescate_sprint1_completo.json` con los flujos listos para importación.

## Sección 5 — Cierre del Sprint 1 y Próximos Pasos (11:15 – 12:00)
- Mostrar `docs/cierre_sprint_1.md`: **14/14 Historias (100 %), 104/104 puntos, 43/43 subtareas**, logros clave y retos para Sprint 2 (`HU-14/15` propagación avanzada, despacho de brigadas/drones y CI/CD).
