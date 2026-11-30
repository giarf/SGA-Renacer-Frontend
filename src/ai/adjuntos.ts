// Archivos que el usuario adjunta al Dashboard AI. Las imágenes y los PDF se envían al modelo para que los
// lea (boletas, listas escritas a mano, fichas); las planillas se convierten a CSV en el navegador. El archivo
// original queda en memoria para poder subirlo al SGA (foto de una persona, boleta de una compra).

export type TipoAdjunto = 'imagen' | 'pdf' | 'planilla' | 'texto';

export interface Adjunto {
    id: string;
    nombre: string;
    tipo: TipoAdjunto;
    mime: string;
    bytes: number;
    // Contenido original en base64 (sin el prefijo data:), para subirlo con modificar_api.
    base64: string;
    // Lo que ve el modelo: data URL de la imagen (reducida) o del PDF, o el texto/CSV.
    paraModelo: string;
    vistaPrevia?: string;
    nota?: string;
}

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ADJUNTOS = 8;
const MAX_LADO_IMAGEN = 1600;
const MAX_CARACTERES_TEXTO = 120_000;
export const ACEPTA = 'image/*,application/pdf,.pdf,.xlsx,.xls,.ods,.csv,.tsv,.txt,.json,.md';

const EXT_PLANILLA = /\.(xlsx|xls|ods|csv|tsv)$/i;
const EXT_TEXTO = /\.(txt|json|md)$/i;

const leerDataUrl = (archivo: Blob) => new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error ?? new Error('No se pudo leer el archivo.'));
    lector.readAsDataURL(archivo);
});

const base64De = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

// Reduce las fotos del celular (a menudo de 4000 px) para que el modelo las reciba rápido y barato.
const reducirImagen = async (archivo: File): Promise<string> => {
    const original = await leerDataUrl(archivo);
    try {
        const bitmap = await createImageBitmap(archivo);
        const escala = Math.min(1, MAX_LADO_IMAGEN / Math.max(bitmap.width, bitmap.height));
        if (escala === 1 && archivo.size < 1_500_000 && /^image\/(jpeg|png|webp)$/.test(archivo.type)) return original;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * escala);
        canvas.height = Math.round(bitmap.height * escala);
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return canvas.toDataURL('image/jpeg', 0.85);
    } catch {
        // Formatos que el navegador no decodifica (p. ej. HEIC en algunos equipos): se envía tal cual.
        return original;
    }
};

const planillaATexto = async (archivo: File): Promise<{ texto: string; nota?: string }> => {
    const XLSX = await import('xlsx');
    const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true });
    const partes = libro.SheetNames.map(nombre => {
        const csv = XLSX.utils.sheet_to_csv(libro.Sheets[nombre]!, { blankrows: false, dateNF: 'yyyy-mm-dd' });
        return libro.SheetNames.length > 1 ? `### Hoja «${nombre}»\n${csv}` : csv;
    });
    const texto = partes.join('\n\n');
    if (texto.length <= MAX_CARACTERES_TEXTO) return { texto };
    return { texto: texto.slice(0, MAX_CARACTERES_TEXTO), nota: `La planilla es muy grande; se enviaron los primeros ${MAX_CARACTERES_TEXTO.toLocaleString('es-CL')} caracteres.` };
};

export const tamanoLegible = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const leerAdjunto = async (archivo: File): Promise<Adjunto> => {
    if (archivo.size > MAX_BYTES) throw new Error(`«${archivo.name}» pesa ${tamanoLegible(archivo.size)}; el máximo es ${tamanoLegible(MAX_BYTES)}.`);
    if (!archivo.size) throw new Error(`«${archivo.name}» está vacío.`);
    const dataUrl = await leerDataUrl(archivo);
    const base = { id: crypto.randomUUID(), nombre: archivo.name, mime: archivo.type || 'application/octet-stream', bytes: archivo.size, base64: base64De(dataUrl) };

    if (archivo.type.startsWith('image/')) {
        const reducida = await reducirImagen(archivo);
        return { ...base, tipo: 'imagen', paraModelo: reducida, vistaPrevia: reducida };
    }
    if (archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)) {
        return { ...base, mime: 'application/pdf', tipo: 'pdf', paraModelo: `data:application/pdf;base64,${base.base64}` };
    }
    if (EXT_PLANILLA.test(archivo.name) || /spreadsheet|excel|csv/.test(archivo.type)) {
        const { texto, nota } = await planillaATexto(archivo);
        return { ...base, tipo: 'planilla', paraModelo: texto, nota };
    }
    if (EXT_TEXTO.test(archivo.name) || archivo.type.startsWith('text/')) {
        const texto = await archivo.text();
        return { ...base, tipo: 'texto', paraModelo: texto.slice(0, MAX_CARACTERES_TEXTO), nota: texto.length > MAX_CARACTERES_TEXTO ? 'Texto recortado por tamaño.' : undefined };
    }
    throw new Error(`No sé leer «${archivo.name}». Adjunta imágenes, PDF, planillas (Excel, CSV) o texto.`);
};

export type ParteAdjunto =
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }
    | { type: 'file'; file: { filename: string; file_data: string } };

// Partes del mensaje para un proveedor compatible con OpenAI.
export const partesParaModelo = (adjuntos: Adjunto[]): ParteAdjunto[] => adjuntos.flatMap((a): ParteAdjunto[] => {
    const encabezado = `[Adjunto «${a.nombre}» (${a.tipo}, ${tamanoLegible(a.bytes)})${a.nota ? ` — ${a.nota}` : ''}. Para subirlo al SGA usa adjunto: "${a.nombre}" en proponer_cambios.]`;
    if (a.tipo === 'imagen') return [{ type: 'text', text: encabezado }, { type: 'image_url', image_url: { url: a.paraModelo } }];
    if (a.tipo === 'pdf') return [{ type: 'text', text: encabezado }, { type: 'file', file: { filename: a.nombre, file_data: a.paraModelo } }];
    return [{ type: 'text', text: `${encabezado}\n\`\`\`${a.tipo === 'planilla' ? 'csv' : ''}\n${a.paraModelo}\n\`\`\`` }];
});
