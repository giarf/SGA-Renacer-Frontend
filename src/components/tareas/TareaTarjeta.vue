<script setup lang="ts">
import { Link2 } from 'lucide-vue-next';
import type { EstadoTarea, TipoVinculoTarea } from '../../types';
import { iniciales } from '../../utils/tareas';
import { etiquetaTipo, type TareaRecibida } from './opciones';
import TareaFechaLimite from './TareaFechaLimite.vue';
import TareaMenuMover from './TareaMenuMover.vue';
import TareaPrioridad from './TareaPrioridad.vue';
import TareaTiempo from './TareaTiempo.vue';

defineProps<{ tarea: TareaRecibida; tipos: TipoVinculoTarea[]; ocupada: boolean; primera: boolean; ultima: boolean }>();
const emit = defineEmits<{ abrir: []; mover: [estado: EstadoTarea]; desplazar: [paso: -1 | 1] }>();
</script>

<template>
    <li class="tarjeta" :class="{ fija: !tarea.puedeMover || ocupada, cerrada: tarea.estado === 'cerrada', corre: tarea.temporizadoresActivos }"
        :data-id="tarea.id" :aria-busy="ocupada || undefined">
        <div class="cabecera">
            <span class="mono-data">#{{ tarea.id }}</span>
            <span class="iniciales" role="img" :aria-label="`Responsable: ${tarea.responsableNombre}`" :title="tarea.responsableNombre">{{ iniciales(tarea.responsableNombre) }}</span>
            <TareaMenuMover v-if="tarea.puedeMover" :tarea="tarea" :ocupada="ocupada" :primera="primera" :ultima="ultima"
                @mover="emit('mover', $event)" @desplazar="emit('desplazar', $event)" />
        </div>
        <button type="button" class="abrir" aria-haspopup="dialog" @click="emit('abrir')"><span>{{ tarea.descripcion }}</span></button>
        <div class="fichas">
            <TareaPrioridad v-if="tarea.prioridad !== 'sin_prioridad'" :prioridad="tarea.prioridad" />
            <TareaFechaLimite v-if="tarea.fechaLimite" :fecha="tarea.fechaLimite" :cerrada="tarea.estado === 'cerrada'" />
            <span v-if="tarea.vinculo" class="ficha"><Link2 :size="13" aria-hidden="true" /><span class="truncate">{{ etiquetaTipo(tipos, tarea.vinculo.tipo) }} #{{ tarea.vinculo.id }}</span></span>
            <TareaTiempo :tarea="tarea" />
        </div>
    </li>
</template>

<style scoped src="./ficha.css"></style>
<style scoped>
.tarjeta {
    position: relative; list-style: none; padding: .6rem .7rem .7rem; border: 1px solid var(--card-border); border-radius: var(--radius-md);
    background: var(--bg-card); box-shadow: var(--shadow-soft); cursor: grab;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    transition: border-color var(--motion-fast) ease;
}
.tarjeta:hover { border-color: color-mix(in srgb, var(--text-muted) 55%, var(--card-border)); }
.tarjeta.fija { cursor: default; }
.tarjeta.corre { border-color: var(--color-success); }
.tarjeta.cerrada { background: color-mix(in srgb, var(--bg-card) 55%, var(--surface-muted)); box-shadow: none; }
.tarjeta.cerrada :is(.abrir, .iniciales) { color: var(--text-muted); font-weight: 400; }
.cabecera { display: flex; align-items: center; gap: .35rem; min-height: 1.75rem; color: var(--text-muted); font-size: .75rem; }
.iniciales {
    display: grid; place-items: center; width: 1.6rem; height: 1.6rem; margin-left: auto; border-radius: 999px;
    background: var(--surface-strong); color: var(--text-primary); font-size: .65rem; font-weight: 700;
}
.abrir { display: block; width: 100%; font-size: .875rem; font-weight: 500; line-height: 1.35; text-align: left; cursor: inherit; }
.abrir span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow-wrap: anywhere; }
/* Toda la tarjeta abre el detalle; el menú queda por encima. */
.abrir::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
.abrir:focus-visible { outline: none; }
.abrir:focus-visible::after { border-radius: var(--radius-md); outline: 2px solid var(--focus-ring); outline-offset: 1px; }
.fichas { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .55rem; }
.fichas:not(:has(> *)) { display: none; }
.tarjeta.hueco { border: 1px dashed var(--accent-color); background: var(--accent-color-muted); box-shadow: none; }
.tarjeta.hueco > * { opacity: .25; }
.tarjeta.flotante { opacity: 1 !important; border-color: var(--accent-color); box-shadow: var(--shadow-overlay); cursor: grabbing; }
</style>
