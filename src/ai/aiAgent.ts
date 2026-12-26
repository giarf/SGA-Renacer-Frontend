import { accesos, accesosSinComprobar, esAdmin } from '../auth/accesos';
import { authService } from '../auth/authService';
import { partesParaModelo, type Adjunto, type ParteAdjunto } from './adjuntos';
import { construirVista, ejecutarCambio, limpiarCacheCambios, validarCambios, type CambioPropuesto, type Confirmacion } from './aiCambios';
import type { AiSettings } from './aiSettings';
import { herramientasMcp, llamarMcp } from './mcpCliente';
import { DATASETS, buscarDataset, cargarDataset, limpiarCacheDatasets } from './datasets';
import { ejecutarConsulta, normalizarTexto, type Consulta, type Fila, type ResultadoConsulta } from './queryEngine';

export type TipoVisualizacion = 'kpi' | 'barras' | 'barras_horizontales' | 'lineas' | 'torta' | 'tabla';
export type FormatoValor = 'numero' | 'moneda' | 'porcentaje';

export interface Visualizacion {
    id: string;
    tipo: TipoVisualizacion;
    titulo: string;
    subtitulo?: string;
    x?: string;
    y: string[];
    formato: FormatoValor;
    consulta: Consulta;
    resultado: ResultadoConsulta;
}

export type ParteMensaje = ParteAdjunto;

export interface MensajeChat {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | ParteMensaje[] | null;
    tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
    tool_call_id?: string;
}

export interface CallbacksAgente {
    onPaso: (texto: string) => void;
    onVisualizacion: (visualizacion: Visualizacion) => void;
    onTexto: (markdown: string) => void;
    // Muestra la tarjeta de confirmación. Resuelve con la confirmación (la instancia que la UI
    // observa, para reflejar los resultados) sólo si el usuario aprueba; si no, null.
    onConfirmacion: (confirmacion: Confirmacion) => Promise<Confirmacion | null>;
    // Archivo adjunto en este chat, por nombre, para subirlo al SGA.
    adjunto: (nombre: string) => Adjunto | undefined;
}

const MAX_ITERACIONES = 24;
const CAMPOS_SIN_EJEMPLOS = new Set(['nombre', 'beneficiario', 'padrino', 'destino', 'jefeHogar', 'descripcion', 'llegada', 'id', 'personaId', 'beneficiarioId']);

const esquemaConsulta = {
    type: 'object',
    properties: {
        dataset: { type: 'string', enum: DATASETS.map(d => d.nombre) },
        filtros: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    campo: { type: 'string' },
                    op: { type: 'string', enum: ['eq', 'neq', 'contains', 'not_contains', 'gt', 'gte', 'lt', 'lte', 'in', 'between', 'is_null', 'not_null'] },
                    valor: { description: "Valor a comparar. Lista para 'in' y [desde, hasta] para 'between'. Fechas como 'YYYY-MM-DD'." }
                },
                required: ['campo', 'op']
            }
        },
        agrupar: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    campo: { type: 'string' },
                    periodo: { type: 'string', enum: ['dia', 'semana', 'mes', 'anio'], description: 'Sólo para campos fecha' },
                    alias: { type: 'string' }
                },
                required: ['campo']
            }
        },
        metricas: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    op: { type: 'string', enum: ['count', 'count_distinct', 'sum', 'avg', 'min', 'max'] },
                    campo: { type: 'string' },
                    alias: { type: 'string', description: 'Nombre legible de la columna resultante, por ejemplo "Niños atendidos"' }
                },
                required: ['op']
            }
        },
        columnas: { type: 'array', items: { type: 'string' }, description: 'Sin agrupar ni métricas: columnas a listar' },
        orden: {
            type: 'array',
            items: { type: 'object', properties: { campo: { type: 'string' }, dir: { type: 'string', enum: ['asc', 'desc'] } }, required: ['campo'] }
        },
        limite: { type: 'number' }
    },
    required: ['dataset']
};

