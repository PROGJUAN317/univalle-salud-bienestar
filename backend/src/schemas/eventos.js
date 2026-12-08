const { z } = require('zod');

// El id llega como texto en la URL: entero positivo, sin ceros a la izquierda ni signos.
const eventoIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, { error: 'El identificador del evento no es válido.' }),
});

module.exports = { eventoIdSchema };
