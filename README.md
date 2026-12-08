# BioRescate AI — Sistema de Monitoreo y Gestión Temprana de Incendios en Páramos

Proyecto del curso **Ingeniería de Software 1 – Grupo 1** (Universidad Nacional de Colombia, Sede Manizales).

- **Tablero en Jira (Proyecto SCRUM - BioRescate IA):** https://bio-rescate-ai.atlassian.net/jira/software/projects/SCRUM/boards
- **Repositorio GitHub:** https://github.com/JUANJO2345/BioRescate_AI

## Arquitectura y Estructura del Repositorio

| Directorio | Responsabilidad | Stack |
|---|---|---|
| `/frontend` | Aplicación web responsiva, vistas diferenciadas por rol, auditoría, umbrales, incidentes y mapa dinámico Leaflet. | React + Vite + Tailwind CSS |
| `/backend` | API REST desacoplada, autenticación JWT, RBAC por 6 roles, hash seguro `bcrypt`, despliegue HTTPS/TLS 1.2+, log inmutable de auditoría, umbrales e incidentes. | Node.js + Express + PostgreSQL 17 |
| `/simulator` | Simulador de sensores IoT ambientales (escenarios normal, lectura inconsistente, foco de incendio). | Node.js / Python |
| `/docs` | Colecciones Postman/Swagger, evidencias de pruebas y actas de cierre de sprint. | Markdown / JSON |

## Requisitos Previos

- **Node.js** v20+ (`v24.14.0` recomendado) y `npm`
- **PostgreSQL** 17 (en local o WSL2) con base de datos `biorescate_db`

## Configuración Rápida

1. **Backend:**
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npm run db:init
   npm run dev
   ```
2. **Frontend:**
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
   ```

## Equipo de Desarrollo (Sprint 1)

- **Juan Jose Arias Maestre** — Bloque A: Seguridad, Roles (`HU-28`), TLS/Hash (`HU-36`), Auditoría (`HU-29`), Umbrales (`HU-30`), Incidentes (`HU-26`).
- **Wilmer Steeven Acosta Mier** — Bloque B: Adquisición de datos, Sensores (`HU-01`), Lecturas (`HU-02`), Validación (`HU-05`).
- **Santiago Felipe Quitiaquez Guacas** — Bloque C: Detección (`HU-06`), Alertas (`HU-07`, `HU-08`, `HU-09`), Mapa dinámico (`HU-13`), API GeoJSON (`HU-45`).
