const { z } = require('zod');

const ID = /^[1-9]\d*$/;

// Filtros opcionales de GET /api/inscripciones. Llegan como texto en la URL; un parámetro
// repetido llega como lista y se rechaza. Los parámetros desconocidos se descartan.
const listarInscripcionesSchema = z.object({
  usuario_id: z.string({ error: 'El identificador de la persona no es válido.' })
    .regex(ID, { error: 'El identificador de la persona no es válido.' })
    .optional(),
  evento_id: z.string({ error: 'El identificador del evento no es válido.' })
    .regex(ID, { error: 'El identificador del evento no es válido.' })
    .optional(),
  estado: z.enum(['activa', 'cancelada'], { error: 'El estado debe ser activa o cancelada.' }).optional(),
});

// El id de la inscripción llega como texto en la URL: entero positivo, sin ceros a la izquierda.
const inscripcionIdSchema = z.object({
  id: z.string().regex(ID, { error: 'El identificador de la inscripción no es válido.' }),
});

module.exports = { listarInscripcionesSchema, inscripcionIdSchema };
