const { z } = require('zod');
const { MENSAJES } = require('../services/eventos');

// El id llega como texto en la URL: entero positivo, sin ceros a la izquierda ni signos.
const eventoIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, { error: 'El identificador del evento no es válido.' }),
});

// Un formulario puede enviar los cupos como texto ("20"): se convierten a número aquí.
// Lo demás que no sea un entero se deja pasar tal cual para que z.number lo rechace.
const cuposDesdeTexto = (valor) => (typeof valor === 'string' && /^\s*\d+\s*$/.test(valor) ? Number(valor) : valor);

// Aquí solo se revisan los tipos. Las reglas de negocio (nombre no vacío, cupos mayores
// que 0, fecha futura) las aplica el servicio, con los mismos mensajes.
// Los campos que no están aquí (creado_por_id, estado, id) se descartan.
const crearEventoSchema = z.object({
  nombre: z.string({ error: MENSAJES.nombre }),
  descripcion: z.string({ error: 'La descripción debe ser texto.' }).nullish(),
  fecha_hora: z.string({ error: MENSAJES.fechaInvalida }),
  cupos: z.preprocess(cuposDesdeTexto, z.number({ error: MENSAJES.cupos })),
});

module.exports = { eventoIdSchema, crearEventoSchema };
