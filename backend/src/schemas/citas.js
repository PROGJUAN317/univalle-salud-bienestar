const { z } = require('zod');

const identificadorSchema = z.union([
  z.string().regex(/^[1-9]\d*$/, 'El identificador no es válido.'),
  z.number().int().positive().safe(),
]);

const fechaHoraIsoSchema = z.iso.datetime({ offset: true });

const crearCitaSchema = z.object({
  profesional_id: identificadorSchema,
  inicio: fechaHoraIsoSchema,
  motivo: z.string().max(500, 'El motivo no puede superar 500 caracteres.').optional(),
  titular_id: z.unknown().optional(),
});

const citaIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, 'El identificador de la cita no es válido.'),
});

module.exports = { crearCitaSchema, citaIdSchema };
