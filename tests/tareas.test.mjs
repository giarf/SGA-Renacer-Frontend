import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    aplicarMovimiento, calcularAncla, descartarMovimiento, diaLocal, formatearDia, formatearDuracion,
    formatearReloj, iniciales, segundosEnVivo, situacionFechaLimite
} from '../src/utils/tareas.ts';

process.env.TZ = 'America/Santiago';

const columnas = () => ({
    pendiente: [{ id: 1, estado: 'pendiente' }, { id: 2, estado: 'pendiente' }, { id: 3, estado: 'pendiente' }],
    en_curso: [{ id: 4, estado: 'en_curso' }, { id: 5, estado: 'en_curso' }],
    lista_para_verificar: [],
    cerrada: []
});
const ids = tareas => tareas.map(t => t.id);
const mov = (id, estado, antesDe = null, despuesDe = null) => ({ id, estado, antesDe, despuesDe });

test('formatea duraciones compactas y de reloj', () => {
    assert.equal(formatearDuracion(-3), '0 s');
    assert.equal(formatearDuracion(59.9), '59 s');
    assert.equal(formatearDuracion(60), '1 min');
    assert.equal(formatearDuracion(3599), '59 min');
    assert.equal(formatearDuracion(7500), '2 h 05 min');
    assert.equal(formatearReloj(45), '0:00:45');
    assert.equal(formatearReloj(90061), '25:01:01');
});

test('el tiempo en vivo avanza por cada temporizador activo y nunca retrocede', () => {
    assert.equal(segundosEnVivo(100, 0, 0, 60000), 100);
    assert.equal(segundosEnVivo(100, 1, 1000, 4999), 103);
    assert.equal(segundosEnVivo(100, 2, 1000, 4000), 106);
    assert.equal(segundosEnVivo(100, 1, 5000, 1000), 100);
});

test('la fecha límite se compara y muestra como día local', () => {
    // 01:30 UTC del día 27 todavía es 26 en Chile.
    const hoy = diaLocal(new Date('2026-12-27T01:30:00Z'));
    assert.equal(hoy, '2026-12-26');
    assert.equal(situacionFechaLimite('2026-12-25', hoy), 'vencida');
    assert.equal(situacionFechaLimite('2026-12-26', hoy), 'hoy');
    assert.equal(situacionFechaLimite('2027-01-01', hoy), 'proxima');
    assert.match(formatearDia('2026-12-01', hoy), /^0?1\D+dic/);
    assert.match(formatearDia('2027-01-01', hoy), /2027/);
});

test('las iniciales usan las dos primeras palabras', () => {
    assert.equal(iniciales('  ana maría pérez '), 'AM');
    assert.equal(iniciales(''), '?');
});

test('el ancla es la tarjeta siguiente, o la anterior al final', () => {
    assert.deepEqual(calcularAncla([7, 8], 0), { antesDe: 7, despuesDe: null });
    assert.deepEqual(calcularAncla([7, 8], 1), { antesDe: 8, despuesDe: null });
    assert.deepEqual(calcularAncla([7, 8], 2), { antesDe: null, despuesDe: 8 });
    assert.deepEqual(calcularAncla([], 0), { antesDe: null, despuesDe: null });
});

test('mueve entre columnas y reordena sin modificar el original', () => {
    const original = columnas();
    const movida = aplicarMovimiento(original, mov(1, 'en_curso', 5));
    assert.deepEqual(ids(movida.en_curso), [4, 1, 5]);
    assert.equal(movida.en_curso[1].estado, 'en_curso');
    assert.deepEqual(ids(movida.pendiente), [2, 3]);
    assert.deepEqual(ids(original.pendiente), [1, 2, 3]);
    assert.deepEqual(ids(aplicarMovimiento(original, mov(1, 'pendiente', null, 3)).pendiente), [2, 3, 1]);
    assert.deepEqual(ids(aplicarMovimiento(original, mov(3, 'en_curso')).en_curso), [3, 4, 5]);
    assert.equal(aplicarMovimiento(original, mov(99, 'cerrada')), original);
});

test('la respuesta del servidor reemplaza la tarjeta', () => {
    const movida = aplicarMovimiento(columnas(), mov(1, 'en_curso'), { id: 1, estado: 'en_curso', version: 9 });
    assert.equal(movida.en_curso[0].version, 9);
});

test('un rechazo descarta solo los movimientos que dependían de él', () => {
    const fallido = mov(1, 'en_curso');
    const dependiente = mov(2, 'en_curso', 1);
    const encadenado = mov(3, 'en_curso', null, 2);
    const ajeno = mov(5, 'pendiente');
    assert.deepEqual(descartarMovimiento([fallido, dependiente, encadenado, ajeno], fallido), [ajeno]);
});
