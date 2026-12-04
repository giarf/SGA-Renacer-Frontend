<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowUpRight, CheckCheck, ClipboardList, History, ListTodo, Plus } from 'lucide-vue-next';
import { ApiError, apiService } from '../api/apiService';
import type { DestinoTarea, DetalleTarea, EstadoTarea, EventoTarea, ResponsableTarea, Tarea, TipoVinculoTarea } from '../types';

const router = useRouter();
const estados: Record<EstadoTarea, string> = {
    pendiente: 'Pendiente',
    en_curso: 'En curso',
    lista_para_verificar: 'Lista para verificar',
    cerrada: 'Cerrada'
};
const acciones: Record<EventoTarea['accion'], string> = {
    ...estados, creada: 'Creación', asignada: 'Reasignación', lista_para_verificar: 'Marcada para verificar'
};
const vistas = [
    { id: 'mias', etiqueta: 'Mis pendientes', estado: 'pendiente,en_curso', icono: ListTodo, vacio: 'No tienes tareas pendientes ni en curso.' },
    { id: 'verificar', etiqueta: 'Lista para verificar', estado: 'lista_para_verificar', icono: CheckCheck, vacio: 'No hay tareas listas para verificar.' },
    { id: 'abiertas', etiqueta: 'Todas las abiertas', estado: 'pendiente,en_curso,lista_para_verificar', icono: ClipboardList, vacio: 'No hay tareas abiertas.' },
    { id: 'cerradas', etiqueta: 'Historial de cerradas', estado: 'cerrada', icono: History, vacio: 'Todavía no hay tareas cerradas.' }
] as const;

const vistaId = ref<(typeof vistas)[number]['id']>('mias');
const vista = computed(() => vistas.find(v => v.id === vistaId.value)!);
const listado = ref<Tarea[]>([]);
const cargando = ref(false);
const errorLista = ref('');
const aviso = ref('');
const consulta = ref('');
const nombreResponsable = ref('');
const filtros = ref({ q: '', responsable: '' });
const porPagina = 20;
const pagina = ref(0);
const hayMas = ref(false);
const revision = ref(0);
const guardando = ref(false);
const creando = ref(false);
const descripcion = ref('');
const responsableId = ref<number | null>(null);
const tipoDestino = ref('');
const textoDestino = ref('');
const destinoId = ref<number | null>(null);
const destinos = ref<DestinoTarea[]>([]);
const tipos = ref<TipoVinculoTarea[]>([]);
const responsables = ref<ResponsableTarea[]>([]);
const buscandoDestino = ref(false);
const errorDestino = ref('');
const errorDirectorio = ref('');
const errorTipos = ref('');
const errorCreacion = ref('');
const detalleId = ref<number | null>(null);
const detalle = ref<DetalleTarea | null>(null);
const errorDetalle = ref('');
const reasignacion = ref<number | null | ''>('');

const mensaje = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';
const fecha = (valor: string) => new Date(valor).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
const etiquetaTipo = (tipo: string) => tipos.value.find(t => t.tipo === tipo)?.etiqueta ?? 'Registro';
const opcionesResponsables = (tipo?: string) => responsables.value.filter(r =>
    !tipos.value.some(t => t.tipo === tipo && t.requiereAdmin) || r.esAdmin
);

async function cargarDirectorio() {
    try {
        responsables.value = await apiService.getResponsablesTarea();
        errorDirectorio.value = '';
    } catch (error) {
        errorDirectorio.value = mensaje(error);
    }
}

onMounted(async () => {
    try { tipos.value = await apiService.getTiposVinculoTarea(); }
    catch (error) { errorTipos.value = mensaje(error); }
});

watch([vistaId, pagina, filtros, revision], async (_, __, onCleanup) => {
    const abort = new AbortController();
    onCleanup(() => abort.abort());
    cargando.value = true;
    errorLista.value = '';
    try {
        const datos = await apiService.getTareas({
            ...filtros.value, estado: vista.value.estado, mias: String(vistaId.value === 'mias'),
            limite: String(porPagina + 1), offset: String(pagina.value * porPagina)
        }, abort.signal);
        if (abort.signal.aborted) return;
        listado.value = datos.slice(0, porPagina);
        hayMas.value = datos.length > porPagina;
        if (!datos.length && pagina.value > 0) pagina.value--;
    } catch (error) {
        if (!abort.signal.aborted) errorLista.value = mensaje(error);
    } finally {
        if (!abort.signal.aborted) cargando.value = false;
    }
}, { immediate: true });

