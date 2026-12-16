-- 006_auditoria.sql
-- Bitácora mínima: quién hizo qué, sobre quién y cuándo. Solo admite inserciones.
--
-- Decisiones (ver docs/decisiones/0019-bitacora-y-metricas.md):
--  * No guarda datos personales, contraseñas ni el motivo de las citas: solo identificadores.
--  * Se escribe en la misma transacción que la operación: se guardan las dos o ninguna.
--  * Los identificadores no son llaves foráneas: el registro no bloquea filas de usuarios ni
--    depende de que sigan existiendo.

CREATE TABLE auditoria (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ocurrido_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id    BIGINT      NOT NULL,
  titular_id  BIGINT,
  accion      TEXT        NOT NULL,
  entidad     TEXT        NOT NULL,
  entidad_id  BIGINT      NOT NULL,
  origen      TEXT        NOT NULL,

  CONSTRAINT auditoria_accion_formato
    CHECK (accion ~ '^[a-z_]+\.[a-z_]+$'),
  CONSTRAINT auditoria_entidad_de_la_accion
    CHECK (entidad = split_part(accion, '.', 1)),
  CONSTRAINT auditoria_origen_valido
    CHECK (origen IN ('autogestion', 'administrativa'))
);

CREATE INDEX auditoria_recientes ON auditoria (ocurrido_en DESC, id DESC);

CREATE FUNCTION auditoria_impedir_cambios() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora solo admite inserciones.';
END;
$$;

CREATE TRIGGER auditoria_solo_insercion
  BEFORE UPDATE OR DELETE OR TRUNCATE ON auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION auditoria_impedir_cambios();

COMMENT ON COLUMN auditoria.actor_id IS 'Persona que ejecutó la acción.';
COMMENT ON COLUMN auditoria.titular_id IS 'Persona afectada por la acción, si la hay.';
COMMENT ON COLUMN auditoria.accion IS 'entidad.verbo, por ejemplo usuario.cambiar_rol. La lista cerrada está en el repositorio.';
