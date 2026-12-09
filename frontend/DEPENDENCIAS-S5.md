# Dependencias pendientes de S5

Las pantallas de esta entrega no simulan operaciones ni muestran datos inventados.

- **Perfil:** consulta los datos entregados por `GET /api/auth/yo`. El cambio de contraseña usa
  `PATCH /api/auth/contrasena`. Los datos personales son de solo lectura porque no existe una ruta
  para modificarlos.
- **Mis inscripciones:** el backend permite crear una inscripción, pero no ofrece una ruta para
  consultar las inscripciones de la persona autenticada ni para cancelarlas.
- **Gestión de usuarios:** no existen rutas para buscar, listar o desactivar cuentas. La interfaz
  informa esta limitación y no ofrece acciones simuladas. El modelo del proyecto establece que las
  cuentas se desactivan en vez de eliminarse.
- **Bitácora:** hay un permiso de auditoría definido, pero no se encontró una ruta ni un servicio
  backend para consultar los registros.

Para completar las tres últimas funciones se requiere primero que el backend exponga operaciones
protegidas y sus formatos de respuesta. El frontend podrá conectarse a esas rutas después, sin
cambiar los permisos ni asumir el contenido de los datos.
