<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { CheckCheck, ClipboardList, History, ListTodo } from 'lucide-vue-next';
import { apiService } from '../../api/apiService';
import type { FiltrosTareas, TipoVinculoTarea } from '../../types';
import { etiquetaTipo, fechaHora, mensajeError, NOMBRE_ESTADO, recibir, type TareaRecibida } from './opciones';
import TareaFechaLimite from './TareaFechaLimite.vue';
import TareaPrioridad from './TareaPrioridad.vue';
import TareaTiempo from './TareaTiempo.vue';

const props = defineProps<{ filtros: FiltrosTareas; tipos: TipoVinculoTarea[]; revision: number }>();
const emit = defineEmits<{ abrir: [id: number] }>();

const vistas = [
    { id: 'mias', etiqueta: 'Mis pendientes', estado: 'pendiente,en_curso', icono: ListTodo, vacio: 'No tienes tareas por hacer ni en curso.' },
    { id: 'verificar', etiqueta: 'Lista para verificar', estado: 'lista_para_verificar', icono: CheckCheck, vacio: 'No hay tareas listas para verificar.' },
    { id: 'abiertas', etiqueta: 'Todas las abiertas', estado: 'pendiente,en_curso,lista_para_verificar', icono: ClipboardList, vacio: 'No hay tareas abiertas.' },
    { id: 'cerradas', etiqueta: 'Historial de cerradas', estado: 'cerrada', icono: History, vacio: 'Todavía no hay tareas cerradas.' }
] as const;
const POR_PAGINA = 20;

const vistaId = ref<(typeof vistas)[number]['id']>('mias');
const vista = computed(() => vistas.find(v => v.id === vistaId.value)!);
const pagina = ref(0);
const tareas = ref<TareaRecibida[]>([]);
const hayMas = ref(false);
const cargando = ref(true);
const error = ref('');
const reintentos = ref(0);

watch([vistaId, () => props.filtros], () => { pagina.value = 0; }, { flush: 'sync' });

watch([vistaId, pagina, () => props.filtros, () => props.revision, reintentos], async (_, __, onCleanup) => {
    const abort = new AbortController();
    onCleanup(() => abort.abort());
    cargando.value = true;
    error.value = '';
    try {
        const datos = await apiService.getTareas({
            ...props.filtros, mias: props.filtros.mias || vistaId.value === 'mias', estado: vista.value.estado,
            orden: 'reciente', limite: POR_PAGINA + 1, offset: pagina.value * POR_PAGINA
        }, abort.signal);
        if (abort.signal.aborted) return;
        tareas.value = datos.slice(0, POR_PAGINA).map(recibir);
        hayMas.value = datos.length > POR_PAGINA;
        if (!datos.length && pagina.value > 0) pagina.value--;
    } catch (e) {
        if (!abort.signal.aborted) error.value = mensajeError(e);
    } finally {
        if (!abort.signal.aborted) cargando.value = false;
    }
}, { immediate: true });
</script>

<template>
    <div class="space-y-3">
        <div class="segmented" role="group" aria-label="Vistas de tareas">
            <button v-for="v in vistas" :key="v.id" type="button" :class="{ 'is-active': vistaId === v.id }" :aria-pressed="vistaId === v.id" @click="vistaId = v.id">
                <component :is="v.icono" :size="16" aria-hidden="true" /> {{ v.etiqueta }}
            </button>
        </div>
        <section class="surface-card overflow-hidden" :aria-label="vista.etiqueta" :aria-busy="cargando">
            <div v-if="error" class="p-4">
                <p class="message-banner message-error" role="alert">{{ error }}</p>
                <button class="btn-secondary mt-3" type="button" @click="reintentos++">Reintentar</button>
            </div>
            <p v-else-if="cargando && !tareas.length" class="p-5 text-sm text-[var(--text-muted)]" role="status">Cargando tareas…</p>
            <p v-else-if="!tareas.length" class="p-6 text-sm text-[var(--text-muted)]">
                {{ filtros.q || filtros.responsable || filtros.prioridad || filtros.mias ? 'No hay tareas que coincidan con los filtros.' : vista.vacio }}
            </p>
            <ul v-else>
                <li v-for="tarea in tareas" :key="tarea.id" class="fila">
                    <div class="min-w-0 flex-1">
                        <p class="text-xs text-[var(--text-muted)]">#{{ tarea.id }} · {{ fechaHora(tarea.creadaEn) }}</p>
                        <button type="button" class="abrir" aria-haspopup="dialog" @click="emit('abrir', tarea.id)">{{ tarea.descripcion }}</button>
                        <p class="text-sm text-[var(--text-muted)]">
                            {{ tarea.responsableNombre ?? 'Sin responsable' }}<template v-if="tarea.vinculo"> · {{ etiquetaTipo(tipos, tarea.vinculo.tipo) }} #{{ tarea.vinculo.id }}</template>
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <TareaTiempo :tarea="tarea" />
                        <TareaPrioridad v-if="tarea.prioridad !== 'sin_prioridad'" :prioridad="tarea.prioridad" />
                        <TareaFechaLimite v-if="tarea.fechaLimite" :fecha="tarea.fechaLimite" :cerrada="tarea.estado === 'cerrada'" />
                        <span class="pill">{{ NOMBRE_ESTADO[tarea.estado] }}</span>
                    </div>
                </li>
            </ul>
            <footer v-if="!error && (pagina || hayMas)" class="flex items-center justify-between gap-3 border-t border-[var(--card-border)] p-3">
                <button type="button" class="btn-secondary btn-sm" :disabled="cargando || !pagina" @click="pagina--">Anterior</button>
                <span class="text-sm text-[var(--text-muted)]">Página {{ pagina + 1 }}</span>
                <button type="button" class="btn-secondary btn-sm" :disabled="cargando || !hayMas" @click="pagina++">Siguiente</button>
            </footer>
        </section>
    </div>
</template>

<style scoped>
.fila { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; padding: .8rem 1rem; }
.fila + .fila { border-top: 1px solid var(--card-border); }
.fila:hover { background: var(--surface-muted); }
.abrir { display: block; width: 100%; font-weight: 600; text-align: left; white-space: pre-line; overflow-wrap: anywhere; }
.abrir::after { content: ""; position: absolute; inset: 0; }
.abrir:focus-visible { outline: none; }
.abrir:focus-visible::after { outline: 2px solid var(--focus-ring); outline-offset: -2px; }
</style>
