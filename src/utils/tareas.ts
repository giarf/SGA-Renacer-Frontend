import type { AnclaTarea, EstadoTarea, Tarea } from '../types';

const dos = (n: number) => String(n).padStart(2, '0');

/** Duración compacta: "45 s", "12 min", "2 h 05 min". */
export const formatearDuracion = (segundos: number) => {
    const total = Math.max(0, Math.floor(segundos));
    if (total < 60) return `${total} s`;
    const minutos = Math.floor(total / 60);
    const horas = Math.floor(minutos / 60);
    return horas ? `${horas} h ${dos(minutos % 60)} min` : `${minutos} min`;
};

/** Duración con segundos para un temporizador en marcha: "0:00:45". */
export const formatearReloj = (segundos: number) => {
    const total = Math.max(0, Math.floor(segundos));
    return `${Math.floor(total / 3600)}:${dos(Math.floor(total / 60) % 60)}:${dos(total % 60)}`;
};

/** Suma lo transcurrido desde que llegó la respuesta, por cada temporizador activo. Los instantes son de performance.now(). */
export const segundosEnVivo = (segundos: number, activos: number, recibidaEn: number, ahora: number) =>
    segundos + activos * Math.max(0, Math.floor((ahora - recibidaEn) / 1000));

export const diaLocal = (fecha = new Date()) => `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;

/** Compara días locales YYYY-MM-DD como texto, sin pasar por UTC. */
export const situacionFechaLimite = (fecha: string, hoy = diaLocal()) =>
    fecha < hoy ? 'vencida' : fecha === hoy ? 'hoy' : 'proxima';

export const formatearDia = (fecha: string, hoy = diaLocal()) => {
    const [anio, mes, dia] = fecha.split('-').map(Number) as [number, number, number];
    return new Date(anio, mes - 1, dia).toLocaleDateString('es-CL', {
        day: 'numeric', month: 'short', ...(fecha.slice(0, 4) === hoy.slice(0, 4) ? {} : { year: 'numeric' })
    });
};

export const iniciales = (nombre: string) =>
    nombre.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || '?';

export type Columnas<T extends Tarea = Tarea> = Record<EstadoTarea, T[]>;

export interface Movimiento extends AnclaTarea {
    id: number;
    estado: EstadoTarea;
}

/** Ancla para dejar una tarjeta en `indice` entre las visibles de la columna, sin contar la propia tarjeta. */
export const calcularAncla = (vecinas: readonly number[], indice: number): AnclaTarea => {
    const siguiente = vecinas[indice];
    if (siguiente !== undefined) return { antesDe: siguiente, despuesDe: null };
    return { antesDe: null, despuesDe: vecinas[vecinas.length - 1] ?? null };
};

export const buscarTarea = <T extends Tarea>(columnas: Columnas<T>, id: number) =>
    Object.values(columnas).flat().find(t => t.id === id);

/** Devuelve las columnas con la tarjeta en su destino; `respuesta` la reemplaza por la versión del servidor. */
export const aplicarMovimiento = <T extends Tarea>(columnas: Columnas<T>, movimiento: Movimiento, respuesta?: T): Columnas<T> => {
    const tarea = respuesta ?? buscarTarea(columnas, movimiento.id);
    if (!tarea) return columnas;
    const resultado = Object.fromEntries(
        Object.entries(columnas).map(([estado, tareas]) => [estado, tareas.filter(t => t.id !== movimiento.id)])
    ) as Columnas<T>;
    const destino = resultado[movimiento.estado];
    const antes = destino.findIndex(t => t.id === movimiento.antesDe);
    const despues = destino.findIndex(t => t.id === movimiento.despuesDe);
    destino.splice(antes >= 0 ? antes : despues + 1, 0, { ...tarea, estado: movimiento.estado });
    return resultado;
};

/** Al fallar un movimiento se descartan también los que dependían de él; los demás siguen en cola. */
export const descartarMovimiento = (cola: readonly Movimiento[], fallido: Movimiento) => {
    const afectadas = new Set<number | null>([fallido.id]);
    return cola.filter(m => {
        if (m !== fallido && !afectadas.has(m.id) && !afectadas.has(m.antesDe) && !afectadas.has(m.despuesDe)) return true;
        afectadas.add(m.id);
        return false;
    });
};
