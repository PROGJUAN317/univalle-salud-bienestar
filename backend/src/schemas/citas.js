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

const filtrosCitasSchema = z.object({
  desde: fechaHoraIsoSchema.optional(),
  hasta: fechaHoraIsoSchema.optional(),
}).superRefine(({ desde, hasta }, contexto) => {
  if (desde && hasta && Date.parse(desde) > Date.parse(hasta)) {
    contexto.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'La fecha hasta debe ser igual o posterior a desde.',
    });
  }
});

module.exports = {
  crearCitaSchema,
  citaIdSchema,
  filtrosCitasSchema,
};
