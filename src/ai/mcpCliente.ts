import { API_ORIGIN, requestJson } from '../api/apiService';

// Cliente del servidor MCP del backend (/mcp). El Dashboard AI usa las mismas herramientas que Claude u
// otros asistentes: la API completa con los permisos de quien inició sesión, sin un catálogo propio.

export interface HerramientaMcp {
    name: string;
    title?: string;
    description: string;
    inputSchema: Record<string, any>;
    annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
}

export interface ResultadoMcp { texto: string; error: boolean; json: unknown }

let siguienteId = 1;

const rpc = async <T>(method: string, params: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> => {
    const data = await requestJson<any>(`${API_ORIGIN}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: siguienteId++, method, params }),
        signal
    });
    if (data?.error) throw new Error(data.error.message ?? 'El servidor MCP respondió con un error.');
    return data?.result as T;
};

let herramientas: Promise<HerramientaMcp[]> | null = null;

export const herramientasMcp = () => {
    herramientas ??= rpc<{ tools: HerramientaMcp[] }>('tools/list')
        .then(r => r.tools ?? [])
        .catch(error => { herramientas = null; throw error; });
    return herramientas;
};

export const llamarMcp = async (nombre: string, argumentos: Record<string, unknown>, signal?: AbortSignal): Promise<ResultadoMcp> => {
    const r = await rpc<{ content?: { type: string; text?: string }[]; isError?: boolean }>('tools/call', { name: nombre, arguments: argumentos }, signal);
    const texto = (r?.content ?? []).filter(c => c.type === 'text').map(c => c.text ?? '').join('\n');
    let json: unknown = null;
    try { json = JSON.parse(texto); } catch { json = null; }
    return { texto, error: Boolean(r?.isError), json };
};
