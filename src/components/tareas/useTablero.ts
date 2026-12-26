import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue';
import { ApiError, apiService } from '../../api/apiService';
import type { AnclaTarea, EstadoTarea, FiltrosTareas, NuevoResponsable } from '../../types';
import { aplicarMovimiento, buscarTarea, descartarMovimiento, type Columnas, type Movimiento } from '../../utils/tareas';
import { ESTADOS, mensajeError, recibir, type EnSerie, type TareaRecibida } from './opciones';

const MAXIMO_POR_SOLICITUD = 100;
const TRAMO: Record<EstadoTarea, number> = { pendiente: 50, en_curso: 50, lista_para_verificar: 50, cerrada: 20 };

export function useTablero(filtros: () => FiltrosTareas, enSerie: EnSerie, avisarError: (texto: string) => void) {
    // Lo confirmado por el servidor y los movimientos en camino van aparte: al fallar uno basta con quitarlo.
    const confirmadas = shallowRef<Columnas<TareaRecibida>>({ pendiente: [], en_curso: [], lista_para_verificar: [], cerrada: [] });
    const movimientos = shallowRef<Movimiento[]>([]);
    const columnas = computed(() => movimientos.value.reduce((c, m) => aplicarMovimiento(c, m), confirmadas.value));
    const asignando = ref<number[]>([]);
    /** Con un cambio de estado o de responsable en camino aún no se sabe qué se podrá hacer después. */
    const cambiando = computed(() => new Set([
        ...movimientos.value.filter(m => buscarTarea(confirmadas.value, m.id)?.estado !== m.estado).map(m => m.id), ...asignando.value
    ]));
    const nuevaCarga = () => ({ cargando: true, cargandoMas: false, hayMas: false, error: '' });
    const cargas = reactive<Record<EstadoTarea, ReturnType<typeof nuevaCarga>>>({
        pendiente: nuevaCarga(), en_curso: nuevaCarga(), lista_para_verificar: nuevaCarga(), cerrada: nuevaCarga()
    });

    const arrastrada = ref<TareaRecibida | null>(null);
    let soltada = Promise.resolve();
    let avisarSoltada = () => {};
    let control = new AbortController();

    function iniciarArrastre(id: number) {
        arrastrada.value = buscarTarea(columnas.value, id) ?? null;
        soltada = new Promise(resolver => { avisarSoltada = resolver; });
    }
    function terminarArrastre() {
        arrastrada.value = null;
        avisarSoltada();
    }

    async function pedir(estado: EstadoTarea, desde: number, cantidad: number, signal: AbortSignal) {
        const tareas: TareaRecibida[] = [];
        // Se pide una más de las que se muestran para saber si quedan.
        while (tareas.length <= cantidad) {
            const limite = Math.min(MAXIMO_POR_SOLICITUD, cantidad + 1 - tareas.length);
            const lote = await apiService.getTareas({ ...filtros(), estado, orden: 'posicion', limite, offset: desde + tareas.length }, signal);
            tareas.push(...lote.map(recibir));
            if (lote.length < limite) break;
        }
        // Sortable mueve el DOM durante el arrastre: las listas no pueden cambiar hasta que se suelte.
        await soltada;
        return { tareas: tareas.slice(0, cantidad), hayMas: tareas.length > cantidad };
    }

    async function traer(signal: AbortSignal, reiniciar: boolean) {
        await Promise.all(ESTADOS.map(async ({ id }) => {
            if (signal.aborted) return;
            const cantidad = reiniciar ? TRAMO[id] : Math.max(TRAMO[id], confirmadas.value[id].length);
            try {
                const { tareas, hayMas } = await pedir(id, 0, cantidad, signal);
                if (signal.aborted) return;
                confirmadas.value = { ...confirmadas.value, [id]: tareas };
                Object.assign(cargas[id], { hayMas, error: '', cargando: false });
            } catch (error) {
                if (!signal.aborted) Object.assign(cargas[id], { error: mensajeError(error), cargando: false });
            }
        }));
    }

    function cargar(reiniciar = false) {
        control.abort();
        const { signal } = control = new AbortController();
        if (reiniciar) ESTADOS.forEach(({ id }) => { cargas[id].cargando = true; });
        return enSerie(() => traer(signal, reiniciar));
    }

    function verMas(estado: EstadoTarea) {
        const carga = cargas[estado];
        if (carga.cargandoMas) return;
        carga.cargandoMas = true;
        void enSerie(async () => {
            const { signal } = control;
            const actuales = confirmadas.value[estado];
            try {
                const { tareas, hayMas } = await pedir(estado, actuales.length, TRAMO[estado], signal);
                if (signal.aborted) return;
                const conocidas = new Set(actuales.map(t => t.id));
                confirmadas.value = { ...confirmadas.value, [estado]: [...actuales, ...tareas.filter(t => !conocidas.has(t.id))] };
                carga.hayMas = hayMas;
            } catch (error) {
                if (!signal.aborted) avisarError(mensajeError(error));
            } finally {
                carga.cargandoMas = false;
            }
        });
    }

    function mover(id: number, estado: EstadoTarea, ancla: AnclaTarea = { antesDe: null, despuesDe: null }) {
        const movimiento: Movimiento = { id, estado, ...ancla };
        movimientos.value = [...movimientos.value, movimiento];
        void enSerie(async () => {
            if (!movimientos.value.includes(movimiento)) return;
            const quitar = () => { movimientos.value = movimientos.value.filter(m => m !== movimiento); };
            const tarea = buscarTarea(confirmadas.value, id);
            if (!tarea) return quitar();
            try {
                const respuesta = recibir(await apiService.moverTarea(tarea, estado, ancla));
                await soltada;
                confirmadas.value = aplicarMovimiento(confirmadas.value, movimiento, respuesta);
                quitar();
            } catch (error) {
                await soltada;
                movimientos.value = descartarMovimiento(movimientos.value, movimiento);
                avisarError(`No se movió la tarea #${id}. ${mensajeError(error)}`);
                // Con 400 o 403 el tablero sigue vigente; en lo demás puede haber cambiado en el servidor.
                if (!(error instanceof ApiError && [400, 403].includes(error.status))) await traer(control.signal, false);
            }
        });
    }

    function asignar(id: number, responsable: NuevoResponsable) {
        asignando.value.push(id);
        void enSerie(async () => {
            try {
                const tarea = buscarTarea(confirmadas.value, id);
                if (tarea) await apiService.asignarTarea(tarea, responsable);
            } catch (error) {
                avisarError(`No se cambió el responsable de la tarea #${id}. ${mensajeError(error)}`);
            }
            // Con otro responsable puede dejar de calzar con los filtros o de ser visible.
            await traer(control.signal, false);
        }).finally(() => { asignando.value = asignando.value.filter(otra => otra !== id); });
    }

    watch(filtros, () => void cargar(true), { immediate: true });
    onScopeDispose(() => { control.abort(); terminarArrastre(); });

    return { columnas, cargas, cambiando, arrastrada, iniciarArrastre, terminarArrastre, cargar, verMas, mover, asignar };
}
