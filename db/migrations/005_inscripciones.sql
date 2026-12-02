-- 005_inscripciones.sql
-- Inscripciones de las personas a los eventos de Bienestar Universitario.
--
-- Decisiones (ver docs/modelo-de-datos.md):
--  * Regla 4: una persona tiene como máximo una inscripción activa por evento.
--    El índice es parcial para permitir cancelar y volver a inscribirse.
--  * Una inscripción se cancela, no se borra.
--  * La regla 3 (cupos) no se puede expresar con un CHECK: la garantiza el
--    servicio con una transacción que bloquea la fila del evento.

CREATE TABLE inscripciones (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evento_id        BIGINT      NOT NULL REFERENCES eventos(id),
  usuario_id       BIGINT      NOT NULL REFERENCES usuarios(id),
  estado           TEXT        NOT NULL DEFAULT 'activa',
  origen           TEXT        NOT NULL,
  inscrita_por_id  BIGINT      NOT NULL REFERENCES usuarios(id),
  cancelada_por_id BIGINT      REFERENCES usuarios(id),
  cancelada_en     TIMESTAMPTZ,
  creada_en        TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT inscripciones_estado_valido
    CHECK (estado IN ('activa', 'cancelada')),
  CONSTRAINT inscripciones_origen_valido
    CHECK (origen IN ('autogestion', 'administrativa')),
  CONSTRAINT inscripciones_cancelacion_coherente
    CHECK (
      (estado <> 'cancelada' OR (cancelada_por_id IS NOT NULL AND cancelada_en IS NOT NULL))
      AND (estado <> 'activa' OR (cancelada_por_id IS NULL AND cancelada_en IS NULL))
    ),
  CONSTRAINT inscripciones_autogestion_propia
    CHECK (origen <> 'autogestion' OR inscrita_por_id = usuario_id)
);

-- Regla 4: solo cuentan las inscripciones activas.
CREATE UNIQUE INDEX inscripciones_activa_unica
  ON inscripciones (evento_id, usuario_id)
  WHERE estado = 'activa';

COMMENT ON COLUMN inscripciones.usuario_id IS 'Titular: la persona inscrita.';
COMMENT ON COLUMN inscripciones.estado IS 'Se cancela la inscripción en lugar de borrarla, para conservar el historial.';
COMMENT ON COLUMN inscripciones.origen IS 'autogestion: la hizo el titular. administrativa: la hizo la administración.';
COMMENT ON COLUMN inscripciones.inscrita_por_id IS 'Quién ejecutó la inscripción.';
COMMENT ON COLUMN inscripciones.cancelada_por_id IS 'Quién canceló. Vacía mientras está activa.';
COMMENT ON COLUMN inscripciones.cancelada_en IS 'Cuándo se canceló. Vacía mientras está activa.';
