# Metodología ágil

Cómo trabaja el equipo de *Univalle Salud y Bienestar* (Desarrollo de Software II y Proyecto
Integrador I). Este documento describe la práctica que el repositorio evidencia y deja marcado con
**[CONFIRMAR]** lo que el equipo debe completar o corregir porque no queda registrado en el código
(tablero, fechas de iteración, reparto de roles).

## 1. Principios

1. **Entregas pequeñas y verificables.** Cada Pull Request tiene una sola intención y un tamaño
   revisable (lo exige la lista del autor en `.github/pull_request_template.md`).
2. **Nada llega a `main` sin revisión.** Todo cambio entra por rama y Pull Request revisado por otra
   persona del grupo; el CI debe estar en verde.
3. **Las decisiones quedan escritas.** Las decisiones de diseño con costo y beneficio se registran
   como ADR en `docs/decisiones/`, y los riesgos en `docs/riesgos.md`.
4. **Lo que se promete, se prueba.** Las reglas de negocio tienen pruebas de caso válido, rechazo y
   límite; el CI las ejecuta en cada PR.
5. **Documentar junto con el cambio.** El PR actualiza README, migraciones, `.env.example` y
   `docs/` cuando corresponde.

## 2. Roles

El producto tiene tres personas usuarias (paciente, profesional y administrador de Bienestar). Para
el equipo de desarrollo:

| Rol | Responsabilidad | Quién |
|---|---|---|
| Responsable de producto | Prioriza historias y acepta criterios de aceptación | **[CONFIRMAR]** |
| Equipo de desarrollo | Implementa, prueba y revisa los PR de otras personas | Las seis personas del equipo (ver `README.md`) |
| Docente / cliente | Valida entregas y sustentación | **[CONFIRMAR]** |

El trabajo se reparte por áreas que no se pisan entre sí. Por ejemplo, el frontend se dividió en
módulos por funcionalidad para que varias personas no editen el mismo archivo y las partes de citas
y de eventos puedan avanzar en paralelo (ver `docs/integracion-frontend.md`).

## 3. Flujo de trabajo

```
Historia (issue) → rama → commits → Pull Request → CI → revisión → squash a main → imagen Docker
```

| Paso | Detalle | Evidencia |
|---|---|---|
| 1. Historia | Se escribe como *"Como (rol) quiero… para…"* con **criterios de aceptación** y, si aplica, la regla de negocio relacionada | `.github/ISSUE_TEMPLATE/historia-de-usuario.md` |
| 2. Errores | Los fallos se reportan con pasos para reproducir, resultado esperado y evidencia sin datos sensibles | `.github/ISSUE_TEMPLATE/error.md` |
| 3. Tarea | La historia se divide en tareas pequeñas y numeradas (servicio, ruta, prueba, documentación); cada una es un PR | Historial: «tarea 5», «ruta 3», «D5a», «D7b» |
| 4. Rama y commits | Una rama por tarea; mensajes con prefijo convencional (`feat(...)`, `fix(...)`) | Historial de `main` |
| 5. Pull Request | Plantilla con *Problema, Cambios, Cómo comprobarlo, Pruebas y Qué debe mirar la persona revisora* | `.github/pull_request_template.md` |
| 6. CI | ESLint, migraciones en Postgres temporal, pruebas del backend y del frontend, compilación y construcción de la imagen | `.github/workflows/ci.yml`, `docs/ci-cd.md` |
| 7. Revisión | Otra persona del grupo revisa; el autor responde y corrige | Pestaña *Pull Requests* del repositorio |
| 8. Fusión | Squash a `main`; la imagen Docker se publica con el SHA del commit | `docs/ci-cd.md` |

### Definición de «hecho»

Una historia o tarea está hecha cuando:

- [ ] Cumple todos sus criterios de aceptación.
- [ ] Tiene pruebas (válido, rechazo y límite) y el CI está en verde.
- [ ] No hay secretos, cadenas de conexión ni datos reales de personas.
- [ ] La interfaz se revisó en etiquetas, contraste, teclado y vista móvil (si la toca).
- [ ] La documentación afectada está actualizada (README, `docs/api.md`, `docs/rubricas.md`, ADR).
- [ ] Otra persona revisó y aprobó el PR.

## 4. Iteraciones y ceremonias

El historial muestra entregas en bloques numerados (S1, S6 en los informes; D1 a D7c para la
conexión del frontend; tareas 1 a 10 para eventos e inscripciones).

| Ceremonia | Frecuencia | Qué se hace |
|---|---|---|
| Planeación de la iteración | **[CONFIRMAR]** (p. ej. semanal) | Se eligen historias y se parten en tareas |
| Seguimiento breve | **[CONFIRMAR]** | Qué se hizo, qué sigue, qué bloquea |
| Revisión de la iteración | **[CONFIRMAR]** | Se muestra lo terminado a docentes o cliente |
| Retrospectiva | **[CONFIRMAR]** | Qué mantener, qué cambiar; los acuerdos se anotan en la sección 6 |

## 5. Tablero y seguimiento

- **Tablero:** GitHub Projects del repositorio. **[CONFIRMAR]** enlace y columnas (propuesta:
  *Backlog → En progreso → En revisión → Hecho*).
- **Etiquetas:** `historia` y `error` (definidas en las plantillas de issues).
- **Requisitos del curso:** el estado frente a las rúbricas se mantiene en
  [`rubricas.md`](./rubricas.md) y se actualiza en cada PR relevante.
- **Riesgos:** [`riesgos.md`](./riesgos.md), con una decisión explicada para el riesgo prioritario.

## 6. Mejora continua

Acuerdos del equipo tras revisar el proceso (completar en cada retrospectiva):

| Fecha | Qué observamos | Acuerdo |
|---|---|---|
| **[CONFIRMAR]** | | |

Ajustes ya visibles en el repositorio:

- Los ADR se numeran de forma única y secuencial; un número duplicado (0014) se corrigió renumerando
  el más reciente a 0017.
- Las fuentes pasaron de Google Fonts a paquetes locales (ADR 0017) para poder aplicar una CSP estricta
  (ADR 0016).
- La plantilla de PR incluye una lista del autor para que lo básico (pruebas, secretos, tamaño,
  revisión) se verifique antes de pedir revisión.

## 7. Qué falta para dar este documento por completo

1. Enlazar el tablero de GitHub Projects y confirmar columnas.
2. Confirmar la cadencia de las iteraciones y registrar fechas.
3. Nombrar responsable de producto.
4. Anotar al menos una retrospectiva real en la sección 6.
