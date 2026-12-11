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

// Edición parcial: los mismos tipos que al crear, pero todos opcionales. descripcion admite null
// para borrarla. Que llegue al menos un campo y las reglas de negocio las revisa el servicio.
const editarEventoSchema = z.object(
  {
    nombre: z.string({ error: MENSAJES.nombre }).optional(),
    descripcion: z.string({ error: 'La descripción debe ser texto.' }).nullable().optional(),
    fecha_hora: z.string({ error: MENSAJES.fechaInvalida }).optional(),
    cupos: z.preprocess(cuposDesdeTexto, z.number({ error: MENSAJES.cupos }).optional()),
  },
  { error: 'El cuerpo de la petición debe ser un objeto.' }
);

// titular_id es opcional y se pasa sin revisar a resolverTitular, que lo valida con sus
// propios mensajes (400 TITULAR_INVALIDO, 403 TITULAR_NO_PERMITIDO). Aquí solo se exige
// que el cuerpo sea un objeto; los demás campos (usuario_id, origen…) se descartan.
const inscribirseSchema = z.object(
  { titular_id: z.unknown().optional() },
  { error: 'El cuerpo de la petición debe ser un objeto.' }
);

module.exports = { eventoIdSchema, crearEventoSchema, editarEventoSchema, inscribirseSchema };
