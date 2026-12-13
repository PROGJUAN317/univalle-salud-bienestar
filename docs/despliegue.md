# Despliegue

Guía para publicar la aplicación por primera vez y para actualizarla. La imagen Docker ya se publica
sola en `ghcr.io/progjuan317/univalle-salud-bienestar` al fusionar en `main` ([CI/CD](./ci-cd.md)).
Cada paso con cuentas o contraseñas lo hace una persona del equipo.

## Dónde publicar

Propuesta: **Render (plan gratuito) con Neon**. Precios consultados el 2026-12-12 en las páginas
oficiales; conviene revisarlos antes de crear la cuenta.

| Opción | Beneficio | Costo o límite |
|---|---|---|
| **Render gratuito** | 0 USD. Despliega la imagen de GHCR por su SHA, la misma que probó el CI | Se duerme tras 15 minutos sin visitas y tarda cerca de un minuto en despertar. Sin consola |
| Render de pago | No se duerme | 7 USD al mes |
| Railway gratuito | 0 USD y sin tarjeta; incluye 5 USD de uso al mes | Se duerme tras 5 a 10 minutos sin tráfico; si el uso se agota, el servicio se detiene |
| Koyeb gratuito | 0 USD, un servicio web | Pide tarjeta, con una retención temporal de 29 USD |
| Fly.io | Desde 2,19 USD al mes sin dormirse | Pide tarjeta y se maneja desde su propia consola |

**Por qué Render.** Cuesta 0 USD, recibe la imagen ya construida y cubre la sustentación.
**Qué se pierde.** La primera visita tras una pausa es lenta (riesgo R2): hay que abrir el sitio unos
minutos antes de la demostración, o pagar un mes del plan de 7 USD.

## Variables del servicio

| Variable | Valor |
|---|---|
| `DATABASE_URL` | Cadena de conexión de la rama principal de Neon |
| `JWT_SECRET` | Clave nueva de al menos 32 caracteres, distinta de la de desarrollo |
| `TRUST_PROXY_HOPS` | Empieza en `1` y se ajusta en el paso 5 |

`PORT` la pone Render y `NODE_ENV=production` ya viene en la imagen: no se configuran. Para generar
`JWT_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Primera publicación

Los pasos 2 y 3 se corren desde un computador con Docker, porque el plan gratuito de Render no tiene
consola. `docker run` no lee el archivo `.env`: solo usa la base que se escribe aquí.

### 1. Base de producción

Se usa el proyecto de Neon que ya existe: la **rama principal** es producción y la rama de pruebas
queda para desarrollar.

| | Rama de Neon | Dónde va su cadena de conexión |
|---|---|---|
| Producción | Principal (marcada como *default*) | Variables de Render |
| Desarrollo | Pruebas | Archivo `.env` de cada persona, que no se sube |

**Beneficio.** Un solo proyecto, y cada migración se prueba primero en la rama de pruebas.
**Costo.** Las dos ramas comparten las horas de cómputo gratuitas. Además, una rama nueva copia los
datos de la principal, incluidos los de personas reales.
**Alternativa.** Un proyecto aparte separa todo, pero hay que administrar dos.

El `.env` **no** debe apuntar a la rama principal: `npm run migrate`, `npm run seed` y las pruebas
usan esa cadena y cambiarían producción.

Antes de publicar, en el *SQL Editor* de Neon, con la **rama principal** seleccionada:

```sql
SELECT to_regclass('public.usuarios') IS NOT NULL AS hay_tablas;
```

Si responde `false`, la rama está vacía: seguir con el paso 2. Si responde `true`:

```sql
SELECT
  (SELECT string_agg(left(nombre, 3), ', ' ORDER BY nombre) FROM schema_migrations) AS migraciones,
  (SELECT count(*) FROM usuarios) AS cuentas,
  (SELECT count(*) FROM usuarios WHERE correo LIKE '%.demo@correounivalle.edu.co' AND activo) AS demo_activas,
  (SELECT count(*) FROM usuarios WHERE rol = 'administrador' AND activo
     AND correo NOT LIKE '%.demo@correounivalle.edu.co') AS administradores_reales;