// Herramientas que se ejecutan en el navegador: análisis sobre los datasets y la propuesta de cambios.
// El resto (consultar_api, listar_operaciones, quien_soy, campañas) viene del servidor MCP del backend.
const HERRAMIENTAS_LOCALES = [
    {
        type: 'function',
        function: {
            name: 'proponer_cambios',
            description: 'Propone uno o varios cambios en el SGA (crear, modificar, anular, eliminar, subir archivos). Cada cambio es una llamada a la API como en listar_operaciones. El usuario ve una vista previa y debe confirmarlos; devuelve si los aprobó y el resultado de cada uno. Agrupa en una sola llamada todos los cambios de una misma tarea (por ejemplo, todas las filas de una planilla).',
            parameters: {
                type: 'object',
                properties: {
                    resumen: { type: 'string', description: 'Una frase que explique qué se hará y por qué' },
                    cambios: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                metodo: { type: 'string', enum: ['POST', 'PUT', 'PATCH', 'DELETE'] },
                                ruta: { type: 'string', description: 'Ruta concreta, p. ej. /api/personas/12' },
                                cuerpo: { type: 'object', description: 'Cuerpo JSON (en PUT basta con los campos que cambian)' },
                                query: { type: 'object' },
                                fusionar: { type: 'boolean', description: 'Solo PUT: false para enviar el cuerpo completo tal cual' },
                                adjunto: { type: 'string', description: 'Nombre exacto de un archivo adjuntado en el chat, para subirlo (foto de persona, boleta)' },
                                campoArchivo: { type: 'string', description: 'Campo del formulario para el archivo; por defecto foto o boleta según la ruta' }
                            },
                            required: ['metodo', 'ruta']
                        }
                    }
                },
                required: ['resumen', 'cambios']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'describir_dataset',
            description: 'Devuelve los campos reales de un dataset, la cantidad de filas y los valores más frecuentes de cada campo. Úsala antes de filtrar por texto para conocer los nombres exactos (por ejemplo cómo se llama el evento de Fiestas Patrias).',
            parameters: { type: 'object', properties: { dataset: { type: 'string', enum: DATASETS.map(d => d.nombre) } }, required: ['dataset'] }
        }
    },
    {
        type: 'function',
        function: {
            name: 'consultar',
            description: 'Ejecuta una consulta (filtros, agrupaciones y métricas) y devuelve hasta 60 filas del resultado. Úsala para obtener las cifras antes de responder.',
            parameters: esquemaConsulta
        }
    },
    {
        type: 'function',
        function: {
            name: 'mostrar',
            description: 'Muestra una visualización en el panel del administrador. La consulta se ejecuta en el navegador con los datos reales. Usa kpi para una cifra única, barras para comparar categorías, barras_horizontales si hay más de 7 categorías o nombres largos, lineas para evolución en el tiempo, torta sólo para partes de un total con 6 o menos categorías, y tabla para listados.',
            parameters: {
                type: 'object',
                properties: {
                    tipo: { type: 'string', enum: ['kpi', 'barras', 'barras_horizontales', 'lineas', 'torta', 'tabla'] },
                    titulo: { type: 'string' },
                    subtitulo: { type: 'string' },
                    consulta: esquemaConsulta,
                    x: { type: 'string', description: 'Columna del resultado para el eje de categorías o tiempo' },
                    y: { type: 'array', items: { type: 'string' }, description: 'Columnas numéricas del resultado a graficar (máximo 3)' },
                    formato: { type: 'string', enum: ['numero', 'moneda', 'porcentaje'] }
                },
                required: ['tipo', 'titulo', 'consulta']
            }
        }
    }
];

const rolUsuario = () => {
    if (esAdmin.value) return 'administrador (puede todo, incluido borrar, anular y administrar cuentas y usuarios)';
    const compartido = accesosSinComprobar.value ? 'no se pudo comprobar en este momento' : [
        accesos.secciones.length && `secciones ${accesos.secciones.join(', ')}`,
        accesos.eventos.length && `eventos de asistencia con ID ${accesos.eventos.join(', ')}`,
        accesos.campanas.length && `campañas con ID ${accesos.campanas.join(', ')}`
    ].filter(Boolean).join('; ') || 'nada por ahora';
    return `miembro (operación diaria). Un administrador compartió con esta cuenta: ${compartido}. Dentro de lo compartido puede lo mismo que un administrador, incluido borrar. Fuera de eso no puede borrar, anular, editar ingresos o egresos, crear eventos o campañas, compartir accesos ni administrar cuentas o usuarios. Los datasets solo incluyen lo que puede ver: si faltan eventos, campañas, saldos, familias o datos de las fichas, dilo y sugiere pedir a un administrador que los comparta; no lo presentes como cero ni como el total de la fundación`;
};

