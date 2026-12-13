const { z } = require('zod');
const { ACCIONES } = require('../repositories/auditoria');

const fecha = (campo) =>
  z.iso.date({ error: `Escribe la fecha ${campo} con el formato AAAA-MM-DD.` }).optional();

const filtrosAuditoriaSchema = z.object({
  accion: z.enum(ACCIONES, { error: `Elige una acción válida: ${ACCIONES.join(', ')}.` }).optional(),
  desde: fecha('desde'),
  hasta: fecha('hasta'),
  pagina: z.coerce.number({ error: 'La página debe ser un número entero.' })
    .int('La página debe ser un número entero.')
    .min(1, 'La página debe ser 1 o mayor.')
    .max(1000000, 'La página es demasiado grande.')
    .default(1),
  limite: z.coerce.number({ error: 'El límite debe ser un número entero.' })
    .int('El límite debe ser un número entero.')
    .min(1, 'El límite debe estar entre 1 y 100.')
    .max(100, 'El límite debe estar entre 1 y 100.')
    .default(50),
}).refine(({ desde, hasta }) => !desde || !hasta || desde <= hasta, {
  path: ['hasta'],
  error: 'La fecha hasta debe ser igual o posterior a desde.',
});

module.exports = { filtrosAuditoriaSchema };
