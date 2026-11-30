-- 001_usuarios.sql
-- Personas que usan la plataforma: pacientes (estudiantes o trabajadores),
-- profesionales de salud y administradores de Bienestar.
--
-- Decisiones (ver docs/modelo-de-datos.md):
--  * La persona se identifica con tipo + número de documento (así inicia sesión).
--  * La contraseña se guarda SOLO como hash (bcrypt), nunca en texto.
--  * El dominio del correo institucional se valida en la aplicación (Zod), no aquí,
--    para poder cambiarlo sin una migración nueva. Aquí solo se garantiza forma y unicidad.

CREATE TABLE usuarios (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tipo_documento   TEXT        NOT NULL,
  numero_documento TEXT        NOT NULL,
  nombre_completo  TEXT        NOT NULL,
  fecha_nacimiento DATE        NOT NULL,
  correo           TEXT        NOT NULL,
  contrasena_hash  TEXT        NOT NULL,
  debe_cambiar_contrasena BOOLEAN NOT NULL DEFAULT FALSE,
  rol              TEXT        NOT NULL DEFAULT 'paciente',
  vinculo          TEXT        NOT NULL,
  activo           BOOLEAN     NOT NULL DEFAULT TRUE,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT usuarios_tipo_documento_valido
    CHECK (tipo_documento IN ('CC', 'TI', 'CE', 'PA')),
  CONSTRAINT usuarios_numero_documento_formato
    CHECK (numero_documento ~ '^[A-Za-z0-9]{4,20}$'),
  CONSTRAINT usuarios_nombre_no_vacio
    CHECK (length(btrim(nombre_completo)) > 0),
  CONSTRAINT usuarios_fecha_nacimiento_no_futura
    CHECK (fecha_nacimiento <= (now() AT TIME ZONE 'America/Bogota')::date),
  CONSTRAINT usuarios_correo_formato
    CHECK (correo ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  CONSTRAINT usuarios_rol_valido
    CHECK (rol IN ('paciente', 'profesional', 'administrador')),
  CONSTRAINT usuarios_vinculo_valido
    CHECK (vinculo IN ('estudiante', 'trabajador')),
  CONSTRAINT usuarios_documento_unico
    UNIQUE (tipo_documento, numero_documento)
);

-- Un correo no puede repetirse, sin importar mayúsculas o minúsculas.
CREATE UNIQUE INDEX usuarios_correo_unico ON usuarios (lower(correo));

COMMENT ON COLUMN usuarios.contrasena_hash IS 'Hash bcrypt. Nunca la contraseña en texto.';
COMMENT ON COLUMN usuarios.vinculo IS 'Vinculo obligatorio para todos los roles: estudiante o trabajador.';
COMMENT ON COLUMN usuarios.activo IS 'Se desactiva la cuenta en lugar de borrarla, para conservar el historial de citas.';
