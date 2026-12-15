# Seguimiento de requisitos y rúbricas

Estado: ✅ listo · 🟡 base lista, falta completar · ⬜ pendiente. Actualizar en cada Pull Request relevante.

Última revisión: 15/dic/2026 (accesibilidad y usabilidad; el resto, 12/dic/2026), contrastada con el contenido del repositorio. Los estados 🟡 que dependen
de algo fuera del código (revisiones de PR, bloqueo de `main`, imagen publicada, despliegue en Neon/Render,
sesiones con usuarios) deben confirmarse en GitHub antes de la sustentación.

## Desarrollo de Software II (entrega 12/dic/2026; sustentación 13 al 19/dic)

| Requisito | Evidencia | Estado |
|---|---|---|
| Quién usa el producto y qué necesidad atiende | `README.md` | ✅ |
| Dos tipos de información relacionados | Migraciones `001` a `006` en `db/migrations/` (usuarios, profesionales, citas, eventos, inscripciones, auditoría) | ✅ |
| Registrar, consultar y editar | `backend/src/routes/` y `docs/api.md` (crear, listar, reprogramar/editar y cancelar citas y eventos) | ✅ |
| Al menos dos reglas de negocio | `backend/src/services/rules/`, `docs/reglas-de-negocio.md` | ✅ |
| Mensajes comprensibles al validar | `backend/src/schemas/` (Zod), `backend/src/middlewares/errors.js` | 🟡 |
| Datos guardados de forma permanente | Rama `production` de Neon con las migraciones `001` a `006`, usada por el sitio publicado | ✅ |
| Riesgos y decisiones con beneficio y costo | `docs/riesgos.md`, `docs/decisiones/` (ADR 0001 a 0019, numeración única) | ✅ |
| Ramas, commits y Pull Requests revisados | Historial y PRs del repo | 🟡 |
| Pruebas de reglas (válido, rechazo, límite) e integración | `backend/tests/unit/`, `backend/tests/integration/` (incluye concurrencia de citas y cupos) y pruebas del frontend | ✅ |
| CI: construir, probar, informar, bloquear si falla | `.github/workflows/ci.yml` | 🟡 |
| Artefacto identificable por versión | Imagen en GHCR con la etiqueta `sha-<commit>`; publicada `sha-6c5df9b…` (PR 99) | ✅ |
| Control de calidad con falla demostrada | ESLint, `docs/ci-cd.md` | 🟡 |
| Configuración reproducible, sin secretos en el repo | `.env.example`, README | ✅ |
| Contenedor documentado | `Dockerfile`, `docker-compose.yml`, `README.md` (incluye advertencia sobre `NODE_ENV=production` y los datos de ejemplo) | ✅ |
| Flujo de entrega documentado | `docs/ci-cd.md` y `docs/despliegue.md`; sitio publicado en Render: https://univalle-salud-bienestar-sha.onrender.com | ✅ |
| Estado del servicio y escenario de fallo | `/api/salud` (200 o 503, ver `docs/api.md`), registros | 🟡 |

## Proyecto Integrador I

| Requisito | Evidencia | Estado |
|---|---|---|
| Investigación de usuarios (encuestas/entrevistas) | `docs/` | ⬜ |
| Análisis de competencia | `docs/` | ⬜ |
| Al menos 4 personas y escenarios de uso | `docs/` | ⬜ |
| Sitemap y wireframes | `docs/` + Figma | 🟡 |
| Prototipo interactivo y pruebas con 5 usuarios | Figma + `docs/informe-usabilidad.md` (tareas propuestas) y `docs/guia-verificacion-manual.md` (tablas y SUS); las sesiones con participantes siguen pendientes | 🟡 |
| Accesibilidad e inclusión | `docs/informe-accesibilidad.md`, pruebas con `vitest-axe`, lectura en voz alta opcional; falta repetir o completar las comprobaciones manuales (teclado, NVDA, zoom 200 %, Lighthouse) con `docs/guia-verificacion-manual.md` | 🟡 |
| HTML, CSS y JS responsivo | `frontend/` | 🟡 |
| Pruebas funcionales y de rendimiento documentadas | Funcionales: `docs/informe-usabilidad.md`, `docs/informe-accesibilidad.md` y suites de prueba; rendimiento sin documentar | 🟡 |
| Guía de estilo (logo, tipografía, paleta) | `docs/guia-de-estilo.md` y página Avances | ✅ |
| Seguridad básica (datos, autenticación, cifrado) | `backend/` | 🟡 |
| Optimización de carga | `frontend/` | ⬜ |
| Panel de administración y gestión de usuarios | `frontend/src/pages/admin/` + `backend/`; gestión de eventos, alta de profesionales, rol y estado de usuarios, y citas a nombre de otra persona; panel con cifras reales y bitácora de cuentas, citas, eventos e inscripciones | ✅ |
| Multiplataforma e idioma de la interfaz (es/en) | `frontend/` | ⬜ |
| SEO básico | `frontend/` | ⬜ |
| Metodología ágil documentada | `docs/metodologia-agil.md`; falta enlazar GitHub Projects y confirmar cadencia y retrospectivas | 🟡 |
| Al menos una API externa (opcional para el núcleo; con manejo de fallo) | p. ej. mapa Leaflet + OpenStreetMap | ⬜ |
| Notificaciones push | Web Push | ⬜ |
| Al menos 3 métricas de éxito | `docs/` | ⬜ |
| Plan de marketing y estrategia de sostenibilidad | `docs/` | ⬜ |
| Monetización (si aplica) | `docs/` | ⬜ |