```

- **`demo_activas` mayor que 0:** la contraseña de esas cuentas es pública en este repositorio. Hay que
  desactivarlas antes de publicar. Sus citas y eventos se conservan:

  ```sql
  UPDATE usuarios
  SET activo = false, rol = CASE WHEN rol = 'administrador' THEN 'paciente' ELSE rol END
  WHERE correo LIKE '%.demo@correounivalle.edu.co';
  ```

- **`administradores_reales` mayor que 0:** saltar el paso 3 y entrar con esa cuenta.
- **Migraciones incompletas:** el paso 2 aplica solo las que faltan.

### 2. Crear el esquema

Elegir el SHA completo de un commit de `main` con el CI en verde. La etiqueta lleva el prefijo `sha-`:

```powershell
$imagen = "ghcr.io/progjuan317/univalle-salud-bienestar:sha-SHA_COMPLETO"
```

```powershell
$env:DATABASE_URL = Read-Host "Cadena de conexión de producción"
```

```powershell
docker run --rm -e DATABASE_URL $imagen node backend/scripts/migrate.js
```

Debe terminar con `Migraciones al día.` Los datos de ejemplo **no** se cargan en producción.

### 3. Crear el primer administrador

Con datos de una persona real del equipo. Son las mismas reglas del registro
([autenticación](./autenticacion.md)).

```powershell
& {
  $env:PRIMER_ADMIN_TIPO_DOCUMENTO = Read-Host "Tipo de documento (CC, TI, CE o PA)"
  $env:PRIMER_ADMIN_NUMERO_DOCUMENTO = Read-Host "Número de documento"
  $env:PRIMER_ADMIN_NOMBRE_COMPLETO = Read-Host "Nombre completo"
  $env:PRIMER_ADMIN_CORREO = Read-Host "Correo institucional"
  $env:PRIMER_ADMIN_FECHA_NACIMIENTO = Read-Host "Fecha de nacimiento (AAAA-MM-DD)"
  $clave = Read-Host "Contraseña temporal" -AsSecureString
  $env:PRIMER_ADMIN_CONTRASENA = [Net.NetworkCredential]::new("", $clave).Password
}
```

```powershell
docker run --rm -e DATABASE_URL -e PRIMER_ADMIN_TIPO_DOCUMENTO -e PRIMER_ADMIN_NUMERO_DOCUMENTO -e PRIMER_ADMIN_NOMBRE_COMPLETO -e PRIMER_ADMIN_CORREO -e PRIMER_ADMIN_FECHA_NACIMIENTO -e PRIMER_ADMIN_CONTRASENA $imagen node backend/scripts/crear-primer-admin.js
```

Responde `Administrador creado`. Si ya hay uno, se niega. Al final, borrar los datos de la terminal:

```powershell
Remove-Item Env:DATABASE_URL, Env:PRIMER_ADMIN_*
```

### 4. Crear el servicio en Render

1. *New > Web Service > Existing Image*, con la misma imagen y el mismo SHA del paso 2.
2. Plan *Free* y las tres variables de la tabla.
3. Dejar vacío *Health Check Path*. Render comprobará solo que el puerto responda. Con `/api/salud`,
   sus revisiones cada pocos segundos gastarían el límite de 300 solicitudes y no dejarían
   suspender a Neon.

### 5. Ajustar `TRUST_PROXY_HOPS`

Indica cuántos proxies hay delante de la aplicación. Si es muy bajo, todas las personas comparten el
mismo límite de solicitudes y el sitio responde 429. Si es muy alto, cualquiera lo evade con una
cabecera falsa. Render no publica el número, así que se mide:

```powershell
1..3 | ForEach-Object { curl.exe -s -o NUL -D - -H "X-Forwarded-For: 198.51.100.$_" https://TU-SERVICIO.onrender.com/ | Select-String "ratelimit-remaining" }
```

- Si el número **baja** en cada línea, la cabecera falsa no sirvió: subir el valor en 1 y repetir.
- Si se **repite 299**, la cabecera falsa funcionó: el valor correcto es el anterior.
- Si con 5 sigue bajando, dejar 5 y comprobar que otra red (datos del celular) tenga su propio conteo.

### 6. Comprobar

1. `/api/salud` responde 200 con `"base_de_datos":"conectada"`.
2. El administrador entra, cambia su contraseña y crea a los profesionales en *Profesionales*. La
   contraseña temporal de cada uno se muestra una sola vez.
3. Una cuenta de paciente agenda una cita y el cambio aparece en *Bitácora*.

## Actualizar

Render no cambia de versión solo. Por cada versión:

1. Esperar a que el CI de `main` termine.
2. Si hay archivos nuevos en `db/migrations/`, correr el paso 2 con el SHA nuevo **antes** de publicar.
3. Cambiar el SHA de la imagen en *Settings* y desplegar.

**Volver atrás:** poner el SHA anterior. Las migraciones no se deshacen: una versión vieja debe
funcionar con el esquema nuevo.

## Datos de ejemplo en Docker

Solo para una base **local**. La imagen usa `NODE_ENV=production` y se niega a sembrar; se cambia solo
para ese comando:

```powershell
docker compose run --rm -e NODE_ENV=development app node backend/scripts/migrate.js --seed
```

Fuera de Docker, `npm run migrate` y `npm run seed` usan el `DATABASE_URL` del archivo `.env`. Si ahí
está Neon, **el cambio se aplica en Neon**. Para usar la base local, escribirla antes en la misma
terminal:

```powershell
$env:DATABASE_URL = "postgres://postgres:postgres@localhost:5432/univalle"
```
