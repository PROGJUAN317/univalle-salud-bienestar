const { z } = require('zod');
const { registroSchema } = require('./auth');

const crearProfesionalSchema = registroSchema
  .pick({
    tipo_documento: true,
    numero_documento: true,
    nombre_completo: true,
    correo: true,
    fecha_nacimiento: true,
  })
  .extend({
    especialidad: z.enum(['psicologia', 'odontologia'], {
      error: 'Elige psicología u odontología como especialidad.',
    }),
  });

module.exports = { crearProfesionalSchema };
