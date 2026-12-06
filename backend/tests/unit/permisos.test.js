const { AppError } = require('../../src/middlewares/errors');
const {
  PERMISOS,
  puede,
  mismoId,
  puedeSobre,
  resolverTitular,
} = require('../../src/services/permisos');

const roles = ['paciente', 'profesional', 'administrador'];
const permisosEsperados = {
  'citas:consultar': roles,
  'citas:agendar': roles,
  'citas:reprogramar': roles,
  'citas:cancelar': roles,
  'eventos:consultar': roles,
  'eventos:inscribirse': roles,
  'inscripciones:consultar': roles,
  'inscripciones:cancelar': roles,
  'perfil:propio': roles,
  'profesionales:consultar': roles,
  'citas:cronograma': ['profesional', 'administrador'],
  'eventos:gestionar': ['administrador'],
  'profesionales:gestionar': ['administrador'],
  'usuarios:buscar': ['administrador'],
  'usuarios:gestionar': ['administrador'],
  'auditoria:consultar': ['administrador'],
  'metricas:consultar': ['administrador'],
};

const casosMatriz = Object.entries(permisosEsperados).flatMap(([accion, permitidos]) =>
  roles.map((rol) => [rol, accion, permitidos.includes(rol)])
);

describe('puede', () => {
  test.each(casosMatriz)('%s tiene permiso esperado para %s', (rol, accion, esperado) => {
    expect(puede(rol, accion)).toBe(esperado);
  });

  test.each(['desconocido', '', null, undefined])(
    'deniega el rol desconocido %s',
    (rol) => {
      expect(puede(rol, 'citas:consultar')).toBe(false);
    }
  );

  test.each(['desconocida', '', null, undefined])(
    'deniega la acción desconocida %s',
    (accion) => {
      expect(puede('administrador', accion)).toBe(false);
    }
  );

  test.each(['__proto__', 'constructor'])(
    'deniega la clave heredada %s como rol o acción',
    (clave) => {
      expect(puede(clave, 'citas:consultar')).toBe(false);
      expect(puede('paciente', clave)).toBe(false);
    }
  );

  test('la matriz coincide exactamente con las acciones aprobadas', () => {
    expect(Object.keys(PERMISOS).sort()).toEqual(Object.keys(permisosEsperados).sort());
  });
});

describe('mismoId', () => {
  test('considera iguales un id numérico y su representación textual', () => {
    expect(mismoId(12, '12')).toBe(true);
    expect(mismoId('12', 12)).toBe(true);
  });

  test.each([
    [null, null],
    [undefined, undefined],
    [null, 12],
    [12, undefined],
  ])('no considera iguales los ids ausentes: %p y %p', (a, b) => {
    expect(mismoId(a, b)).toBe(false);
  });
});

describe('puedeSobre', () => {
  const cita = { paciente_id: '11', profesional_usuario_id: '22' };

  test.each(roles)('%s puede actuar sobre la cita propia', (rol) => {
    expect(puedeSobre({ id: 11, rol }, 'citas:consultar', cita)).toBe(true);
  });

  test.each([
    ['paciente', false],
    ['profesional', false],
    ['administrador', true],
  ])('%s obtiene el resultado esperado ante una cita ajena', (rol, esperado) => {
    expect(puedeSobre({ id: '33', rol }, 'citas:consultar', cita)).toBe(esperado);
  });

  test.each(roles)('%s puede actuar sobre una cita asignada a su id', (rol) => {
    expect(puedeSobre({ id: 22, rol }, 'citas:consultar', cita)).toBe(true);
  });

  test.each([
    ['paciente', false],
    ['profesional', true],
    ['administrador', true],
  ])('%s obtiene el acceso esperado al cronograma asignado', (rol, esperado) => {
    expect(puedeSobre({ id: '22', rol }, 'citas:cronograma', cita)).toBe(esperado);
  });

  test.each([
    ['paciente', true],
    ['profesional', true],
    ['administrador', true],
  ])('%s puede consultar su inscripción', (rol, esperado) => {
    expect(
      puedeSobre({ id: '11', rol }, 'inscripciones:consultar', { usuario_id: 11 })
    ).toBe(esperado);
  });

  test.each([
    ['paciente', false],
    ['profesional', false],
    ['administrador', true],
  ])('%s obtiene el resultado esperado ante una inscripción ajena', (rol, esperado) => {
    expect(
      puedeSobre({ id: 11, rol }, 'inscripciones:cancelar', { usuario_id: '33' })
    ).toBe(esperado);
  });

  test('deniega recursos ausentes, ids nulos y acciones sin regla de titularidad', () => {
    const paciente = { id: '11', rol: 'paciente' };

    expect(puedeSobre(paciente, 'citas:consultar', null)).toBe(false);
    expect(
      puedeSobre(paciente, 'citas:consultar', {
        paciente_id: null,
        profesional_usuario_id: undefined,
      })
    ).toBe(false);
    expect(puedeSobre(paciente, 'citas:agendar', cita)).toBe(false);
    expect(puedeSobre({ id: '11', rol: 'administrador' }, 'accion:desconocida', cita)).toBe(false);
  });
});

