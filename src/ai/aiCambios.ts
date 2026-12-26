import { apiService } from '../api/apiService';
import type { Adjunto } from './adjuntos';
import { llamarMcp } from './mcpCliente';

// Cambios que propone el Dashboard AI. Cada uno es una llamada a modificar_api del servidor MCP (la misma API
// que usa la web, con los permisos del usuario). Ninguno se ejecuta sin que el usuario vea la vista previa
// (con nombres resueltos y valores antes/después) y la confirme.

export type TipoAccion = 'crear' | 'modificar' | 'eliminar';

export interface CampoVista { etiqueta: string; antes?: string | string[]; despues?: string | string[] }
export interface OperacionVista {
    accion: string;
    tipo: TipoAccion;
    titulo: string;
    campos: CampoVista[];
    advertencia?: string;
    resultado?: { ok: boolean; mensaje: string };
}
export interface Confirmacion {
    id: string;
    resumen: string;
    operaciones: OperacionVista[];
    estado: 'pendiente' | 'ejecutando' | 'completada' | 'rechazada' | 'expirada';
}

export interface CambioPropuesto {
    metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    ruta: string;
    cuerpo?: Record<string, any>;
    query?: Record<string, string | number | boolean>;
    fusionar?: boolean;
    // Archivo adjunto al chat por su nombre; se envía en base64 al ejecutar (no pasa por el modelo).
    adjunto?: string;
    campoArchivo?: string;
}

interface OperacionCatalogo { metodo: string; ruta: string; descripcion: string; permitida: boolean | null; permiso: string }

const calza = (patron: string, ruta: string) => {
    const p = patron.split('/').filter(Boolean);
    const r = ruta.split('?')[0]!.split('/').filter(Boolean);
    return p.length === r.length && p.every((s, i) => s.startsWith(':') || s === r[i]);
};

let catalogo: Promise<OperacionCatalogo[]> | null = null;
const operaciones = () => {
    catalogo ??= llamarMcp('listar_operaciones', {})
        .then(r => ((r.json as any)?.operaciones ?? []) as OperacionCatalogo[])
        .catch(e => { catalogo = null; throw e; });
    return catalogo;
};
export const operacionDe = async (metodo: string, ruta: string) => (await operaciones()).find(o => o.metodo === metodo && calza(o.ruta, ruta));

// ---------- Nombres legibles ----------

const memo = new Map<string, Promise<Map<number, any>>>();
const una = (clave: string, cargar: () => Promise<any[]>) => {
    if (!memo.has(clave)) memo.set(clave, cargar().then(lista => new Map(lista.map(x => [x.id, x]))).catch(e => { memo.delete(clave); throw e; }));
    return memo.get(clave)!;
};
export const limpiarCacheCambios = () => { memo.clear(); catalogo = null; };

type Recurso = 'entidad' | 'etiqueta' | 'cuenta' | 'catalogo' | 'evento' | 'campana' | 'familia';
const FUENTES: Record<Recurso, () => Promise<Map<number, any>>> = {
    entidad: () => una('entidades', () => apiService.getEntidades()),
    etiqueta: () => una('etiquetas', () => apiService.getEtiquetas()),
    cuenta: () => una('cuentas', () => apiService.getCuentas()),
    catalogo: () => una('catalogo', () => apiService.getCatalogoItems()),
    evento: () => una('eventos', () => apiService.getEventosAsistencia()),
    campana: () => una('campanas', () => apiService.getCampanas()),
    familia: () => una('familias', () => apiService.getFamilias())
};

const RESOLVER_POR_CAMPO: Record<string, Recurso> = {
    origenEntidadId: 'entidad', destinoEntidadId: 'entidad', proveedorId: 'entidad', personaId: 'entidad', apoderadoId: 'entidad',
    jefeHogarId: 'entidad', gestorId: 'entidad', beneficiarioId: 'entidad', padrinoId: 'entidad', solicitanteId: 'entidad',
    responsableInternoId: 'entidad', entidadIds: 'entidad', personaIds: 'entidad', beneficiarioIds: 'entidad',
    etiquetaId: 'etiqueta', cuentaDestinoId: 'cuenta', cuentaOrigenId: 'cuenta', itemCatalogoId: 'catalogo',
    eventoId: 'evento', campanaId: 'campana', familiaId: 'familia'
};

