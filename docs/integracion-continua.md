# Integración continua

El workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) se ejecuta en cada Pull Request hacia `main` y en cada push a `main`.

## Flujo de CI

### Job `test`

1. Inicia un PostgreSQL 16 temporal para que las pruebas no dependan de una base de datos de desarrollo.
2. Descarga el repositorio y configura Node.js 20 con caché de dependencias de npm.
3. Ejecuta `npm ci` para instalar las dependencias declaradas en `backend/package-lock.json`.
4. Ejecuta `npm run lint`. ESLint aplica, entre otras reglas, `no-console`.
5. Ejecuta `npm run migrate` contra el PostgreSQL temporal para aplicar las migraciones SQL disponibles.
6. Ejecuta `npm test`. Si un paso falla o el job supera 15 minutos, el job falla.

### Job `artefacto-docker`

Este job depende de que `test` termine correctamente y tiene un límite de 20 minutos.

1. Descarga el repositorio.
2. En un push a `main`, inicia sesión en GitHub Container Registry con el token automático de GitHub Actions.
3. Genera etiquetas para la imagen: el SHA completo del commit y `latest` para la rama principal.
4. Construye la imagen. En un Pull Request solo la construye; en un push a `main` también la publica.

La imagen publicada queda en `ghcr.io/PROGJUAN317/univalle-salud-bienestar`, etiquetada con el SHA del commit. `latest` identifica la versión más reciente de `main`.

## Concurrencia

Las ejecuciones de una misma rama de Pull Request se agrupan y una ejecución nueva puede cancelar la anterior. Las ejecuciones de `main` usan grupos únicos y no cancelan ejecuciones activas ni pendientes, para no interrumpir la publicación de la imagen.

## Controles de calidad y riesgos

| Control | Riesgo que ayuda a reducir | Estado actual |
|---|---|---|
| ESLint, regla `no-console` | Evita llamadas directas a `console` que podrían exponer datos sensibles en registros; se debe usar el logger configurado. | Se ejecuta en el job `test`. |
| Pruebas de reglas de negocio | Deben detectar conflictos entre citas activas del mismo profesional y el exceso de cupos de eventos. | **Brecha actual:** no hay pruebas automatizadas de esas reglas en `backend/tests`. La suite presente cubre la salud de la API y una ruta inexistente, no citas ni cupos. |

Las reglas de negocio y sus casos esperados están descritos en [`reglas-de-negocio.md`](./reglas-de-negocio.md). Cuando se implementen las reglas y sus pruebas, estas deben ejecutarse mediante `npm test` en CI.
