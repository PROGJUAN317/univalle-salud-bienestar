CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Citas de pacientes con profesionales de salud.
--
-- Decisiones:
--  * La duración de cada cita es fija: exactamente 1 hora.
--  * btree_gist permite excluir cruces de horario por profesional en la base.
--  * El horario de atención (10:00 a 19:00, lunes a sábado) se valida en el servicio.
--  * Las citas canceladas se conservan; no se borra la fila.

CREATE TABLE citas (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  paciente_id        BIGINT      NOT NULL,
  profesional_id     BIGINT      NOT NULL,
  inicio             TIMESTAMPTZ NOT NULL,
  fin                TIMESTAMPTZ NOT NULL,
  motivo             TEXT,
  estado             TEXT        NOT NULL DEFAULT 'activa',
  origen             TEXT        NOT NULL,
  creada_por_id      BIGINT      NOT NULL,
  cancelada_por_id   BIGINT,
  cancelada_en       TIMESTAMPTZ,
  motivo_cancelacion TEXT,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT citas_paciente_fk
    FOREIGN KEY (paciente_id) REFERENCES usuarios (id),
  CONSTRAINT citas_profesional_fk
    FOREIGN KEY (profesional_id) REFERENCES profesionales (id),
  CONSTRAINT citas_creada_por_fk
    FOREIGN KEY (creada_por_id) REFERENCES usuarios (id),
  CONSTRAINT citas_cancelada_por_fk
    FOREIGN KEY (cancelada_por_id) REFERENCES usuarios (id),
  CONSTRAINT citas_fin_posterior_inicio
    CHECK (fin > inicio),
  CONSTRAINT citas_duracion_una_hora
    CHECK (fin = inicio + interval '1 hour'),
  CONSTRAINT citas_motivo_longitud_maxima
    CHECK (length(motivo) <= 500),
  CONSTRAINT citas_estado_valido
    CHECK (estado IN ('activa', 'cancelada')),
  CONSTRAINT citas_origen_valido
    CHECK (origen IN ('autogestion', 'administrativa')),
  CONSTRAINT citas_cancelacion_completa
    CHECK (
      estado <> 'cancelada'
      OR (
        cancelada_por_id IS NOT NULL
        AND cancelada_en IS NOT NULL
        AND motivo_cancelacion IS NOT NULL
      )
    ),
  CONSTRAINT citas_cancelacion_vacia_activa
    CHECK (
      estado <> 'activa'
      OR (
        cancelada_por_id IS NULL
        AND cancelada_en IS NULL
        AND motivo_cancelacion IS NULL
      )
    ),
  CONSTRAINT citas_autogestion_paciente
    CHECK (origen <> 'autogestion' OR creada_por_id = paciente_id),
  CONSTRAINT citas_sin_cruce
    EXCLUDE USING gist (
      profesional_id WITH =,
      tstzrange(inicio, fin, '[)') WITH &&
    )
    WHERE (estado = 'activa')
);

COMMENT ON COLUMN citas.estado IS 'Activa ocupa el horario; cancelada conserva el registro sin bloquearlo.';
COMMENT ON COLUMN citas.origen IS 'Indica si la cita se creó por autogestión o de forma administrativa.';
COMMENT ON COLUMN citas.creada_por_id IS 'Usuario que ejecutó la acción; puede ser un administrativo.';
COMMENT ON COLUMN citas.cancelada_por_id IS 'Usuario que ejecutó la cancelación, si la cita fue cancelada.';
COMMENT ON CONSTRAINT citas_sin_cruce ON citas IS 'Impide cruces de citas activas para un profesional; los intervalos incluyen el inicio y excluyen el fin.';
