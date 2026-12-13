const { Writable } = require('node:stream');
const { crearLogger } = require('../../src/config/logger');

describe('logger', () => {
  test('redacta la contraseña temporal en campos directos y anidados', async () => {
    let salida = '';
    const destino = new Writable({
      write(fragmento, _codificacion, continuar) {
        salida += fragmento.toString();
        continuar();
      },
    });
    const logger = crearLogger({ level: 'info', destino });

    logger.info(
      {
        contrasena_temporal: 'TemporalPrueba234',
        req: { body: { contrasena_temporal: 'TemporalAnidada567' } },
      },
      'prueba de redacción'
    );
    await new Promise((resolve) => logger.flush(resolve));

    expect(salida).toContain('[REDACTADO]');
    expect(salida).not.toContain('TemporalPrueba234');
    expect(salida).not.toContain('TemporalAnidada567');
  });

  test.each([
    'contrasena', 'contrasena_hash', 'authorization', 'token', 'motivo',
    'fecha_nacimiento', 'numero_documento', 'correo', 'telefono',
  ])('oculta %s en el primer nivel, anidado y en el cuerpo', async (campo) => {
    let salida = '';
    const destino = new Writable({
      write(fragmento, _codificacion, continuar) {
        salida += fragmento.toString();
        continuar();
      },
    });
    const logger = crearLogger({ level: 'info', destino });

    logger.info({ [campo]: 'secreto', dato: { [campo]: 'secreto' }, req: { body: { [campo]: 'secreto' } } });
    await new Promise((resolve) => logger.flush(resolve));

    expect(salida.match(/\[REDACTADO\]/g)).toHaveLength(3);
    expect(salida).not.toContain('secreto');
  });
});