// Recurso del último ID de la ruta, para el título (p. ej. /api/personas/12 → persona 12).
const RECURSO_POR_RUTA: [RegExp, Recurso][] = [
    [/^\/api\/(personas|instituciones|entidades)\/\d+/, 'entidad'], [/^\/api\/etiquetas\/\d+/, 'etiqueta'], [/^\/api\/cuentas\/\d+/, 'cuenta'],
    [/^\/api\/catalogo\/\d+/, 'catalogo'], [/^\/api\/asistencia\/eventos\/\d+/, 'evento'], [/^\/api\/campanas\/\d+/, 'campana'], [/^\/api\/familias\/\d+/, 'familia']
];

const nombreDe = async (recurso: Recurso, id: unknown): Promise<string> => {
    const n = Number(id);
    if (!Number.isFinite(n) || n <= 0) return 'Ninguno';
    try {
        const item = (await FUENTES[recurso]()).get(n);
        const nombre = item?.nombreCompleto ?? item?.nombre ?? item?.nombreFamilia;
        return nombre ? `${nombre} (#${n})` : `#${n} (no encontrado)`;
    } catch {
        return `#${n}`;
    }
};

const ETIQUETAS_CAMPO: Record<string, string> = {
    id: 'ID', nombres: 'Nombres', apellidos: 'Apellidos', rut: 'RUT', telefono: 'Teléfono', correo: 'Correo', direccion: 'Dirección', comuna: 'Comuna', region: 'Región',
    genero: 'Género', fechaNacimiento: 'Fecha de nacimiento', ocupacion: 'Ocupación', sector: 'Sector', anotaciones: 'Anotaciones', gestorId: 'Gestor',
    razonSocial: 'Razón social', nombreFantasia: 'Nombre de fantasía', subtipoInstitucion: 'Subtipo', rubro: 'Rubro', nombre: 'Nombre', descripcion: 'Descripción',
    color: 'Color', etiquetaId: 'Etiqueta', entidadIds: 'Personas / instituciones', nombreFamilia: 'Familia', jefeHogarId: 'Jefe/a de hogar',
    puntosVulnerabilidad: 'Puntos de vulnerabilidad', justificacionVulnerabilidad: 'Justificación', familiaId: 'Familia', personaId: 'Persona', rolFamiliar: 'Rol familiar',
    observaciones: 'Observaciones', apoderadoId: 'Apoderado/a', parentesco: 'Parentesco', esContactoPrincipal: 'Contacto principal', fecha: 'Fecha',
    tipo: 'Tipo', valor: 'Valor', plantilla: 'Plantilla', estado: 'Estado', beneficiarioId: 'Beneficiario', padrinoId: 'Padrino / madrina',
    categoria: 'Categoría', unidadMedidaEstandar: 'Unidad', precioReferencia: 'Precio de referencia', saldoActual: 'Saldo', origenEntidadId: 'Origen / donante',
    montoTotal: 'Monto total', cuentaDestinoId: 'Cuenta destino', metodoTransferencia: 'Método', propositoEspecifico: 'Propósito', items: 'Ítems',
    cuentaOrigenId: 'Cuenta origen', numeroFacturaBoleta: 'N° factura / boleta', montoNeto: 'Monto neto', montoIva: 'IVA', detalles: 'Detalle',
    tipoEgreso: 'Tipo de egreso', destinoEntidadId: 'Destino', programa: 'Programa', solicitanteId: 'Solicitante', responsableInternoId: 'Responsable interno',
    tipoTransaccion: 'Tipo', itemCatalogoId: 'Ítem', cantidad: 'Cantidad', precio: 'Precio', precioUnitarioIngreso: 'Precio unitario', version: 'Versión'
};
const etiquetaCampo = (campo: string) => ETIQUETAS_CAMPO[campo] ?? campo.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const CAMPOS_MONEDA = new Set(['monto', 'montoTotal', 'montoNeto', 'montoIva', 'precioReferencia', 'saldoActual', 'precio', 'precioUnitario', 'precioUnitarioIngreso', 'precioUnitarioPpp']);
const OCULTOS = new Set(['version', 'columnaVersion', 'password']);