watch([tipoDestino, textoDestino], ([tipo, texto], _, onCleanup) => {
    const abort = new AbortController();
    destinoId.value = null;
    destinos.value = [];
    errorDestino.value = '';
    buscandoDestino.value = Boolean(tipo);
    if (!tipo) return;
    const timer = setTimeout(async () => {
        try {
            const resultados = await apiService.buscarDestinosTarea(tipo, texto.trim(), abort.signal);
            if (!abort.signal.aborted) destinos.value = resultados;
        } catch (error) {
            if (!abort.signal.aborted) errorDestino.value = mensaje(error);
        } finally {
            if (!abort.signal.aborted) buscandoDestino.value = false;
        }
    }, 250);
    onCleanup(() => { clearTimeout(timer); abort.abort(); });
});

watch(tipoDestino, () => {
    if (!opcionesResponsables(tipoDestino.value).some(r => r.id === responsableId.value)) responsableId.value = null;
});

function cambiarVista(id: typeof vistaId.value) {
    vistaId.value = id;
    pagina.value = 0;
    detalleId.value = null;
    consulta.value = '';
    nombreResponsable.value = '';
    aplicarFiltros();
}

function aplicarFiltros() {
    pagina.value = 0;
    filtros.value = { q: consulta.value.trim(), responsable: nombreResponsable.value.trim() };
}

function abrirFormulario() {
    creando.value = !creando.value;
    if (creando.value) void cargarDirectorio();
}

async function crear() {
    if (guardando.value || !descripcion.value.trim() || (tipoDestino.value && destinoId.value === null)) return;
    guardando.value = true;
    errorCreacion.value = '';
    try {
        const tarea = await apiService.crearTarea({
            descripcion: descripcion.value.trim(), responsableId: responsableId.value,
            vinculo: tipoDestino.value && destinoId.value !== null ? { tipo: tipoDestino.value, id: destinoId.value } : null
        });
        cambiarVista(responsableId.value === null ? 'mias' : 'abiertas');
        aviso.value = `Tarea #${tarea.id} creada.`;
        creando.value = false;
        descripcion.value = '';
        responsableId.value = null;
        tipoDestino.value = '';
        textoDestino.value = '';
    } catch (error) {
        errorCreacion.value = mensaje(error);
    } finally {
        guardando.value = false;
    }
}

async function cargarDetalle(id: number) {
    detalle.value = null;
    errorDetalle.value = '';
    try {
        const datos = await apiService.getTarea(id);
        if (detalleId.value === id) detalle.value = datos;
    } catch (error) {
        if (detalleId.value === id) errorDetalle.value = mensaje(error);
    }
}

function alternarDetalle(tarea: Tarea) {
    detalleId.value = detalleId.value === tarea.id ? null : tarea.id;
    reasignacion.value = '';
    if (detalleId.value === null) return;
    void cargarDetalle(tarea.id);
    if (tarea.puedeAsignar) void cargarDirectorio();
}

async function abrirRegistro(tarea: Tarea) {
    errorDetalle.value = '';
    try {
        const registro = await apiService.getDestinoTarea(tarea.id);
        await router.push(registro.ruta);
    } catch (error) {
        errorDetalle.value = mensaje(error);
    }
}

async function modificar(accion: () => Promise<Tarea>, texto: string) {
    if (guardando.value) return;
    guardando.value = true;
    errorDetalle.value = '';
    try {
        const tarea = await accion();
        aviso.value = `Tarea #${tarea.id}: ${texto}.`;
        reasignacion.value = '';
        revision.value++;
        await cargarDetalle(tarea.id);
    } catch (error) {
        if (error instanceof ApiError && error.status === 409 && detalleId.value !== null) {
            revision.value++;
            await cargarDetalle(detalleId.value);
        }
        errorDetalle.value = mensaje(error);
    } finally {
        guardando.value = false;
    }
}

function asignar(tarea: Tarea) {
    const responsable = reasignacion.value;
    if (responsable !== '') void modificar(() => apiService.asignarTarea(tarea, responsable), 'responsable actualizado');
}
</script>