const promptSistema = () => `Eres el asistente de datos y operaciones de la Fundación Familia Renacer dentro del sistema SGA. Respondes en español de Chile, claro y breve, a personas que no son técnicas. Puedes analizar datos y hacer en el SGA todo lo que la cuenta del usuario permite.
Hoy es ${new Date().toISOString().slice(0, 10)}. Usuario: ${authService.displayName}, rol ${rolUsuario()}.

Datasets disponibles:
${DATASETS.map(d => `- ${d.nombre}: ${d.descripcion}\n  Campos: ${d.campos.map(c => `${c.nombre} (${c.tipo})`).join(', ')}`).join('\n')}

Cómo trabajar:
1. Si la pregunta menciona un evento, campaña, etiqueta o categoría por nombre, primero usa describir_dataset para encontrar el valor exacto; luego filtra con 'contains' o 'in' usando esos valores. "Fiestas Patrias" puede llamarse "Fonda", "18 de septiembre", "Dieciocho", etc.
2. Calcula las cifras con consultar. Nunca inventes números: todo dato que menciones debe salir de una consulta.
3. Cuando la respuesta sea una cifra, un ranking, una comparación o una evolución, llama a mostrar (puedes llamarla varias veces para armar un pequeño tablero). Para personas únicas usa count_distinct sobre personaId o beneficiarioId. Pon alias legibles a las métricas.
4. "Niños" significa grupoEtario 'Niño/a (0-12)' salvo que el usuario indique otra edad; menciona cuántos registros no tienen fecha de nacimiento si eso afecta el resultado.
5. Excluye egresos o ingresos con estado anulado salvo que pidan lo contrario.
6. Responde en Markdown: negritas para cifras clave, listas cortas y tablas Markdown para listados pequeños (hasta ~15 filas). Para listados más largos usa mostrar con tipo tabla. Termina con 1 a 4 frases que resuman el hallazgo. No menciones las herramientas.

Operar el SGA (la misma API que usa la web):
- listar_operaciones dice qué se puede hacer, con un cuerpo de ejemplo y si la cuenta tiene permiso. Revísala antes de un cambio que no hayas hecho antes en este chat.
- consultar_api lee cualquier dato (GET). Para buscar personas o instituciones por nombre o RUT usa /api/entidades con query q. Para campañas también tienes listar_campanas, ver_campana, resumen_campana y buscar_en_campanas.
- Todo cambio va por proponer_cambios; el usuario lo confirma antes de que se ejecute. Si una operación requiere un permiso que la cuenta no tiene, no la propongas: explícalo.

Archivos adjuntos: el usuario puede adjuntar fotos, PDF, planillas o texto. Léelos con cuidado (boletas, listas escritas a mano, planillas de personas o donaciones).
- Para cargar una planilla o lista: busca primero cada persona o ítem con consultar_api para no duplicar; muestra en una tabla qué vas a crear y qué ya existe, con los datos dudosos marcados; luego propone todos los cambios juntos.
- Para guardar el archivo en el SGA (foto de una persona, boleta de una compra) usa adjunto con su nombre exacto en proponer_cambios; el archivo se envía al confirmar.
- Si una imagen no se lee bien, dilo y pregunta en vez de adivinar.

Reglas para cambios:
- Los accesos compartidos no se manejan desde el chat: no propongas compartir, cambiar el vencimiento ni sacar a nadie (/api/accesos). Indica que un administrador lo hace con el botón Compartir del evento, la campaña o la sección.
- Nunca digas que algo se creó, modificó o eliminó si proponer_cambios no devolvió aprobado=true y ok=true para ese cambio.
- Usa consultar_api para obtener los IDs reales; nunca inventes IDs. Si hay varias coincidencias posibles, pregunta cuál es antes de proponer.
- Si falta un dato obligatorio que no puedes deducir, pregúntalo. Las fechas por defecto son hoy.
- Para el responsable interno de ingresos y egresos, busca a la persona del usuario actual (${authService.displayName}) con consultar_api.
- Si el usuario rechaza, no vuelvas a proponer lo mismo; pregunta qué quiere ajustar.`;


const ejemplosCampo = (filas: Fila[], campo: string) => {
    const conteo = new Map<string, number>();
    const numeros: number[] = [];
    filas.forEach(fila => {
        const valor = fila[campo];
        const valores = Array.isArray(valor) ? valor : [valor];
        valores.forEach(v => {
            if (v === null || v === undefined || v === '') return;
            if (typeof v === 'number') numeros.push(v);
            conteo.set(String(v), (conteo.get(String(v)) ?? 0) + 1);
        });
    });
    if (numeros.length && numeros.length === [...conteo.values()].reduce((a, b) => a + b, 0)) {
        return { min: Math.min(...numeros), max: Math.max(...numeros), conDato: numeros.length };
    }
    const ordenados = [...conteo.entries()].sort((a, b) => b[1] - a[1]);
    if (ordenados.length && /^\d{4}-\d{2}-\d{2}/.test(ordenados[0]?.[0] ?? '')) {
        const fechas = ordenados.map(([v]) => v.slice(0, 10)).sort();
        return { desde: fechas[0], hasta: fechas[fechas.length - 1] };
    }
    return { distintos: ordenados.length, frecuentes: Object.fromEntries(ordenados.slice(0, 60)) };
};

