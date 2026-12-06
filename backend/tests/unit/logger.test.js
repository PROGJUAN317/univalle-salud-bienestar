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
});
