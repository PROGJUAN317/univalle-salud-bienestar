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

const reprogramarCitaSchema = z.object({
  inicio: fechaHoraIsoSchema,
  motivo: z.string().max(500, 'El motivo no puede superar 500 caracteres.').optional(),
});

const cancelarCitaSchema = z.object({
  motivo: z.string()
    .trim()
    .min(1, 'Escribe un motivo de cancelación.')
    .max(500, 'El motivo no puede superar 500 caracteres.'),
});

const filtrosCitasSchema = z.object({
  desde: fechaHoraIsoSchema.optional(),
  hasta: fechaHoraIsoSchema.optional(),
  limite: z.coerce.number().int().min(1).max(100).default(50),
  pagina: z.coerce.number().int().min(1).default(1),
}).superRefine(({ desde, hasta }, contexto) => {
  if (desde && hasta && Date.parse(desde) > Date.parse(hasta)) {
    contexto.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'La fecha hasta debe ser igual o posterior a desde.',
    });
  }
});

const filtrosCronogramaSchema = z.object({
  desde: z.iso.date().optional(),
  hasta: z.iso.date().optional(),
}).superRefine(({ desde, hasta }, contexto) => {
  if (Boolean(desde) !== Boolean(hasta)) {
    contexto.addIssue({
      code: 'custom',
      path: [desde ? 'hasta' : 'desde'],
      message: 'Indica desde y hasta juntos, o ninguno de los dos.',
    });
    return;
  }

  if (!desde || !hasta) return;

  const dias = (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`))
    / (24 * 60 * 60 * 1000);
  if (dias < 0) {
    contexto.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'La fecha hasta debe ser igual o posterior a desde.',
    });
  } else if (dias >= 31) {
    contexto.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'El rango del cronograma no puede superar 31 días.',
    });
  }
});

module.exports = {
  crearCitaSchema,
  citaIdSchema,
  reprogramarCitaSchema,
  cancelarCitaSchema,
  filtrosCitasSchema,
  filtrosCronogramaSchema,
};
