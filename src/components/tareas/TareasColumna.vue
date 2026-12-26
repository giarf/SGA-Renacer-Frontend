<script setup lang="ts">
import { ref, type Component } from 'vue';
import { Plus } from 'lucide-vue-next';
import { useDraggable } from 'vue-draggable-plus';
import type { EstadoTarea, NuevoResponsable, TipoVinculoTarea } from '../../types';
import type { TareaRecibida } from './opciones';
import TareaTarjeta from './TareaTarjeta.vue';

const props = defineProps<{
    estado: EstadoTarea; nombre: string; icono: Component; tareas: TareaRecibida[]; tipos: TipoVinculoTarea[]; cambiando: Set<number>;
    carga: { cargando: boolean; cargandoMas: boolean; hayMas: boolean; error: string }; bloqueada: boolean; filtrada: boolean;
}>();
const emit = defineEmits<{
    crear: []; abrir: [id: number]; verMas: []; reintentar: []; arrastrar: [id: number]; cancelar: [];
    soltar: [id: number, estado: EstadoTarea, indice: number]; mover: [id: number, estado: EstadoTarea]; desplazar: [id: number, paso: -1 | 1];
    asignar: [id: number, responsable: NuevoResponsable];
}>();

const lista = ref<HTMLElement | null>(null);
let siguiente: ChildNode | null = null;
let anulado = false;
let recienSoltada = false;

const alTeclear = (evento: KeyboardEvent) => { if (evento.key === 'Escape') anulado = true; };

function columnaBajoPuntero(evento: MouseEvent | TouchEvent | undefined) {
    const punto = evento && ('changedTouches' in evento ? evento.changedTouches[0] : evento);
    return punto ? document.elementFromPoint(punto.clientX, punto.clientY)?.closest<HTMLElement>('[data-columna]') : null;
}

// Sin lista enlazada: Sortable solo mueve el DOM y, al soltar, se le devuelve a Vue tal como estaba.
useDraggable(lista, {
    group: 'tareas',
    animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150,
    filter: '.fija, .sin-arrastre',
    preventOnFilter: false,
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 4,
    delay: 250,
    delayOnTouchOnly: true,
    touchStartThreshold: 8,
    scrollSensitivity: 60,
    ghostClass: 'hueco',
    fallbackClass: 'flotante',
    onStart({ item }) {
        siguiente = item.nextSibling;
        anulado = false;
        window.addEventListener('keydown', alTeclear);
        emit('arrastrar', Number(item.dataset.id));
    },
    onMove: ({ to }) => !to.closest('[data-columna].bloqueada'),
    onEnd(evento) {
        const { item, to, from } = evento;
        const { originalEvent } = evento as unknown as { originalEvent?: MouseEvent | TouchEvent };
        const columna = columnaBajoPuntero(originalEvent);
        const permitida = !anulado && originalEvent?.type !== 'pointercancel' && columna && !columna.classList.contains('bloqueada');
        // Sobre el encabezado de otra columna no hay posición: queda arriba.
        const indice = columna?.contains(to) ? Array.from(to.querySelectorAll('[data-id]')).indexOf(item) : 0;
        from.insertBefore(item, siguiente);
        siguiente = null;
        window.removeEventListener('keydown', alTeclear);
        recienSoltada = true;
        setTimeout(() => { recienSoltada = false; }, 50);
        if (permitida) emit('soltar', Number(item.dataset.id), columna.dataset.columna as EstadoTarea, indice);
        else emit('cancelar');
    }
});

function abrir(id: number) {
    if (!recienSoltada) emit('abrir', id);
}
</script>

<template>
    <section class="columna" :class="{ bloqueada }" :data-columna="estado" :aria-label="nombre" :aria-busy="carga.cargando">
        <header>
            <component :is="icono" :size="16" class="icono" :data-estado="estado" aria-hidden="true" />
            <h2>{{ nombre }}</h2>
            <span class="contador tabular" :title="carga.hayMas ? 'Hay más tareas sin cargar' : undefined">
                {{ tareas.length }}{{ carga.hayMas ? '+' : '' }}<span class="sr-only"> tareas</span>
            </span>
            <button v-if="estado === 'pendiente'" type="button" class="crear" aria-label="Nueva tarea en Por hacer" title="Nueva tarea" @click="emit('crear')">
                <Plus :size="17" aria-hidden="true" />
            </button>
        </header>
        <div class="desplazable">
            <div v-if="carga.error" class="p-1">
                <p class="message-banner message-error" role="alert">{{ carga.error }}</p>
                <button type="button" class="btn-secondary btn-sm mt-2" @click="emit('reintentar')">Reintentar</button>
            </div>
            <div v-else-if="carga.cargando && !tareas.length" class="esqueleto" role="status">
                <span class="sr-only">Cargando tareas…</span><i v-for="n in 3" :key="n" class="skeleton" />
            </div>
            <ul ref="lista" :class="{ vacia: !tareas.length && !carga.cargando && !carga.error }" :data-vacio="filtrada ? 'Ninguna coincide con los filtros' : 'Sin tareas'">
                <TareaTarjeta v-for="(tarea, i) in tareas" :key="tarea.id" :tarea="tarea" :tipos="tipos" :ocupada="cambiando.has(tarea.id)"
                    :primera="i === 0" :ultima="i === tareas.length - 1" @abrir="abrir(tarea.id)"
                    @mover="emit('mover', tarea.id, $event)" @desplazar="emit('desplazar', tarea.id, $event)" @asignar="emit('asignar', tarea.id, $event)" />
            </ul>
            <button v-if="carga.hayMas" type="button" class="btn-ghost btn-sm mas" :disabled="carga.cargandoMas" @click="emit('verMas')">
                {{ carga.cargandoMas ? 'Cargando…' : 'Ver más' }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.columna {
    position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; border: 1px solid var(--card-border);
    border-radius: var(--radius-lg); background: var(--surface-muted); scroll-snap-align: start;
    transition: opacity var(--motion-fast) ease;
}
.columna.bloqueada { opacity: .4; cursor: not-allowed; }
header { display: flex; align-items: center; gap: .45rem; min-height: 2.75rem; padding: .4rem .5rem .4rem .75rem; }
h2 { overflow: hidden; font-size: .875rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.icono { flex-shrink: 0; color: var(--text-muted); }
.icono[data-estado="en_curso"] { color: var(--color-warning); }
.icono[data-estado="lista_para_verificar"] { color: var(--accent-color); }
.icono[data-estado="cerrada"] { color: var(--color-success); }
.contador { color: var(--text-muted); font-size: .8rem; }
.crear { display: grid; place-items: center; width: 2rem; height: 2rem; margin-left: auto; border-radius: var(--radius-sm); color: var(--text-muted); }
.crear:hover { background: var(--surface-strong); color: var(--text-primary); }
@media (pointer: coarse) { .crear { width: 2.75rem; height: 2.75rem; margin-block: -.4rem; } }
.desplazable { position: relative; display: flex; flex: 1; flex-direction: column; min-height: 0; padding: .15rem .45rem .45rem; overflow: hidden auto; overscroll-behavior-y: contain; }
ul { display: flex; flex: 1 0 auto; flex-direction: column; gap: .45rem; min-height: 5rem; padding-block: .1rem .5rem; }
.vacia::before { content: attr(data-vacio); padding: 1.5rem .5rem; color: var(--text-muted); font-size: .8rem; text-align: center; }
.esqueleto { display: grid; gap: .45rem; }
.esqueleto .skeleton { height: 5.5rem; border-radius: var(--radius-md); }
.mas { flex-shrink: 0; }
</style>
