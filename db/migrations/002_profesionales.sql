-- 002_profesionales.sql
-- (aquí va qué guarda la tabla y la lista de decisiones, escrita por ti)

CREATE TABLE profesionales (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id    BIGINT      NOT NULL,
  especialidad  TEXT        NOT NULL,
  activo        BOOLEAN     NOT NULL DEFAULT TRUE,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT profesionales_usuario_fk
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT profesionales_usuario_unico
    UNIQUE (usuario_id),
  CONSTRAINT profesionales_especialidad_valida
    CHECK (especialidad IN ('psicologia', 'odontologia'))
);

COMMENT ON COLUMN profesionales.usuario_id IS 'Usuario que es este profesional. Que su rol sea profesional lo valida el servicio, no la base.';
COMMENT ON COLUMN profesionales.especialidad IS 'psicologia u odontologia, sin tildes.';
COMMENT ON COLUMN profesionales.activo IS 'Se desactiva al profesional en lugar de borrarlo, para conservar el historial de citas. agendarCita comprueba que esté activo.';