const textoValor = async (campo: string, valor: unknown): Promise<string | string[]> => {
    if (valor === null || valor === undefined || valor === '') return '—';
    if (campo === 'password') return '••••••••';
    const recurso = RESOLVER_POR_CAMPO[campo];
    if (Array.isArray(valor)) {
        if (recurso) return Promise.all(valor.map(v => nombreDe(recurso, v)));
        return Promise.all(valor.map(async item => {
            if (item && typeof item === 'object') {
                const partes = await Promise.all(Object.entries(item).filter(([k, v]) => v !== null && v !== undefined && v !== '' && k !== 'id' && !OCULTOS.has(k))
                    .map(async ([k, v]) => `${etiquetaCampo(k)}: ${await textoValor(k, v)}`));
                return partes.join(' · ');
            }
            return String(item);
        }));
    }
    if (recurso) return nombreDe(recurso, valor);
    if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
    if (typeof valor === 'number' && CAMPOS_MONEDA.has(campo)) return clp.format(valor);
    if (typeof valor === 'object') return JSON.stringify(valor);
    return String(valor);
};

// Aplana { ingreso: { montoTotal } } a montoTotal para mostrarlo; los objetos anidados se muestran por campo.
const aplanar = (obj: Record<string, any>, salida: [string, unknown][] = []) => {
    for (const [k, v] of Object.entries(obj ?? {})) {
        if (v && typeof v === 'object' && !Array.isArray(v)) aplanar(v, salida);
        else salida.push([k, v]);
    }
    return salida;
};

const tipoDe = (c: CambioPropuesto): TipoAccion =>
    c.metodo === 'DELETE' || /\/(anular|cancelar)$/.test(c.ruta) ? 'eliminar' : c.metodo === 'POST' && !/\/\d+\/(foto|admin|puerta|password|entregar)$/.test(c.ruta) ? 'crear' : 'modificar';

const leerActual = async (ruta: string): Promise<Record<string, any> | null> => {
    const r = await llamarMcp('consultar_api', { ruta });
    return !r.error && r.json && typeof r.json === 'object' && !Array.isArray(r.json) ? r.json as Record<string, any> : null;
};

export const validarCambios = (cambios: CambioPropuesto[]) => {
    if (!Array.isArray(cambios) || !cambios.length) throw new Error('No se indicaron cambios.');
    if (cambios.length > 100) throw new Error('Máximo 100 cambios por confirmación; divide la tarea.');
    cambios.forEach((c, i) => {
        if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(c?.metodo).toUpperCase())) throw new Error(`Cambio ${i + 1}: el método debe ser POST, PUT, PATCH o DELETE.`);
        if (typeof c.ruta !== 'string' || !c.ruta.startsWith('/api/')) throw new Error(`Cambio ${i + 1}: la ruta debe empezar con /api/.`);
        // El diálogo Compartir muestra a quién, qué y hasta cuándo; la vista previa del chat no puede asegurarlo.
        if (c.ruta.split('?')[0]!.split('/').filter(Boolean)[1]?.trim().toLowerCase() === 'accesos') {
            throw new Error(`Cambio ${i + 1}: los accesos no se comparten, cambian ni sacan desde el chat. Un administrador debe usar el botón Compartir del evento, la campaña o la sección.`);
        }
        c.metodo = String(c.metodo).toUpperCase() as CambioPropuesto['metodo'];
    });
};

