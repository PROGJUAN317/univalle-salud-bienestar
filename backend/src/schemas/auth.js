const { z } = require('zod');

const tiposDocumento = ['CC', 'TI', 'CE', 'PA'];
const vinculos = ['estudiante', 'trabajador'];

function fechaBogotaActual() {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const fecha = {};

  for (const parte of partes) {
    if (parte.type !== 'literal') fecha[parte.type] = parte.value;
  }

  return `${fecha.year}-${fecha.month}-${fecha.day}`;
}

function esFechaCalendarioValida(fecha) {
  const fechaUtc = new Date(`${fecha}T00:00:00.000Z`);
  return Number.isFinite(fechaUtc.getTime()) && fechaUtc.toISOString().slice(0, 10) === fecha;
}

const contrasenaSchema = z
  .string({ error: 'Escribe una contraseña de al menos 8 caracteres.' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .refine((contrasena) => /\p{L}/u.test(contrasena), 'La contraseña debe incluir al menos una letra.')
  .refine((contrasena) => /\d/.test(contrasena), 'La contraseña debe incluir al menos un número.');

const registroSchema = z.object({
  tipo_documento: z.enum(tiposDocumento, {
    error: 'Elige CC, TI, CE o PA como tipo de documento.',
  }),
  numero_documento: z
    .string({ error: 'Escribe tu número de documento.' })
    .regex(/^[A-Za-z0-9]{4,20}$/, 'Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.'),
  nombre_completo: z
    .string({ error: 'Escribe tu nombre completo.' })
    .trim()
    .min(1, 'Escribe tu nombre completo.'),
  correo: z
    .string({ error: 'Escribe tu correo institucional.' })
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Escribe un correo electrónico válido.')
    .refine(
      (correo) => correo.toLowerCase().endsWith('@correounivalle.edu.co'),
      'Usa un correo que termine en @correounivalle.edu.co.'
    ),
  fecha_nacimiento: z
    .string({ error: 'Escribe tu fecha de nacimiento con formato AAAA-MM-DD.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe la fecha con el formato AAAA-MM-DD.')
    .refine(esFechaCalendarioValida, 'Escribe una fecha de nacimiento existente.')
    .refine(
      (fecha) => fecha <= fechaBogotaActual(),
      'La fecha de nacimiento no puede ser futura.'
    ),
  vinculo: z.enum(vinculos, {
    error: 'Elige estudiante o trabajador como vínculo.',
  }),
  contrasena: contrasenaSchema,
});

const cambioContrasenaSchema = z.object({
  contrasena_actual: z
    .string({ error: 'Escribe tu contraseña actual.' })
    .min(1, 'Escribe tu contraseña actual.'),
  contrasena_nueva: contrasenaSchema,
});

const loginSchema = z.object({
  tipo_documento: z.enum(tiposDocumento, {
    error: 'Elige CC, TI, CE o PA como tipo de documento.',
  }),
  numero_documento: z
    .string({ error: 'Escribe tu número de documento.' })
    .regex(/^[A-Za-z0-9]{4,20}$/, 'Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.'),
  contrasena: z.string({ error: 'Escribe tu contraseña.' }).min(1, 'Escribe tu contraseña.'),
});

module.exports = { cambioContrasenaSchema, loginSchema, registroSchema };
