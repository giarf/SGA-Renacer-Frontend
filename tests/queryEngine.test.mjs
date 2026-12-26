import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarConsulta } from '../src/ai/queryEngine.ts';

const filas = [
    { evento: 'A', edad: null }, { evento: 'B', edad: null },
    { evento: 'C', edad: 30 }, { evento: 'D', edad: 40 },
];
const porEvento = { dataset: 'asistencia', agrupar: [{ campo: 'evento' }], metricas: [{ op: 'avg', campo: 'edad', alias: 'media' }] };
const eventos = consulta => ejecutarConsulta(filas, consulta).filas.map(f => f.evento);

test('un ranking con límite no muestra primero los grupos sin dato', () => {
    assert.deepEqual(eventos({ ...porEvento, limite: 2 }), ['D', 'C']);
    assert.deepEqual(eventos({ ...porEvento, orden: [{ campo: 'media', dir: 'desc' }], limite: 2 }), ['D', 'C']);
});

test('los valores sin dato quedan al final en ambos sentidos', () => {
    assert.deepEqual(eventos({ ...porEvento, orden: [{ campo: 'media', dir: 'asc' }] }), ['C', 'D', 'A', 'B']);
    assert.deepEqual(eventos({ dataset: 'asistencia', orden: [{ campo: 'edad', dir: 'desc' }] }), ['D', 'C', 'A', 'B']);
});

test('una suma sin ningún valor conocido es desconocida, no cero', () => {
    const { filas: [total] } = ejecutarConsulta([{ saldo: null }], { dataset: 'cuentas', metricas: [{ op: 'sum', campo: 'saldo' }] });
    assert.equal(total.sum_saldo, null);
});
