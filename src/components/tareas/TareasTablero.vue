<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import type { EstadoTarea, FiltrosTareas, TipoVinculoTarea } from '../../types';
import { calcularAncla } from '../../utils/tareas';
import { ESTADOS, type EnSerie } from './opciones';
import TareasColumna from './TareasColumna.vue';
import { useTablero } from './useTablero';

const props = defineProps<{ filtros: FiltrosTareas; tipos: TipoVinculoTarea[]; revision: number; enSerie: EnSerie }>();
const emit = defineEmits<{ abrir: [id: number]; crear: []; error: [texto: string] }>();

const { columnas, cargas, cambiando, arrastrada, iniciarArrastre, terminarArrastre, cargar, verMas, mover, asignar } =
    useTablero(() => props.filtros, props.enSerie, texto => emit('error', texto));
watch(() => props.revision, () => void cargar());

const filtrada = computed(() => Boolean(props.filtros.q || props.filtros.responsable || props.filtros.prioridad || props.filtros.mias));
const bloqueada = (estado: EstadoTarea) => Boolean(arrastrada.value
    && estado !== arrastrada.value.estado && !arrastrada.value.estadosDisponibles.includes(estado));

function soltar(id: number, estado: EstadoTarea, indice: number) {
    const ids = columnas.value[estado].map(t => t.id);
    if (ids.indexOf(id) !== indice) mover(id, estado, calcularAncla(ids.filter(otro => otro !== id), indice));
    terminarArrastre();
}

async function moverConMenu(id: number, estado: EstadoTarea) {
    mover(id, estado);
    // La tarjeta se dibuja de nuevo en la otra columna: el foco la sigue.
    await nextTick();
    const boton = document.querySelector<HTMLElement>(`[data-menu-tarea="${id}"]`);
    boton?.focus({ preventScroll: true });
    boton?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function desplazar(id: number, estado: EstadoTarea, paso: -1 | 1) {
    const ids = columnas.value[estado].map(t => t.id);
    const vecina = ids[ids.indexOf(id) + paso];
    if (vecina !== undefined) mover(id, estado, paso < 0 ? { antesDe: vecina, despuesDe: null } : { antesDe: null, despuesDe: vecina });
}
</script>

<template>
    <div class="tablero" :class="{ arrastrando: arrastrada }">
        <TareasColumna v-for="e in ESTADOS" :key="e.id" :estado="e.id" :nombre="e.nombre" :icono="e.icono" :tareas="columnas[e.id]" :tipos="tipos"
            :cambiando="cambiando" :carga="cargas[e.id]" :bloqueada="bloqueada(e.id)" :filtrada="filtrada"
            @crear="emit('crear')" @abrir="emit('abrir', $event)" @ver-mas="verMas(e.id)" @reintentar="cargar()"
            @arrastrar="iniciarArrastre" @cancelar="terminarArrastre" @soltar="soltar"
            @mover="moverConMenu" @desplazar="(id, paso) => desplazar(id, e.id, paso)" @asignar="asignar" />
    </div>
</template>

<style scoped>
.tablero {
    position: relative; display: grid; grid-template-columns: repeat(4, minmax(16rem, 1fr)); grid-template-rows: minmax(0, 1fr); gap: .75rem;
    height: max(26rem, calc(100dvh - 12.5rem)); overflow-x: auto; scroll-snap-type: x proximity; overscroll-behavior-x: contain;
}
.tablero.arrastrando { scroll-snap-type: none; cursor: grabbing; }
@media (max-width: 760px) {
    .tablero { grid-template-columns: repeat(4, min(84vw, 20rem)); height: max(26rem, calc(100dvh - 9rem)); margin-inline: -1rem; padding-inline: 1rem; scroll-padding-inline: 1rem; }
    .tablero:not(.arrastrando) { scroll-snap-type: x mandatory; }
}
</style>
