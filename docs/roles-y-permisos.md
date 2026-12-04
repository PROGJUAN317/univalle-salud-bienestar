# Roles, permisos y titularidad

## Conceptos

- **Rol:** clasifica a la persona usuaria y define las acciones que puede intentar realizar. El
  sistema tiene exactamente tres roles: `paciente`, `profesional` y `administrador`.
- **Permiso:** autoriza una acción general, como consultar citas o gestionar eventos. La función
  pura `puede(rol, accion)` consulta la matriz de este documento y deniega por defecto los roles o
  acciones desconocidos.
- **Titularidad:** determina a quién pertenecen los datos concretos de una cita o inscripción. Tener
  permiso para una acción no autoriza a consultar ni modificar los datos de cualquier persona.

La autorización completa se resolverá en dos capas:

1. `puede(rol, accion)` verifica si el rol permite la acción general. Esta capa se implementa en
   `backend/src/services/permisos.js`.
2. `puedeSobre(usuario, accion, recurso)` verificará si la persona puede realizar la acción sobre
   ese recurso según su titularidad. Esta segunda capa no forma parte del PR 5a.

El middleware `autorizar(accion)` se monta después de `autenticar` y aplica la primera capa usando
el rol vigente de `req.usuario`. Si falta la persona autenticada, responde 401. Si la acción no está
configurada o el rol no tiene el permiso, responde 403.

## Matriz de permisos por acción

| Acción | Paciente | Profesional | Administrador |
|---|:---:|:---:|:---:|
| `citas:consultar` | Sí | Sí | Sí |
| `citas:agendar` | Sí | Sí | Sí |
| `citas:reprogramar` | Sí | Sí | Sí |
| `citas:cancelar` | Sí | Sí | Sí |
| `eventos:consultar` | Sí | Sí | Sí |
| `eventos:inscribirse` | Sí | Sí | Sí |
| `inscripciones:consultar` | Sí | Sí | Sí |
| `inscripciones:cancelar` | Sí | Sí | Sí |
| `perfil:propio` | Sí | Sí | Sí |
| `profesionales:consultar` | Sí | Sí | Sí |
| `citas:cronograma` | No | Sí | Sí |
| `eventos:gestionar` | No | No | Sí |
| `profesionales:gestionar` | No | No | Sí |
| `usuarios:buscar` | No | No | Sí |
| `usuarios:gestionar` | No | No | Sí |
| `auditoria:consultar` | No | No | Sí |
| `metricas:consultar` | No | No | Sí |

## Límites de la matriz

- Los permisos comunes permiten intentar la operación, pero no conceden acceso general a datos de
  otras personas.
- El rol `administrador` no convierte a la persona en paciente ni le otorga titularidad sobre citas
  o inscripciones de terceros. La representación administrativa debe comprobarse mediante
  titularidad y guardar quién ejecutó la operación.
- Los permisos de citas o inscripciones no sustituyen las reglas de negocio, la validación del
  recurso ni los controles de titularidad.
- El permiso `perfil:propio` se refiere al perfil de la persona autenticada, no a perfiles ajenos.
- Toda acción que no aparezca en la matriz se deniega por defecto.
