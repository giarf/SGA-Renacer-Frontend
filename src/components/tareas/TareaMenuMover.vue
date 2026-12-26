<script setup lang="ts">
import { ArrowDown, ArrowUp, EllipsisVertical } from 'lucide-vue-next';
import type { EstadoTarea, Tarea } from '../../types';
import { ESTADOS } from './opciones';
import { useMenu } from './useMenu';

defineProps<{ tarea: Tarea; ocupada: boolean; primera: boolean; ultima: boolean }>();
const emit = defineEmits<{ mover: [estado: EstadoTarea]; desplazar: [paso: -1 | 1] }>();

const { abierto, posicion, alternar, teclado, elegir } = useMenu();
</script>

<template>
    <button ref="boton" type="button" class="disparador sin-arrastre" :data-menu-tarea="tarea.id" :aria-label="`Mover a… (tarea #${tarea.id})`" title="Mover a…"
        aria-haspopup="menu" :aria-expanded="abierto" :aria-disabled="ocupada" @click="ocupada || alternar()">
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

<style scoped src="./menu.css"></style>
<style scoped>
.disparador {
    position: relative; z-index: 1; display: grid; place-items: center; width: 1.75rem; height: 1.75rem;
    border-radius: var(--radius-sm); color: var(--text-muted);
}
.disparador:hover { background: var(--surface-muted); color: var(--text-primary); }
.disparador[aria-disabled="true"] { opacity: .4; cursor: progress; }
@media (pointer: coarse) { .disparador { width: 2.5rem; height: 2.5rem; margin: -.4rem -.4rem -.4rem 0; } }
</style>
