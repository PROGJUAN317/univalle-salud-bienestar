-- 004_eventos.sql
-- Eventos de Bienestar Universitario a los que se inscriben las personas.
--
-- Decisiones (ver docs/modelo-de-datos.md):
--  * La fecha futura se valida en el servicio, no aquí: los eventos pasados
--    deben poder existir en la tabla para conservar el historial.
--  * Un evento se cancela, no se borra.
--  * La base solo garantiza que quien crea el evento existe; que tenga permiso
--    para crearlo se valida en la aplicación.

CREATE TABLE eventos (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre        TEXT        NOT NULL,
  descripcion   TEXT,
  fecha_hora    TIMESTAMPTZ NOT NULL,
  cupos         INTEGER     NOT NULL,
  estado        TEXT        NOT NULL DEFAULT 'activo',
  creado_por_id BIGINT      NOT NULL REFERENCES usuarios(id),
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT eventos_nombre_no_vacio
    CHECK (length(btrim(nombre)) > 0),
  CONSTRAINT eventos_cupos_positivos
    CHECK (cupos > 0),
  CONSTRAINT eventos_estado_valido
    CHECK (estado IN ('activo', 'cancelado'))
);

COMMENT ON COLUMN eventos.descripcion IS 'Texto opcional con detalles del evento.';
COMMENT ON COLUMN eventos.fecha_hora IS 'Momento del evento. La fecha futura se valida en el servicio.';
COMMENT ON COLUMN eventos.cupos IS 'Total de cupos del evento, no los cupos disponibles.';
COMMENT ON COLUMN eventos.estado IS 'Se cancela el evento en lugar de borrarlo, para conservar el historial.';
COMMENT ON COLUMN eventos.creado_por_id IS 'Persona que creó el evento.';