function esperarAppError(fn, esperado) {
  let error;
  try {
    fn();
  } catch (capturado) {
    error = capturado;
  }
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject(esperado);
}

describe('resolverTitular', () => {
  test('usa al usuario autenticado cuando el titular no se solicita', () => {
    expect(resolverTitular({ id: '12', rol: 'paciente' }, undefined)).toEqual({
      titularId: '12',
      origen: 'autogestion',
    });
  });

  test.each([
    [{ id: '12', rol: 'paciente' }, 12],
    [{ id: 12, rol: 'administrador' }, '12'],
  ])('reconoce al usuario cuando su id coincide aunque cambie el tipo', (usuario, solicitado) => {
    expect(resolverTitular(usuario, solicitado)).toEqual({
      titularId: usuario.id,
      origen: 'autogestion',
    });
  });

  test('permite al administrador solicitar otro titular como gestión administrativa', () => {
    expect(resolverTitular({ id: 12, rol: 'administrador' }, '31')).toEqual({
      titularId: '31',
      origen: 'administrativa',
    });
  });

  test('deniega al paciente un id ajeno válido', () => {
    esperarAppError(
      () => resolverTitular({ id: '12', rol: 'paciente' }, 31),
      {
        status: 403,
        codigo: 'TITULAR_NO_PERMITIDO',
        message: 'No puedes actuar en nombre de otra persona.',
      }
    );
  });

  test.each([null, '', ' ', 'abc', 0, -1, 1.5, '007', NaN, true, {}, []])(
    'rechaza como inválido el titular %p antes de revisar el permiso',
    (solicitado) => {
      esperarAppError(
        () => resolverTitular({ id: '12', rol: 'paciente' }, solicitado),
        {
          status: 400,
          codigo: 'TITULAR_INVALIDO',
          message: 'El titular indicado no es válido.',
        }
      );
    }
  );

  test('rechaza null para el administrador y no lo trata como titular representado', () => {
    esperarAppError(
      () => resolverTitular({ id: 12, rol: 'administrador' }, null),
      {
        status: 400,
        codigo: 'TITULAR_INVALIDO',
        message: 'El titular indicado no es válido.',
      }
    );
  });

  test('un paciente que solicita null recibe 400 y no 403', () => {
    esperarAppError(
      () => resolverTitular({ id: 12, rol: 'paciente' }, null),
      {
        status: 400,
        codigo: 'TITULAR_INVALIDO',
        message: 'El titular indicado no es válido.',
      }
    );
  });

  test.each([undefined, null, 0, -1, 1.5, '007', 'abc', true, {}, []])(
    'falla cerrado con 401 si el id de sesión %p no es válido',
    (id) => {
      esperarAppError(
        () => resolverTitular({ id, rol: 'paciente' }, undefined),
        {
          status: 401,
          codigo: 'SESION_NO_VALIDA',
        }
      );
    }
  );
});
