const { validarFranja, calcularFin } = require('../../src/services/rules/franja-horaria');

describe('validarFranja', () => {
    test.each([
        ['lunes a las 10:00', '2026-12-07T10:00:00-05:00'],
        ['lunes a las 19:00', '2026-12-07T19:00:00-05:00'],
        ['sábado a las 10:00', '2026-12-12T10:00:00-05:00'],
        ['sábado a las 19:00 en hora de Bogotá', '2026-12-05T19:00:00-05:00'],
        ['el mismo instante escrito en UTC', '2026-12-06T00:00:00Z'],
    ])('acepta %s', (_caso, inicio) => {
        expect(validarFranja(inicio)).toEqual({ validar: true });
    });

    test('acepta un objeto Date', () => {
        const inicio = new Date('2026-12-07T10:00:00-05:00');

        expect(validarFranja(inicio)).toEqual({ validar: true });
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
    ])('rechaza %s con un mensaje claro', (_caso, inicio, mensaje) => {
        expect(validarFranja(inicio)).toEqual({ validar: false, mensaje });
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
