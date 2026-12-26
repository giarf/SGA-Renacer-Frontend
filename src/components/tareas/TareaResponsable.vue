<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue';
import { Check, Plus, UserRound } from 'lucide-vue-next';
import type { NuevoResponsable, Tarea, TipoVinculoTarea } from '../../types';
import { iniciales } from '../../utils/tareas';
import { DIRECTORIO, responsablesPara } from './opciones';
import { useMenu } from './useMenu';

const props = defineProps<{ tarea: Tarea; tipos: TipoVinculoTarea[]; ocupada: boolean; conNombre?: boolean }>();
const emit = defineEmits<{ asignar: [responsable: NuevoResponsable] }>();

const directorio = inject(DIRECTORIO)!;
const texto = ref('');
const { abierto, posicion, alternar, ubicar, teclado, elegir } = useMenu(() => {
    texto.value = '';
    void directorio.cargar();
});

const nombre = computed(() => props.tarea.responsableNombre ?? 'Sin responsable');
const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const personas = computed(() => responsablesPara(directorio.responsables.value, props.tipos, props.tarea.vinculo?.tipo)
    .filter(r => normalizar(r.nombre).includes(normalizar(texto.value.trim()))));
watch(personas, async () => {
    await nextTick();
    if (abierto.value) ubicar();
});

function escoger(responsable: NuevoResponsable, actual: boolean) {
    elegir(() => { if (!actual) emit('asignar', responsable); });
}
</script>

<template>
    <button v-if="tarea.puedeAsignar" ref="boton" type="button" class="disparador sin-arrastre" :class="{ 'con-nombre': conNombre }" :data-responsable-tarea="tarea.id"
        :aria-label="tarea.responsableNombre ? `Responsable: ${nombre}. Cambiar` : 'Asignar responsable'" :title="tarea.responsableNombre ?? 'Asignar responsable'"
        aria-haspopup="menu" :aria-expanded="abierto" :aria-disabled="ocupada" @click="ocupada || alternar()">
        <span class="circulo" :class="{ vacio: !tarea.responsableNombre }">
            <template v-if="tarea.responsableNombre">{{ iniciales(tarea.responsableNombre) }}</template><Plus v-else :size="14" aria-hidden="true" />
        </span>
        <span v-if="conNombre">{{ nombre }}</span>
    </button>
    <span v-else class="disparador" :class="{ 'con-nombre': conNombre }" role="img" :aria-label="`Responsable: ${nombre}`" :title="nombre">
        <span class="circulo" :class="{ vacio: !tarea.responsableNombre }">
            <template v-if="tarea.responsableNombre">{{ iniciales(tarea.responsableNombre) }}</template><UserRound v-else :size="13" aria-hidden="true" />
        </span>
        <span v-if="conNombre">{{ nombre }}</span>
    </span>
    <Teleport to="body">
        <div v-if="abierto" ref="menu" class="menu" role="menu" :aria-label="`Responsable de la tarea #${tarea.id}`" :style="posicion" @keydown="teclado">
            <input v-model="texto" type="search" placeholder="Buscar persona" aria-label="Buscar persona" />
            <div class="personas">
                <template v-if="!texto.trim()">
                    <button type="button" role="menuitemradio" :aria-checked="!tarea.responsableNombre" tabindex="-1" @click="escoger('nadie', !tarea.responsableNombre)">
                        <span class="circulo vacio"><UserRound :size="13" aria-hidden="true" /></span> Sin responsable
                        <Check v-if="!tarea.responsableNombre" :size="15" class="ml-auto" aria-hidden="true" />
                    </button>
                    <button type="button" role="menuitemradio" :aria-checked="tarea.esMia" tabindex="-1" @click="escoger(null, tarea.esMia)">
                        <span class="circulo">Yo</span> Yo
                        <Check v-if="tarea.esMia" :size="15" class="ml-auto" aria-hidden="true" />
                    </button>
                </template>
                <button v-for="r in personas" :key="r.id" type="button" role="menuitemradio" :aria-checked="!tarea.esMia && r.nombre === tarea.responsableNombre" tabindex="-1" @click="escoger(r.id, false)">
                    <span class="circulo">{{ iniciales(r.nombre) }}</span>
                    <span class="min-w-0 truncate">{{ r.nombre }}</span>
                    <span v-if="r.esAdmin" class="rol">Admin</span>
                    <Check v-if="!tarea.esMia && r.nombre === tarea.responsableNombre" :size="15" class="ml-auto shrink-0" aria-hidden="true" />
                </button>
            </div>
            <p v-if="directorio.error.value" role="alert">No se cargó la lista: {{ directorio.error.value }}</p>
            <p v-else-if="!directorio.cargado.value" role="status">Cargando personas…</p>
            <p v-else-if="texto.trim() && !personas.length" role="status">Nadie coincide</p>
        </div>
    </Teleport>
</template>

<style scoped src="./menu.css"></style>
<style scoped>
.disparador { position: relative; z-index: 1; display: grid; place-items: center; min-width: 1.75rem; min-height: 1.75rem; border-radius: 999px; }
.disparador.con-nombre { display: inline-flex; align-items: center; gap: .5rem; border-radius: var(--radius-sm); }
button.disparador.con-nombre { margin-left: -.4rem; padding: .3rem .6rem .3rem .4rem; }
button.disparador.con-nombre:hover { background: var(--surface-muted); }
button.disparador:hover .circulo { box-shadow: 0 0 0 2px var(--accent-color); }
.disparador[aria-disabled="true"] { opacity: .5; cursor: progress; }
@media (pointer: coarse) { button.disparador { min-width: 2.5rem; min-height: 2.5rem; } button.disparador:not(.con-nombre) { margin: -.4rem; } }
.circulo {
    display: grid; flex-shrink: 0; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 999px;
    background: var(--surface-strong); color: var(--text-primary); font-size: .65rem; font-weight: 700;
}
.circulo.vacio { border: 1px dashed var(--text-muted); background: transparent; color: var(--text-muted); }
.menu { width: 16rem; }
.menu input { width: 100%; min-height: 2.25rem; margin-bottom: .3rem; font-size: .85rem; }
.personas { max-height: 15rem; overflow-y: auto; overscroll-behavior: contain; }
.rol { flex-shrink: 0; color: var(--text-muted); font-size: .7rem; }
</style>