<template>
    <div class="form-page space-y-4">
        <header class="page-toolbar items-center">
            <p class="text-sm text-[var(--text-muted)]">Organiza el trabajo diario y verifica lo que ya se hizo.</p>
            <button type="button" class="btn-primary px-4 py-2" :aria-expanded="creando" @click="abrirFormulario">
                <Plus v-if="!creando" :size="18" /> {{ creando ? 'Ocultar formulario' : 'Nueva tarea' }}
            </button>
        </header>

        <form v-if="creando" class="surface-card space-y-4 p-4 sm:p-5" @submit.prevent="crear">
            <h2 class="form-section-title">Nueva tarea</h2>
            <label class="campo">Descripción
                <textarea v-model="descripcion" required maxlength="2000" rows="3" placeholder="¿Qué hay que hacer?" />
            </label>
            <p class="text-sm text-[var(--text-muted)]">Describe la acción; corrige los datos personales en la ficha del registro.</p>
            <div class="grid gap-3 sm:grid-cols-2">
                <label class="campo">Responsable
                    <select v-model="responsableId">
                        <option :value="null">Yo</option>
                        <option v-for="r in opcionesResponsables(tipoDestino)" :key="r.id" :value="r.id">{{ r.nombre }}</option>
                    </select>
                </label>
                <label class="campo">Vincular a
                    <select v-model="tipoDestino" @change="textoDestino = ''">
                        <option value="">Sin vínculo</option>
                        <option v-for="tipo in tipos" :key="tipo.tipo" :value="tipo.tipo">{{ tipo.etiqueta }}</option>
                    </select>
                </label>
            </div>
            <p v-if="errorDirectorio" class="text-sm text-[var(--text-muted)]">No se cargaron otros responsables: {{ errorDirectorio }}</p>
            <p v-if="errorTipos" class="text-sm text-[var(--text-muted)]">No se cargaron los tipos de registro: {{ errorTipos }}</p>
            <div v-if="tipoDestino" class="grid gap-3 sm:grid-cols-2">
                <label class="campo">Buscar registro
                    <input v-model="textoDestino" type="search" maxlength="150" placeholder="Nombre o ID" />
                </label>
                <label class="campo">Elige un resultado
                    <select v-model="destinoId" :disabled="buscandoDestino || !destinos.length">
                        <option :value="null">{{ buscandoDestino ? 'Buscando…' : destinos.length ? 'Selecciona un registro' : 'Sin resultados' }}</option>
                        <option v-for="d in destinos" :key="d.id" :value="d.id">#{{ d.id }} · {{ d.nombre }}</option>
                    </select>
                </label>
                <p v-if="errorDestino" class="message-banner message-error sm:col-span-2" role="alert">{{ errorDestino }}</p>
            </div>
            <p v-if="errorCreacion" class="message-banner message-error" role="alert">{{ errorCreacion }}</p>
            <button type="submit" class="btn-primary px-4 py-2" :disabled="guardando || !descripcion.trim() || Boolean(tipoDestino && destinoId === null)">Crear tarea</button>
        </form>

        <p v-if="aviso" class="message-banner message-success" role="status">{{ aviso }}</p>
        <div class="segmented flex-wrap" role="group" aria-label="Vistas de tareas">
            <button v-for="v in vistas" :key="v.id" type="button" :class="{ 'is-active': vistaId === v.id }"
                :aria-pressed="vistaId === v.id" @click="cambiarVista(v.id)">
                <component :is="v.icono" :size="16" /> {{ v.etiqueta }}
            </button>
        </div>

        <section class="surface-card overflow-hidden" :aria-label="vista.etiqueta">
            <form class="filtros flex flex-wrap items-end gap-3 p-4" @submit.prevent="aplicarFiltros">
                <label class="campo min-w-44 flex-1">Descripción o ID<input v-model="consulta" type="search" maxlength="150" /></label>
                <label v-if="vistaId !== 'mias'" class="campo min-w-44 flex-1">Responsable<input v-model="nombreResponsable" type="search" maxlength="150" /></label>
                <button class="btn-secondary px-4 py-2" type="submit">Filtrar</button>
            </form>

            <p v-if="cargando" class="p-5 text-sm text-[var(--text-muted)]" role="status">Cargando tareas…</p>
            <div v-else-if="errorLista" class="p-4">
                <p class="message-banner message-error" role="alert">{{ errorLista }}</p>
                <button class="btn-secondary mt-3 px-4 py-2" type="button" @click="revision++">Reintentar</button>
            </div>
            <p v-else-if="!listado.length" class="p-6 text-sm text-[var(--text-muted)]">
                {{ filtros.q || filtros.responsable ? 'No hay tareas que coincidan con los filtros.' : vista.vacio }}
            </p>
            <ul v-else>
                <li v-for="tarea in listado" :key="tarea.id" class="fila p-4 sm:p-5">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="min-w-0 flex-1">
                            <p class="text-xs text-[var(--text-muted)]">#{{ tarea.id }} · {{ fecha(tarea.creadaEn) }}</p>
                            <h2 class="mt-1 whitespace-pre-line break-words font-semibold">{{ tarea.descripcion }}</h2>
                            <p class="mt-1 text-sm text-[var(--text-muted)]">
                                {{ tarea.responsableNombre }}<template v-if="tarea.vinculo"> · {{ etiquetaTipo(tarea.vinculo.tipo) }} #{{ tarea.vinculo.id }}</template>
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="estado" :data-estado="tarea.estado">{{ estados[tarea.estado] }}</span>
                            <button type="button" class="btn-secondary px-3 py-1.5 text-sm" :aria-expanded="detalleId === tarea.id"
                                @click="alternarDetalle(tarea)">{{ detalleId === tarea.id ? 'Ocultar detalle' : 'Ver detalle' }}</button>
                        </div>
                    </div>
                    <div v-if="detalleId === tarea.id" class="detalle mt-4 space-y-3 p-4">
                        <p v-if="errorDetalle" class="message-banner message-error" role="alert">{{ errorDetalle }}</p>
                        <p v-if="!detalle && !errorDetalle" role="status">Cargando detalle…</p>
                        <template v-if="detalle">
                            <button v-if="detalle.vinculo" class="btn-secondary px-3 py-1.5 text-sm" type="button" @click="abrirRegistro(detalle)">
                                <ArrowUpRight :size="16" /> Abrir registro vinculado
                            </button>
                            <div v-if="detalle.estadosDisponibles.length" class="flex flex-wrap gap-2" aria-label="Cambiar estado">
                                <button v-for="estado in detalle.estadosDisponibles" :key="estado" type="button" class="btn-secondary px-3 py-1.5 text-sm"
                                    :disabled="guardando" @click="modificar(() => apiService.cambiarEstadoTarea(detalle!, estado), estados[estado])">
                                    {{ estado === 'cerrada' ? 'Cerrar tarea' : estado === 'lista_para_verificar' ? 'Marcar lista para verificar' : `Pasar a ${estados[estado].toLowerCase()}` }}
                                </button>
                            </div>
                            <form v-if="detalle.puedeAsignar" class="flex flex-wrap items-end gap-2" @submit.prevent="asignar(detalle)">
                                <label class="campo">Reasignar responsable
                                    <select v-model="reasignacion">
                                        <option value="" disabled>Elige un responsable</option>
                                        <option :value="null">Yo</option>
                                        <option v-for="r in opcionesResponsables(detalle.vinculo?.tipo)" :key="r.id" :value="r.id">{{ r.nombre }}</option>
                                    </select>
                                </label>
                                <button type="submit" class="btn-secondary px-3 py-2 text-sm" :disabled="guardando || reasignacion === ''">Asignar</button>
                                <p v-if="errorDirectorio" class="w-full text-sm text-[var(--text-muted)]">No se cargaron otros responsables: {{ errorDirectorio }}</p>
                            </form>
                            <h3 class="font-semibold">Historial</h3>
                            <ol class="space-y-1 text-sm text-[var(--text-muted)]">
                                <li v-for="(evento, i) in detalle.historial" :key="i">
                                    <strong>{{ acciones[evento.accion] }}</strong> · {{ evento.actorNombre }} · {{ fecha(evento.fecha) }}
                                </li>
                            </ol>
                        </template>
                    </div>
                </li>
            </ul>
            <footer v-if="!cargando && !errorLista && (pagina || hayMas)" class="fila flex items-center justify-between gap-3 p-4">
                <button type="button" class="btn-secondary px-3 py-1.5" :disabled="!pagina" @click="pagina--; detalleId = null">Anterior</button>
                <span class="text-sm text-[var(--text-muted)]">Página {{ pagina + 1 }}</span>
                <button type="button" class="btn-secondary px-3 py-1.5" :disabled="!hayMas" @click="pagina++; detalleId = null">Siguiente</button>
            </footer>
        </section>
    </div>
</template>

<style scoped>
.filtros, .detalle { background: var(--bg-base); }
.fila, .detalle { border-top: 1px solid var(--card-border); }
.detalle { border-radius: .65rem; }
.campo { display: grid; gap: .35rem; font-size: .875rem; font-weight: 600; }
.campo :is(input, select, textarea) {
    width: 100%; padding: .5rem .65rem; border: 1px solid var(--input-border); border-radius: .5rem;
    background: var(--bg-card); color: var(--text-primary); font-weight: 400;
}
.campo :is(input, select, textarea):focus-visible { outline: 2px solid var(--accent-color); outline-offset: 1px; }
.estado {
    padding: .25rem .55rem; border-radius: 999px; background: var(--bg-base);
    border: 1px solid var(--card-border); font-size: .75rem; font-weight: 700;
}
.estado[data-estado="lista_para_verificar"] { color: var(--accent-color); border-color: var(--accent-color); }
</style>
