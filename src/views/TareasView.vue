<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue';
import { Columns3, List, Plus, Search, X } from 'lucide-vue-next';
import { apiService } from '../api/apiService';
import { crearSerie, DIRECTORIO, mensajeError, PRIORIDADES } from '../components/tareas/opciones';
import TareaCrear from '../components/tareas/TareaCrear.vue';
import TareaPanel from '../components/tareas/TareaPanel.vue';
import TareasLista from '../components/tareas/TareasLista.vue';
import TareasTablero from '../components/tareas/TareasTablero.vue';
import type { FiltrosTareas, ResponsableTarea, Tarea, TipoVinculoTarea } from '../types';

const CLAVE_MODO = 'sga-tareas-modo';
const leerModo = () => {
    try { return localStorage.getItem(CLAVE_MODO) === 'lista' ? 'lista' : 'tablero'; }
    catch { return 'tablero'; }
};

const modo = ref<'tablero' | 'lista'>(leerModo());
watch(modo, valor => {
    try { localStorage.setItem(CLAVE_MODO, valor); } catch { /* Sin almacenamiento solo no se recuerda. */ }
});

const campos = reactive<FiltrosTareas>({ q: '', responsable: '', prioridad: '', mias: false });
const filtros = ref<FiltrosTareas>({ ...campos });
let espera: ReturnType<typeof setTimeout> | undefined;
function aplicarFiltros() {
    clearTimeout(espera);
    const nuevos = { ...campos, q: campos.q.trim(), responsable: campos.responsable.trim() };
    if (JSON.stringify(nuevos) !== JSON.stringify(filtros.value)) filtros.value = nuevos;
}
watch([() => campos.q, () => campos.responsable], () => {
    clearTimeout(espera);
    espera = setTimeout(aplicarFiltros, 300);
});
watch([() => campos.prioridad, () => campos.mias], aplicarFiltros);

const enSerie = crearSerie();
const revision = ref(0);
const creando = ref(false);
const abierta = ref<number | null>(null);
const tipos = ref<TipoVinculoTarea[]>([]);
const errorTipos = ref('');
const responsables = ref<ResponsableTarea[]>([]);
const errorResponsables = ref('');
const directorioCargado = ref(false);

const aviso = ref<{ texto: string; error: boolean } | null>(null);
let cierreAviso: ReturnType<typeof setTimeout> | undefined;
function avisar(texto: string, error = false) {
    clearTimeout(cierreAviso);
    aviso.value = { texto, error };
    cierreAviso = setTimeout(() => { aviso.value = null; }, error ? 10000 : 5000);
}

async function cargarResponsables() {
    try {
        responsables.value = await apiService.getResponsablesTarea();
        errorResponsables.value = '';
        directorioCargado.value = true;
    } catch (error) {
        errorResponsables.value = mensajeError(error);
    }
}
watch(creando, crear => { if (crear) void cargarResponsables(); });
provide(DIRECTORIO, { responsables, error: errorResponsables, cargado: directorioCargado, cargar: cargarResponsables });

function alEliminar() {
    avisar(`Tarea #${abierta.value} eliminada.`);
    abierta.value = null;
    revision.value++;
}

function alCrear(tarea: Tarea) {
    revision.value++;
    avisar(`Tarea #${tarea.id} creada.`);
}

onMounted(async () => {
    try { tipos.value = await apiService.getTiposVinculoTarea(); }
    catch (error) { errorTipos.value = mensajeError(error); }
});
onBeforeUnmount(() => { clearTimeout(espera); clearTimeout(cierreAviso); });
</script>

<template>
    <div class="form-page space-y-3">
        <div class="barra">
            <form class="filtros" role="search" aria-label="Filtrar tareas" @submit.prevent="aplicarFiltros">
                <div class="buscar">
                    <Search :size="15" aria-hidden="true" />
                    <input v-model="campos.q" type="search" maxlength="150" placeholder="Descripción o ID" aria-label="Descripción o ID" />
                </div>
                <input v-model="campos.responsable" type="search" maxlength="150" placeholder="Responsable" aria-label="Responsable" />
                <select v-model="campos.prioridad" aria-label="Prioridad">
                    <option value="">Toda prioridad</option>
                    <option v-for="p in PRIORIDADES" :key="p.id" :value="p.id">{{ p.nombre }}</option>
                </select>
                <label class="mias"><input v-model="campos.mias" type="checkbox" /> Solo mías</label>
            </form>
            <div class="acciones">
                <div class="segmented" role="group" aria-label="Modo de vista">
                    <button type="button" :class="{ 'is-active': modo === 'tablero' }" :aria-pressed="modo === 'tablero'" @click="modo = 'tablero'"><Columns3 :size="16" aria-hidden="true" /> Tablero</button>
                    <button type="button" :class="{ 'is-active': modo === 'lista' }" :aria-pressed="modo === 'lista'" @click="modo = 'lista'"><List :size="16" aria-hidden="true" /> Lista</button>
                </div>
                <button type="button" class="btn-primary" aria-haspopup="dialog" @click="creando = true"><Plus :size="18" aria-hidden="true" /> Nueva tarea</button>
            </div>
        </div>

        <TareasTablero v-if="modo === 'tablero'" :filtros="filtros" :tipos="tipos" :revision="revision" :en-serie="enSerie"
            @abrir="abierta = $event" @crear="creando = true" @error="avisar($event, true)" />
        <TareasLista v-else :filtros="filtros" :tipos="tipos" :revision="revision" @abrir="abierta = $event" />

        <TareaCrear v-model="creando" :tipos="tipos" :error-tipos="errorTipos" :responsables="responsables" :error-responsables="errorResponsables" @creada="alCrear" />
        <TareaPanel v-if="abierta !== null" :id="abierta" :tipos="tipos" :en-serie="enSerie"
            @cerrar="abierta = null" @cambio="revision++" @eliminada="alEliminar" />

        <Teleport to="body">
            <div v-if="aviso" class="aviso message-banner" :class="aviso.error ? 'message-error' : 'message-success'" :role="aviso.error ? 'alert' : 'status'">
                <span>{{ aviso.texto }}</span>
                <button type="button" aria-label="Cerrar aviso" @click="aviso = null"><X :size="16" aria-hidden="true" /></button>
            </div>
        </Teleport>
    </div>
</template>

<style scoped>
.barra, .filtros, .acciones { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.barra { justify-content: space-between; }
.filtros { flex: 1 1 30rem; }
.filtros > :is(input, select) { width: 10.5rem; }
.buscar { position: relative; flex: 0 1 15rem; }
.buscar svg { position: absolute; top: 50%; left: .7rem; color: var(--text-muted); transform: translateY(-50%); pointer-events: none; }
.buscar input { padding-left: 2.1rem; }
.mias { display: flex; align-items: center; gap: .4rem; min-height: 2.5rem; padding-inline: .25rem; font-weight: 500; cursor: pointer; }
.aviso {
    position: fixed; bottom: 1.25rem; left: 50%; z-index: 1200; display: flex; align-items: flex-start; gap: .75rem;
    width: max-content; max-width: min(32rem, calc(100vw - 2rem)); transform: translateX(-50%); box-shadow: var(--shadow-overlay);
}
.aviso button { flex-shrink: 0; padding: .15rem; border-radius: var(--radius-sm); }
@media (max-width: 760px) {
    .filtros { display: grid; flex-basis: 100%; grid-template-columns: 1fr 1fr; }
    .filtros > :is(input, select) { width: 100%; }
    .acciones { width: 100%; justify-content: space-between; }
}
</style>
