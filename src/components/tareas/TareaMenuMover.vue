<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue';
import { ArrowDown, ArrowUp, EllipsisVertical } from 'lucide-vue-next';
import type { EstadoTarea, Tarea } from '../../types';
import { ESTADOS } from './opciones';

const props = defineProps<{ tarea: Tarea; ocupada: boolean; primera: boolean; ultima: boolean }>();
const emit = defineEmits<{ mover: [estado: EstadoTarea]; desplazar: [paso: -1 | 1] }>();

const boton = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const abierto = ref(false);
const posicion = ref({});

async function abrir() {
    if (abierto.value) return cerrar();
    if (props.ocupada) return;
    abierto.value = true;
    document.addEventListener('pointerdown', cerrarFuera, true);
    window.addEventListener('scroll', cerrar, true);
    window.addEventListener('resize', cerrar);
    await nextTick();
    if (!boton.value || !menu.value) return;
    const ancla = boton.value.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = menu.value;
    const cabeAbajo = ancla.bottom + offsetHeight + 8 < window.innerHeight;
    posicion.value = {
        left: `${Math.max(8, ancla.right - offsetWidth)}px`,
        top: `${cabeAbajo ? ancla.bottom + 4 : Math.max(8, ancla.top - offsetHeight - 4)}px`
    };
    opciones()[0]?.focus({ preventScroll: true });
}

function cerrar() {
    abierto.value = false;
    document.removeEventListener('pointerdown', cerrarFuera, true);
    window.removeEventListener('scroll', cerrar, true);
    window.removeEventListener('resize', cerrar);
}

function cerrarFuera(evento: Event) {
    const destino = evento.target as Node;
    if (!menu.value?.contains(destino) && !boton.value?.contains(destino)) cerrar();
}

const opciones = () => Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);

function teclado(evento: KeyboardEvent) {
    const items = opciones();
    const actual = items.indexOf(document.activeElement as HTMLButtonElement);
    const destino = {
        ArrowDown: (actual + 1) % items.length, ArrowUp: (actual - 1 + items.length) % items.length, Home: 0, End: items.length - 1
    }[evento.key];
    if (destino !== undefined) {
        evento.preventDefault();
        items[destino]?.focus();
    } else if (evento.key === 'Escape' || evento.key === 'Tab') {
        evento.preventDefault();
        cerrar();
        boton.value?.focus();
    }
}

function elegir(accion: () => void) {
    cerrar();
    boton.value?.focus();
    accion();
}

onBeforeUnmount(cerrar);
</script>

<template>
    <button ref="boton" type="button" class="disparador sin-arrastre" :data-menu-tarea="tarea.id" :aria-label="`Mover a… (tarea #${tarea.id})`" title="Mover a…"
        aria-haspopup="menu" :aria-expanded="abierto" :aria-disabled="ocupada" @click="abrir">
        <EllipsisVertical :size="16" aria-hidden="true" />
    </button>
    <Teleport to="body">
        <div v-if="abierto" ref="menu" class="menu" role="menu" :aria-label="`Mover la tarea #${tarea.id}`" :style="posicion" @keydown="teclado">
            <p v-if="tarea.estadosDisponibles.length" aria-hidden="true">Mover a…</p>
            <template v-for="estado in ESTADOS" :key="estado.id">
                <button v-if="tarea.estadosDisponibles.includes(estado.id)" type="button" role="menuitem" tabindex="-1"
                    @click="elegir(() => emit('mover', estado.id))">
                    <component :is="estado.icono" :size="15" aria-hidden="true" /> {{ estado.nombre }}
                </button>
            </template>
            <p aria-hidden="true">Orden</p>
            <button type="button" role="menuitem" tabindex="-1" :disabled="primera" @click="elegir(() => emit('desplazar', -1))">
                <ArrowUp :size="15" aria-hidden="true" /> Subir
            </button>
            <button type="button" role="menuitem" tabindex="-1" :disabled="ultima" @click="elegir(() => emit('desplazar', 1))">
                <ArrowDown :size="15" aria-hidden="true" /> Bajar
            </button>
        </div>
    </Teleport>
</template>

<style scoped>
.disparador {
    position: relative; z-index: 1; display: grid; place-items: center; width: 1.75rem; height: 1.75rem;
    border-radius: var(--radius-sm); color: var(--text-muted);
}
.disparador:hover { background: var(--surface-muted); color: var(--text-primary); }
.disparador[aria-disabled="true"] { opacity: .4; cursor: progress; }
@media (pointer: coarse) { .disparador { width: 2.5rem; height: 2.5rem; margin: -.4rem -.4rem -.4rem 0; } }
.menu {
    position: fixed; z-index: 1000; min-width: 12rem; padding: .3rem; border: 1px solid var(--card-border);
    border-radius: var(--radius-md); background: var(--bg-card); color: var(--text-primary); box-shadow: var(--shadow-overlay);
}
.menu p { padding: .35rem .5rem .2rem; color: var(--text-muted); font-size: .72rem; font-weight: 600; }
.menu button {
    display: flex; align-items: center; gap: .5rem; width: 100%; min-height: 2.25rem; padding: .3rem .5rem;
    border-radius: var(--radius-sm); font-size: .85rem; text-align: left;
}
.menu button:is(:hover, :focus-visible):not(:disabled) { background: var(--accent-color-muted); }
.menu button:focus-visible { outline-offset: -2px; }
.menu button:disabled { opacity: .45; }
</style>
