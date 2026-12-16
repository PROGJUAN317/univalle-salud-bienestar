const { z } = require('zod');
const { registroSchema } = require('./auth');

// Hasta 18 dígitos: así el identificador siempre cabe en el BIGINT de la base.
const usuarioIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d{0,17}$/, { error: 'El identificador del usuario no es válido.' }),
});

const buscarUsuariosSchema = z.object({
  documento: z
    .string({ error: 'Escribe el número de documento que quieres buscar.' })
    .trim()
    .refine(
      (valor) => registroSchema.shape.numero_documento.safeParse(valor).success,
      'Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.'
    ),
});

const cambiarRolSchema = z.object(
  {
    rol: z.enum(['paciente', 'profesional', 'administrador'], {
      error: 'Elige paciente, profesional o administrador como rol.',
    }),
  },
  { error: 'El cuerpo de la petición debe ser un objeto.' }
);

// Solo true o false: el texto "false" no se convierte, para no activar una cuenta por error.
const cambiarEstadoSchema = z.object(
  { activo: z.boolean({ error: 'Indica en activo si la cuenta queda activa (true) o inactiva (false).' }) },
  { error: 'El cuerpo de la petición debe ser un objeto.' }
);

module.exports = { usuarioIdSchema, buscarUsuariosSchema, cambiarRolSchema, cambiarEstadoSchema };