// Vista que verá el usuario antes de confirmar.
export const construirVista = async (c: CambioPropuesto): Promise<OperacionVista> => {
    const tipo = tipoDe(c);
    const op = await operacionDe(c.metodo, c.ruta).catch(() => undefined);
    let titulo = op?.descripcion?.replace(/\.$/, '') || `${c.metodo} ${c.ruta}`;
    const recurso = RECURSO_POR_RUTA.find(([r]) => r.test(c.ruta));
    const id = c.ruta.match(/^\/api\/[a-z-]+(?:\/eventos)?\/(\d+)/)?.[1];
    if (recurso && id) titulo = `${titulo} · ${await nombreDe(recurso[1], id)}`;

    const advertencias: string[] = [];
    if (!op) advertencias.push('Esta ruta no aparece en las operaciones de la API; probablemente fallará.');
    else if (op.permitida === null) advertencias.push('No se pudo comprobar tu permiso; intenta nuevamente en unos segundos.');
    else if (!op.permitida) advertencias.push(`Requiere permiso de ${op.permiso}; tu cuenta no lo tiene.`);
    if (tipo === 'eliminar') advertencias.push(c.metodo === 'DELETE' ? 'Se eliminará y no se puede deshacer desde aquí.' : 'Quedará anulado y se revertirá su efecto en stock o saldos.');

    const campos: CampoVista[] = [];
    const cuerpo = aplanar(c.cuerpo ?? {}).filter(([k]) => !OCULTOS.has(k));
    if (tipo === 'eliminar') {
        const actual = c.metodo === 'DELETE' || /\/anular$/.test(c.ruta) ? await leerActual(c.ruta.replace(/\/anular$/, '')).catch(() => null) : null;
        for (const [k, v] of aplanar(actual ?? {}).slice(0, 14)) {
            if (v === null || v === undefined || v === '' || OCULTOS.has(k) || (typeof v === 'object')) continue;
            campos.push({ etiqueta: etiquetaCampo(k), antes: await textoValor(k, v) });
        }
        for (const [k, v] of cuerpo) campos.push({ etiqueta: etiquetaCampo(k), antes: await textoValor(k, v) });
    } else if (c.metodo === 'PUT' && c.fusionar !== false) {
        const previo = Object.fromEntries(aplanar((await leerActual(c.ruta).catch(() => null)) ?? {}));
        for (const [k, v] of cuerpo) {
            if (k === 'id') continue;
            campos.push({ etiqueta: etiquetaCampo(k), antes: k in previo ? await textoValor(k, previo[k]) : undefined, despues: await textoValor(k, v) });
        }
        const contexto = previo.nombreCompleto ?? previo.razonSocial ?? (previo.nombres ? `${previo.nombres} ${previo.apellidos ?? ''}`.trim() : undefined) ?? previo.nombre ?? previo.nombreFamilia;
        if (contexto) campos.unshift({ etiqueta: 'Registro', despues: String(contexto) });
    } else {
        for (const [k, v] of cuerpo) {
            if (v === null || v === undefined || v === '') continue;
            campos.push({ etiqueta: etiquetaCampo(k), despues: await textoValor(k, v) });
        }
    }
    if (c.adjunto) campos.push({ etiqueta: 'Archivo', despues: c.adjunto });

    return { accion: `${c.metodo} ${c.ruta}`, tipo, titulo, campos, advertencia: advertencias.join(' ') || undefined };
};

// La ficha de una persona acepta fotos de hasta 5 MB; si la original pesa más, se sube la versión reducida.
const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const contenidoArchivo = (a: Adjunto, ruta: string) => {
    if (a.tipo === 'imagen' && a.bytes > MAX_FOTO_BYTES && /\/foto$/.test(ruta) && a.paraModelo.startsWith('data:image/jpeg')) {
        return { nombre: a.nombre.replace(/\.[^.]+$/, '') + '.jpg', tipo: 'image/jpeg', base64: a.paraModelo.slice(a.paraModelo.indexOf(',') + 1) };
    }
    return { nombre: a.nombre, tipo: a.mime, base64: a.base64 };
};

export const ejecutarCambio = async (c: CambioPropuesto, archivo: (nombre: string) => Adjunto | undefined, signal?: AbortSignal) => {
    const args: Record<string, unknown> = { metodo: c.metodo, ruta: c.ruta };
    if (c.cuerpo) args.cuerpo = c.cuerpo;
    if (c.query) args.query = c.query;
    if (c.fusionar !== undefined) args.fusionar = c.fusionar;
    if (c.adjunto) {
        const a = archivo(c.adjunto);
        if (!a) throw new Error(`No encuentro el archivo adjunto «${c.adjunto}» en este chat; vuelve a adjuntarlo.`);
        args.archivo = { ...contenidoArchivo(a, c.ruta), ...(c.campoArchivo ? { campo: c.campoArchivo } : {}) };
    }
    const r = await llamarMcp('modificar_api', args, signal);
    memo.clear();
    if (r.error) throw new Error(r.texto || 'La API rechazó el cambio.');
    const respuesta = (r.json as any)?.respuesta;
    const id = respuesta?.id ?? respuesta?.id_ingreso ?? respuesta?.idIngreso;
    return { mensaje: id ? `Listo (ID ${id})` : (respuesta?.mensaje || 'Listo'), respuesta };
};
