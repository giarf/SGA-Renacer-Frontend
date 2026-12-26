import { CircleCheck, CircleDashed, CircleDot, CircleEllipsis } from 'lucide-vue-next';
import type { Component, InjectionKey, Ref } from 'vue';
import type { EstadoTarea, PrioridadTarea, ResponsableTarea, Tarea, TipoVinculoTarea } from '../../types';

/** Tarea con el instante (performance.now) en que llegó, para avanzar su tiempo sin usar la hora del equipo. */
export type TareaRecibida<T extends Tarea = Tarea> = T & { recibidaEn: number };
export const recibir = <T extends Tarea>(tarea: T): TareaRecibida<T> => ({ ...tarea, recibidaEn: performance.now() });

/** Personas asignables, compartidas por el tablero, el panel y el formulario. */
export const DIRECTORIO: InjectionKey<{ responsables: Ref<ResponsableTarea[]>; error: Ref<string>; cargado: Ref<boolean>; cargar: () => Promise<void> }> = Symbol('directorio');

/** Ejecuta en orden las operaciones de tareas: ninguna empieza antes de que termine la anterior. */
export type EnSerie = <T>(operacion: () => Promise<T>) => Promise<T>;
export const crearSerie = (): EnSerie => {
    let ultima: Promise<unknown> = Promise.resolve();
    return operacion => {
        const actual = ultima.then(operacion);
        ultima = actual.catch(() => undefined);
        return actual;
    };
};

export const ESTADOS: { id: EstadoTarea; nombre: string; icono: Component }[] = [
    { id: 'pendiente', nombre: 'Por hacer', icono: CircleDashed },
    { id: 'en_curso', nombre: 'En curso', icono: CircleDot },
    { id: 'lista_para_verificar', nombre: 'Lista para verificar', icono: CircleEllipsis },
    { id: 'cerrada', nombre: 'Cerrada', icono: CircleCheck }
];
export const NOMBRE_ESTADO = Object.fromEntries(ESTADOS.map(e => [e.id, e.nombre])) as Record<EstadoTarea, string>;

export const PRIORIDADES: { id: PrioridadTarea; nombre: string }[] = [
    { id: 'urgente', nombre: 'Urgente' },
    { id: 'alta', nombre: 'Alta' },
    { id: 'media', nombre: 'Media' },
    { id: 'baja', nombre: 'Baja' },
    { id: 'sin_prioridad', nombre: 'Sin prioridad' }
];
export const NOMBRE_PRIORIDAD = Object.fromEntries(PRIORIDADES.map(p => [p.id, p.nombre])) as Record<PrioridadTarea, string>;

export const mensajeError = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';
export const fechaHora = (valor: string) => new Date(valor).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
export const etiquetaTipo = (tipos: TipoVinculoTarea[], tipo: string) => tipos.find(t => t.tipo === tipo)?.etiqueta ?? 'Registro';
export const responsablesPara = (responsables: ResponsableTarea[], tipos: TipoVinculoTarea[], tipo?: string) =>
    responsables.filter(r => r.esAdmin || !tipos.some(t => t.tipo === tipo && t.requiereAdmin));
