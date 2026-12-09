# Guion Demo En Vivo — Sección 3A (Juan Jose Arias, 3:30 – 5:30)

Duración objetivo: **2 minutos** cubriendo los criterios de aceptación de `HU-28`, `HU-36`, `HU-30`, `HU-29` y `HU-26`.

## Arranque previo a grabar
1. Iniciar PostgreSQL en WSL (`wsl -d Debian -u root -- service postgresql start`, manteniendo una pestaña WSL abierta).
2. Terminal 1 (`backend/`): `npm run dev` (HTTPS en `https://localhost:3443` + bloqueo HTTP en `http://localhost:3000`).
3. Terminal 2 (`frontend/`): `npm run dev` (UI en `https://localhost:5173`).

## Secuencia paso a paso (2 min)

1. **HU-28 — Autenticación y restricciones por 6 roles (30 s)**
   - En `https://localhost:5173/login`, iniciar sesión con `ciudadano@biorescate.co` (`BioRescate2026!`).
   - Mostrar que el menú solo habilita `Panel Principal` y `Reporte Manual`.
   - Clic en **Probar API** en `Configuración Admin` → muestra `HTTP 403` (y clic en **Probar bloqueo UI** → redirige a `/no-autorizado`).
   - Cerrar sesión e iniciar con `admin@biorescate.co`.

2. **HU-36 — Cifrado TLS 1.2+ y contraseñas sin texto plano (25 s)**
   - Mostrar el candado HTTPS (`https://localhost:5173` / `https://localhost:3443`).
   - En terminal, ejecutar `npm run audit:security` mostrando `ok: true`, `negotiatedProtocol: "TLSv1.3"`, `plainHttpRejectionStatus: 426`, `plaintextOrWeakCount: 0` y `checkConstraintActive: true`.

3. **HU-30 — Umbrales e intervalos 5–60 min (25 s)**
   - Ir a **Umbrales y Alertas** (`/umbrales`).
   - Intentar guardar un intervalo inválido (ej. `3` min) o temperatura preventiva mayor que crítica → mostrar el rechazo de validación coherente.
   - Ajustar un valor válido (ej. intervalo a `10` min) y guardar.

4. **HU-29 — Log de Auditoría Inmutable (20 s)**
   - Ir a **Log de Auditoría** (`/auditoria`).
   - Mostrar el evento automático recién creado (`THRESHOLDS_UPDATED`, `RBAC_ACCESS_DENIED`, `AUTH_LOGIN_SUCCESS`) con usuario, rol, IP, fecha/hora y detalle JSON, destacando que no existen controles de edición/borrado.

5. **HU-26 — Incidentes, Bitácora Cronológica y Cierre (20 s)**
   - Ir a **Incidentes y Bitácora** (`/incidentes`), seleccionar `INC-2026-001`.
   - Mostrar la línea de tiempo cronológica (`APERTURA`, `ALERTA`, `PREDICCION`, `RUTA`, `RECURSO`) y agregar un evento `MENSAJE`.
   - Pulsar **Cerrar incidente** con recursos aún `Asignado` → mostrar el aviso de verificación de recursos pendientes; liberar los recursos y confirmar cierre exitoso.