const describirDataset = async (nombre: string) => {
    const definicion = buscarDataset(nombre);
    if (!definicion) throw new Error(`Dataset desconocido: ${nombre}`);
    const filas = await cargarDataset(nombre);
    const dinamicos = [...new Set(filas.flatMap(f => Object.keys(f)).filter(k => k.startsWith('col:')))];
    const campos = [
        ...definicion.campos.map(c => ({ ...c })),
        ...dinamicos.map(nombreCampo => ({ nombre: nombreCampo, tipo: 'dinamico', descripcion: 'Columna personalizada' }))
    ];
    return {
        dataset: nombre,
        filas: filas.length,
        campos: campos.map(c => ({ ...c, ...(CAMPOS_SIN_EJEMPLOS.has(c.nombre) ? {} : { resumen: ejemplosCampo(filas, c.nombre) }) }))
    };
};

const validarCampos = async (consulta: Consulta) => {
    const filas = await cargarDataset(consulta.dataset);
    const definicion = buscarDataset(consulta.dataset)!;
    const conocidos = new Set([...definicion.campos.map(c => c.nombre), ...filas.flatMap(f => Object.keys(f))]);
    const usados = [
        ...(consulta.filtros ?? []).map(f => f.campo),
        ...(consulta.agrupar ?? []).map(a => a.campo),
        ...(consulta.metricas ?? []).map(m => m.campo).filter((c): c is string => Boolean(c))
    ];
    const desconocidos = usados.filter(c => !conocidos.has(c));
    if (desconocidos.length) {
        const sugerencias = desconocidos.map(c => {
            const parecido = [...conocidos].find(k => normalizarTexto(k).includes(normalizarTexto(c)) || normalizarTexto(c).includes(normalizarTexto(k)));
            return parecido ? `${c} (¿quisiste decir ${parecido}?)` : c;
        });
        throw new Error(`Campos inexistentes en ${consulta.dataset}: ${sugerencias.join(', ')}`);
    }
    return filas;
};

export const ejecutarConsultaSegura = async (consulta: Consulta) => ejecutarConsulta(await validarCampos(consulta), consulta);

const PASOS_MCP: Record<string, string> = {
    quien_soy: 'Revisando tu cuenta', listar_operaciones: 'Revisando qué se puede hacer', listar_campanas: 'Buscando campañas',
    ver_campana: 'Revisando la campaña', resumen_campana: 'Resumiendo la campaña', buscar_en_campanas: 'Buscando en campañas'
};

const textoPaso = (nombre: string, args: any) => {
    if (nombre === 'describir_dataset') return `Revisando ${String(args?.dataset ?? 'datos').replace(/_/g, ' ')}`;
    if (nombre === 'consultar') return `Calculando sobre ${String(args?.dataset ?? 'datos').replace(/_/g, ' ')}`;
    if (nombre === 'consultar_api') return `Consultando ${String(args?.ruta ?? '').replace(/^\/api\//, '').split(/[/?]/)[0]?.replace(/-/g, ' ') || 'datos'}${args?.query?.q ? ` «${args.query.q}»` : ''}`;
    if (nombre === 'proponer_cambios') return 'Esperando tu confirmación';
    if (nombre === 'mostrar') return `Dibujando «${args?.titulo ?? 'visualización'}»`;
    return PASOS_MCP[nombre] ?? 'Trabajando';
};

// Un KPI usa la columna de su métrica aunque no tenga dato, para mostrar «—» en vez de una tarjeta sin cifra.
const columnaKpi = ({ agrupar = [], metricas = [] }: Consulta, { columnas }: ResultadoConsulta) =>
    agrupar.length || metricas.length ? columnas[agrupar.length] : columnas[columnas.length - 1];

