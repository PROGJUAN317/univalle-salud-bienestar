const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { validarFranja, calcularFin } = require('../../src/services/rules/franja-horaria');

function validarEnZonaDelServidor(zona) {
    const rutaRegla = path.resolve(__dirname, '../../src/services/rules/franja-horaria');
    const codigo = `
        const { validarFranja } = require(${JSON.stringify(rutaRegla)});
        process.stdout.write(JSON.stringify({
            sinZona: validarFranja('2026-12-07T10:00:00'),
            conZona: validarFranja('2026-12-07T10:00:00-05:00'),
        }));
    `;
    const salida = execFileSync(process.execPath, ['-e', codigo], {
        encoding: 'utf8',
        env: { ...process.env, TZ: zona },
    });

    return JSON.parse(salida);
}

describe('validarFranja', () => {
    test.each([
        ['lunes a las 10:00', '2026-12-07T10:00:00-05:00'],
        ['lunes a las 19:00', '2026-12-07T19:00:00-05:00'],
        ['sábado a las 10:00', '2026-12-12T10:00:00-05:00'],
        ['sábado a las 19:00 en hora de Bogotá', '2026-12-05T19:00:00-05:00'],
        ['el mismo instante escrito en UTC', '2026-12-06T00:00:00Z'],
        ['10:00 en Bogotá escrito como 15:00 UTC', '2026-12-07T15:00:00Z'],
        ['10:00 en Bogotá escrito con desfase +09:00', '2026-12-08T00:00:00+09:00'],
    ])('acepta %s', (_caso, inicio) => {
        expect(validarFranja(inicio)).toEqual({ validar: true });
    });

    test('rechaza una fecha ISO sin zona horaria explícita', () => {
        expect(validarFranja('2026-12-07T10:00:00')).toEqual({
            validar: false,
            mensaje: 'Incluye la zona horaria en la fecha y hora, por ejemplo Z o -05:00.',
        });
    });

    test('produce el mismo resultado con distintas zonas horarias del servidor', () => {
        const resultados = ['UTC', 'America/Bogota', 'Asia/Tokyo']
            .map(validarEnZonaDelServidor);

        expect(resultados).toEqual(
            Array.from({ length: 3 }, () => ({
                sinZona: {
                    validar: false,
                    mensaje: 'Incluye la zona horaria en la fecha y hora, por ejemplo Z o -05:00.',
                },
                conZona: { validar: true },
            }))
        );
    });

    test('acepta un objeto Date', () => {
        const inicio = new Date('2026-12-07T10:00:00-05:00');

        expect(validarFranja(inicio)).toEqual({ validar: true });
    });

    test('acepta el 29 de febrero de un año bisiesto', () => {
        expect(validarFranja('2028-02-29T10:00:00-05:00')).toEqual({ validar: true });
    });

    test.each([
        [
            '20:00',
            '2026-12-07T20:00:00-05:00',
            'La hora de inicio debe ser a las 19:00 o antes, hora de Bogotá.',
        ],
        [
            '09:00',
            '2026-12-07T09:00:00-05:00',
            'La hora de inicio debe ser a las 10:00 o después, hora de Bogotá.',
        ],
        [
            '10:30',
            '2026-12-07T10:30:00-05:00',
            'La hora de inicio debe estar en punto, sin minutos, segundos ni milisegundos.',
        ],
        [
            'domingo',
            '2026-12-06T10:00:00-05:00',
            'Las citas solo se pueden programar de lunes a sábado.',
        ],
        [
            'con milisegundos',
            '2026-12-07T10:00:00.500-05:00',
            'La hora de inicio debe estar en punto, sin minutos, segundos ni milisegundos.',
        ],
        [
            'con segundos distintos de cero',
            '2026-12-07T10:00:30-05:00',
            'La hora de inicio debe estar en punto, sin minutos, segundos ni milisegundos.',
        ],
    ])('rechaza %s con un mensaje claro', (_caso, inicio, mensaje) => {
        expect(validarFranja(inicio)).toEqual({ validar: false, mensaje });
    });

    test.each([
        ['30 de febrero', '2026-02-30T10:00:00-05:00'],
        ['31 de abril', '2026-04-31T10:00:00-05:00'],
        ['29 de febrero en año no bisiesto', '2027-02-29T10:00:00-05:00'],
    ])('rechaza una fecha inexistente: %s', (_caso, inicio) => {
        expect(validarFranja(inicio)).toEqual({
            validar: false,
            mensaje: 'La fecha de inicio no existe; verifica el día del mes y el año bisiesto.',
        });
    });

    test('rechaza la hora 24:00 sin normalizarla al día siguiente', () => {
        expect(validarFranja('2026-12-07T24:00:00-05:00')).toEqual({
            validar: false,
            mensaje: 'La hora de inicio debe estar entre 00:00:00 y 23:59:59.',
        });
    });

    test.each([
        ['null', null, 'Debe ingresar una fecha y hora de inicio.'],
        ['undefined', undefined, 'Debe ingresar una fecha y hora de inicio.'],
        ['texto vacío', '', 'Debe ingresar una fecha y hora de inicio.'],
        ['texto inválido', 'hola', 'La fecha y hora de inicio no es válida.'],
    ])('rechaza %s con su mensaje', (_caso, inicio, mensaje) => {
        expect(validarFranja(inicio)).toEqual({ validar: false, mensaje });
    });

    test('usa un mensaje distinto para cada motivo de rechazo', () => {
        const mensajes = [
            validarFranja(null).mensaje,
            validarFranja('hola').mensaje,
            validarFranja('2026-12-06T10:00:00-05:00').mensaje,
            validarFranja('2026-12-07T10:30:00-05:00').mensaje,
            validarFranja('2026-12-07T09:00:00-05:00').mensaje,
            validarFranja('2026-12-07T20:00:00-05:00').mensaje,
        ];

        expect(new Set(mensajes).size).toBe(mensajes.length);
    });
});

describe('calcularFin', () => {
    test.each([
        ['10:00', '2026-12-07T10:00:00-05:00'],
        ['19:00', '2026-12-07T19:00:00-05:00'],
    ])('suma una hora al inicio de las %s', (_caso, valorInicio) => {
        const inicio = new Date(valorInicio);
        const fin = calcularFin(inicio);

        expect(fin.getTime()).toBe(inicio.getTime() + 60 * 60 * 1000);
    });

    test('no modifica el Date original', () => {
        const inicio = new Date('2026-12-07T10:00:00-05:00');
        const tiempoOriginal = inicio.getTime();

        calcularFin(inicio);

        expect(inicio.getTime()).toBe(tiempoOriginal);
    });

    test('devuelve un objeto Date distinto', () => {
        const inicio = new Date('2026-12-07T10:00:00-05:00');
        const fin = calcularFin(inicio);

        expect(fin).toBeInstanceOf(Date);
        expect(fin).not.toBe(inicio);
    });
});
