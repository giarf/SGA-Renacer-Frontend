import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cumpleFiltros, describirFiltro, opcionesLista, padrinosDe, textoFicha } from '../src/utils/campanaFiltros.ts';

const col = (id, tipo, clave = null, nombre = `Col ${id}`) => ({ id, nombre, tipo, clave, mensaje: '', destinatario: 'colaborador', version: 1 });
const columnas = [
    col(1, 'boolean', 'huella', 'Huella lista'),
    col(2, 'ficha', 'beneficiario.edad', 'Edad'),
    col(3, 'ficha', 'beneficiario.sector', 'Sector'),
    col(4, 'ficha', 'beneficiario.apoderado', 'Apoderado'),
    col(5, 'ficha', 'padrino.telefono', 'Teléfono del padrino'),
];
const persona = (nombre, ficha, padrino = null, huella = false) => ({
    id: nombre.length, version: 1, beneficiario: { id: 1, nombreCompleto: nombre, ficha }, padrino,
    valores: huella ? { 1: { valor: true, version: 1, actualizadoEn: '' } } : {},
});
const ana = persona('Ana', { edad: 7, sector: 'Cerro Mayaca', apoderado: { nombre: 'José Pérez', parentesco: 'Padre', telefono: '+56912345678' } },
    { id: 9, nombreCompleto: 'Carolina', ficha: { telefono: '+56987654321' } }, true);
const beto = persona('Beto', { edad: 12, sector: 'Altos de Serrano' });
const cami = persona('Cami', {});
const todos = [ana, beto, cami];
const filtrar = filtros => todos.filter(p => cumpleFiltros(p, filtros, columnas)).map(p => p.beneficiario.nombreCompleto);

test('rango de edad inclusivo; sin dato solo pasa si el rango está vacío', () => {
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'rango', columnaId: 2, desde: null, hasta: 9 }]), ['Ana']);
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'rango', columnaId: 2, desde: 7, hasta: 12 }]), ['Ana', 'Beto']);
});
test('rango sobre columnas de tipo número: inclusivo, sin vacíos y con el valor de cada padrino', () => {
    const folio = col(6, 'number', null, 'Folio');
    const con = (nombre, valor, extra = {}) => ({ ...persona(nombre, {}), valores: { 6: { valor, version: 1, actualizadoEn: '' } }, ...extra });
    const filas = [con('Uno', 1), con('Tres', 3), con('Diez', 10), con('Borrado', null), persona('Vacío', {})];
    const rango = (desde, hasta, columna = folio, lista = filas) => lista.filter(p =>
        cumpleFiltros(p, [{ id: 'a', tipo: 'rango', columnaId: 6, desde, hasta }], [columna])).map(p => p.beneficiario.nombreCompleto);
    assert.deepEqual(rango(1, 3), ['Uno', 'Tres']);
    assert.deepEqual(rango(0, null), ['Uno', 'Tres', 'Diez']);
    assert.deepEqual(rango(null, 9), ['Uno', 'Tres']);
    const doble = [con('Doble', 1, { valoresPadrinos: { 9: { 6: { valor: 20, version: 1, actualizadoEn: '' } } } })];
    assert.deepEqual(rango(15, 25, { ...folio, porPadrino: true }, doble), ['Doble']);
    assert.deepEqual(rango(2, 19, { ...folio, porPadrino: true }, doble), []);
    assert.deepEqual(rango(15, 25, folio, doble), []);
});
test('lista por valor exacto, incluida la opción "sin dato"', () => {
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'lista', columnaId: 3, valor: 'Altos de Serrano' }]), ['Beto']);
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'lista', columnaId: 3, valor: '' }]), ['Cami']);
    assert.deepEqual(opcionesLista(todos, columnas[2]), ['Altos de Serrano', 'Cerro Mayaca', '']);
});
test('texto busca sin tildes dentro del apoderado (nombre, parentesco y teléfono)', () => {
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'texto', columnaId: 4, texto: 'jose perez' }]), ['Ana']);
    assert.equal(textoFicha(ana, columnas[3]), 'José Pérez (Padre) +56912345678');
});
test('casillas, padrino y datos del padrino se combinan con Y', () => {
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'casilla', columnaId: 1, marcada: false }]), ['Beto', 'Cami']);
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'padrino', con: true }, { id: 'b', tipo: 'casilla', columnaId: 1, marcada: true }]), ['Ana']);
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'texto', columnaId: 5, texto: '987' }]), ['Ana']);
    assert.deepEqual(filtrar([{ id: 'a', tipo: 'rango', columnaId: 2, desde: null, hasta: 9 }, { id: 'b', tipo: 'casilla', columnaId: 1, marcada: false }]), []);
});
test('un filtro de una columna eliminada no restringe y se describe como tal', () => {
    const f = { id: 'a', tipo: 'casilla', columnaId: 99, marcada: true };
    assert.deepEqual(filtrar([f]), ['Ana', 'Beto', 'Cami']);
    assert.equal(describirFiltro(f, columnas), 'Columna eliminada: marcado');
    assert.equal(describirFiltro({ id: 'b', tipo: 'rango', columnaId: 2, desde: null, hasta: 9 }, columnas), 'Edad: hasta 9');
});
test('con dos padrinos, los datos del padrino muestran los de ambos y la búsqueda los encuentra', () => {
    const doble = { ...ana, padrinosAdicionales: [{ id: 10, nombreCompleto: 'Marco', ficha: { telefono: '+56911112222' } }] };
    assert.deepEqual(padrinosDe(doble).map(a => a.nombreCompleto), ['Carolina', 'Marco']);
    assert.deepEqual(padrinosDe(cami), []);
    assert.equal(textoFicha(doble, columnas[4]), '+56987654321 / +56911112222');
    assert.ok(cumpleFiltros(doble, [{ id: 'a', tipo: 'texto', columnaId: 5, texto: '1111' }], columnas));
    assert.equal(textoFicha(doble, columnas[1]), '7');
});