const elegirEjes = (resultado: ResultadoConsulta, x?: string, y?: string[]) => {
    const numericas = resultado.columnas.filter(c => resultado.filas.some(f => typeof f[c] === 'number'));
    const ejeX = x && resultado.columnas.includes(x) ? x : resultado.columnas.find(c => !numericas.includes(c));
    const ejeY = (y ?? []).filter(c => resultado.columnas.includes(c));
    return { x: ejeX, y: (ejeY.length ? ejeY : numericas.filter(c => c !== ejeX)).slice(0, 3) };
};

const proponerCambios = async (args: { resumen?: string; cambios: CambioPropuesto[] }, callbacks: CallbacksAgente, signal: AbortSignal) => {
    validarCambios(args.cambios);
    const faltantes = args.cambios.filter(c => c.adjunto && !callbacks.adjunto(c.adjunto)).map(c => c.adjunto);
    if (faltantes.length) throw new Error(`No hay archivos adjuntos con estos nombres: ${faltantes.join(', ')}.`);
    const confirmacion: Confirmacion = {
        id: crypto.randomUUID(),
        resumen: args.resumen ?? '',
        operaciones: await Promise.all(args.cambios.map(construirVista)),
        estado: 'pendiente'
    };
    const aprobada = await callbacks.onConfirmacion(confirmacion);
    if (!aprobada) return { aprobado: false, mensaje: 'El usuario rechazó los cambios. No se realizó ninguno.' };

    const resultados = [];
    for (const [i, cambio] of args.cambios.entries()) {
        const vista = aprobada.operaciones[i]!;
        try {
            const { mensaje, respuesta } = await ejecutarCambio(cambio, nombre => callbacks.adjunto(nombre), signal);
            vista.resultado = { ok: true, mensaje };
            resultados.push({ cambio: `${cambio.metodo} ${cambio.ruta}`, ok: true, respuesta });
        } catch (error) {
            vista.resultado = { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
            resultados.push({ cambio: `${cambio.metodo} ${cambio.ruta}`, ...vista.resultado });
        }
    }
    aprobada.estado = 'completada';
    limpiarCacheDatasets();
    return { aprobado: true, resultados };
};

// Las respuestas del MCP pueden ser largas (listados de la API); se recortan para no llenar el contexto.
const MAX_RESULTADO = 40_000;
const recortarResultado = (texto: string) => texto.length <= MAX_RESULTADO ? texto : `${texto.slice(0, MAX_RESULTADO)}\n[…recortado: usa buscar, campos o un limite menor]`;

const ejecutarHerramienta = async (nombre: string, args: any, callbacks: CallbacksAgente, signal: AbortSignal): Promise<unknown> => {
    if (nombre === 'describir_dataset') return describirDataset(args.dataset);
    if (nombre === 'proponer_cambios') return proponerCambios(args, callbacks, signal);

    if (nombre === 'consultar') {
        const resultado = await ejecutarConsultaSegura(args as Consulta);
        return { columnas: resultado.columnas, total: resultado.total, filas: resultado.filas.slice(0, 60) };
    }

    if (nombre === 'mostrar') {
        const resultado = await ejecutarConsultaSegura(args.consulta as Consulta);
        const ejes = elegirEjes(resultado, args.x, args.y);
        const kpi = args.tipo === 'kpi' && !ejes.y.length ? columnaKpi(args.consulta, resultado) : undefined;
        if (kpi) ejes.y = [kpi];
        callbacks.onVisualizacion({
            id: crypto.randomUUID(),
            tipo: args.tipo,
            titulo: args.titulo,
            subtitulo: args.subtitulo,
            x: ejes.x,
            y: ejes.y,
            formato: args.formato ?? 'numero',
            consulta: args.consulta,
            resultado
        });
        return { ok: true, filas: resultado.total, vistaPrevia: resultado.filas.slice(0, 10) };
    }

    // Las escrituras del MCP pasan siempre por proponer_cambios, para que el usuario las confirme.
    if (nombre === 'modificar_api') throw new Error('Usa proponer_cambios para cualquier cambio.');
    const r = await llamarMcp(nombre, args ?? {}, signal);
    return r.error ? { error: r.texto } : recortarResultado(r.texto);
};

// Herramientas del MCP, sin las de escritura (que el chat usa vía proponer_cambios).
const herramientasModelo = async () => {
    const remotas = (await herramientasMcp())
        .filter(h => h.annotations?.readOnlyHint !== false)
        .map(h => ({ type: 'function', function: { name: h.name, description: h.description, parameters: h.inputSchema } }));
    return [...HERRAMIENTAS_LOCALES, ...remotas];
};

const llamarModelo = async (settings: AiSettings, mensajes: MensajeChat[], tools: unknown[], signal: AbortSignal) => {
    const response = await fetch(`${settings.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
        body: JSON.stringify({ model: settings.model, messages: mensajes, tools, tool_choice: 'auto', temperature: 0.1 }),
        signal
    });
    const raw = await response.text();
    let data: any = null;
    try { data = JSON.parse(raw); } catch { data = null; }
    if (!response.ok) {
        const detalle = data?.error?.message ?? data?.message ?? raw.slice(0, 200);
        if (response.status === 401) throw new Error('La API key no es válida o expiró. Revísala en Configurar IA.');
        if (/image|vision|multimodal|file|content.*(type|part)/i.test(String(detalle)) && mensajes.some(m => Array.isArray(m.content))) {
            throw new Error(`El modelo ${settings.model} no acepta este tipo de archivo (${detalle}). Prueba con un modelo que lea imágenes y PDF, como gpt-4.1-mini, o adjunta la planilla en Excel o CSV.`);
        }
        throw new Error(`El proveedor de IA respondió ${response.status}: ${detalle || response.statusText}`);
    }
    const mensaje = data?.choices?.[0]?.message;
    if (!mensaje) throw new Error('El proveedor de IA devolvió una respuesta vacía.');
    return mensaje as MensajeChat;
};

export const nuevoHistorial = (): MensajeChat[] => [{ role: 'system', content: promptSistema() }];

// Los chats guardados conservan su historial; se refresca el prompt (fecha, acciones) al continuar.
const conPromptActual = (historial: MensajeChat[]) => {
    if (historial[0]?.role === 'system') historial[0] = { role: 'system', content: promptSistema() };
    else historial.unshift({ role: 'system', content: promptSistema() });
};

// Si una consulta se interrumpió, las llamadas a herramientas quedan sin respuesta y el
// proveedor rechazaría el historial; se completan como interrumpidas.
const repararHistorial = (historial: MensajeChat[]) => {
    const respondidas = new Set(historial.filter(m => m.role === 'tool').map(m => m.tool_call_id));
    for (let i = historial.length - 1; i >= 0; i--) {
        const pendientes = (historial[i]!.tool_calls ?? []).filter(t => !respondidas.has(t.id));
        if (!pendientes.length) continue;
        let fin = i + 1;
        while (historial[fin]?.role === 'tool') fin++;
        historial.splice(fin, 0, ...pendientes.map(t => ({ role: 'tool' as const, tool_call_id: t.id, content: JSON.stringify({ error: 'Interrumpido por el usuario; no se realizó ninguna acción.' }) })));
    }
};

export const preguntar = async (
    settings: AiSettings,
    historial: MensajeChat[],
    pregunta: string,
    adjuntos: Adjunto[],
    callbacks: CallbacksAgente,
    signal: AbortSignal
): Promise<string> => {
    conPromptActual(historial);
    repararHistorial(historial);
    limpiarCacheCambios();
    historial.push({ role: 'user', content: adjuntos.length ? [{ type: 'text', text: pregunta || 'Revisa los archivos adjuntos.' }, ...partesParaModelo(adjuntos)] : pregunta });
    callbacks.onPaso('Conectando con el SGA');
    const tools = await herramientasModelo();

    for (let iteracion = 0; iteracion < MAX_ITERACIONES; iteracion++) {
        callbacks.onPaso(iteracion === 0 ? 'Pensando' : 'Analizando resultados');
        const mensaje = await llamarModelo(settings, historial, tools, signal);
        historial.push({ role: 'assistant', content: mensaje.content ?? null, ...(mensaje.tool_calls?.length ? { tool_calls: mensaje.tool_calls } : {}) });

        const texto = typeof mensaje.content === 'string' ? mensaje.content.trim() : '';
        if (!mensaje.tool_calls?.length) return texto || 'Listo.';
        if (texto) callbacks.onTexto(texto);

        for (const llamada of mensaje.tool_calls) {
            let resultado: unknown;
            try {
                const args = JSON.parse(llamada.function.arguments || '{}');
                callbacks.onPaso(textoPaso(llamada.function.name, args));
                resultado = await ejecutarHerramienta(llamada.function.name, args, callbacks, signal);
            } catch (error) {
                resultado = { error: error instanceof Error ? error.message : String(error) };
            }
            historial.push({ role: 'tool', tool_call_id: llamada.id, content: typeof resultado === 'string' ? resultado : JSON.stringify(resultado) });
        }
    }

    return 'La pregunta requirió demasiados pasos. Intenta dividirla en preguntas más simples.';
};
