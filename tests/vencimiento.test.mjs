import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vencimientoAIso, vencimientoALocal } from '../src/utils/vencimiento.ts';

process.env.TZ = 'America/Santiago';

test('la hora local se envía en UTC, en horario de verano e invierno', () => {
    assert.equal(vencimientoAIso('2026-12-31T22:30'), '2027-01-01T01:30:00.000Z');
    assert.equal(vencimientoAIso('2026-07-01T18:00'), '2026-07-01T22:00:00.000Z');
});

test('vacío significa sin vencimiento', () => {
    assert.equal(vencimientoAIso(''), null);
    assert.equal(vencimientoALocal(null), '');
});

test('la fecha UTC vuelve a la misma hora local', () => {
    assert.equal(vencimientoALocal('2027-01-01T01:30:00Z'), '2026-12-31T22:30');
    assert.equal(vencimientoALocal(vencimientoAIso('2026-07-01T08:05')), '2026-07-01T08:05');
});
