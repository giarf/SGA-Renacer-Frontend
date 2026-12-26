<script setup lang="ts">
import { matchesSearch } from '../utils/search';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ArrowUpRight, CalendarCheck, CalendarDays, Check, ClipboardList, Columns3, Link, LoaderCircle, Plus, Search, Trash2, UserPlus, Users } from 'lucide-vue-next';
import { ApiError, apiService } from '../api/apiService';
import { esAdmin } from '../auth/accesos';
import AsistenciaCelda from '../components/AsistenciaCelda.vue';
import AsistenciaDialog from '../components/AsistenciaDialog.vue';
import CompartirAcceso from '../components/CompartirAcceso.vue';
import ModalCrearPersona from '../components/ModalCrearPersona.vue';
import { buscarCoherente } from '../components/EntidadSelector.vue';
import GrupoAsistencia from '../components/GrupoAsistencia.vue';
import HuellaContinua from '../components/HuellaContinua.vue';
import TablaHerramientas from '../components/TablaHerramientas.vue';
import type { PersonaGrupo } from '../utils/grupoAsistencia';
import type { ColumnaAsistencia, DetalleAsistencia, EntidadResumen, EventoAsistencia, PersonaIdentificada, TipoColumnaAsistencia, ValorAsistencia } from '../types';

const route = useRoute();
const router = useRouter();
const eventoId = computed(() => Number(route.params.eventoId) || null);
const eventos = ref<EventoAsistencia[]>([]);
const detalle = ref<DetalleAsistencia | null>(null);
const loading = ref(true);
const refreshing = ref(false);
const connected = ref(false);
/** La API respondió 403: el evento no está compartido (o dejó de estarlo). Detiene la consulta periódica. */
const sinAcceso = ref(false);
const lastSync = ref('');
const busy = ref(false);
const pendingWrites = ref(0);
const working = computed(() => busy.value || pendingWrites.value > 0);
const error = ref('');
const notice = ref('');
const eventFilter = ref('');
const tableFilter = ref('');
const tabla = ref<HTMLTableElement | null>(null);
const search = ref('');
const results = ref<EntidadResumen[]>([]);
const searching = ref(false);
const searchError = ref('');
const showResults = ref(false);
const activeResult = ref(0);
const searchInput = ref<HTMLInputElement | null>(null);
const newPersonOpen = ref(false);
const grupoPersona = ref<{ id: number; nombreCompleto: string } | null>(null);
const modal = ref<'event' | 'column' | 'delete' | null>(null);
const modalError = ref('');
const eventForm = ref({ nombre: '', fecha: '', descripcion: '' });
const columnForm = ref<{ nombre: string; tipo: TipoColumnaAsistencia }>({ nombre: '', tipo: 'boolean' });
const deletion = ref<{ kind: 'event' | 'column' | 'person'; id: number; eventoId: number; name: string } | null>(null);
/** Error de la primera carga: se borra solo cuando una consulta posterior funciona. */
let errorCarga = '';
let revision = 0;
let readSequence = 0;
let searchSequence = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let disposed = false;

const filteredEvents = computed(() => eventos.value.filter(e => matchesSearch(eventFilter.value, e.nombre)));
const asistenteVinculado = computed(() => Number(route.query.asistente) || null);
const asistentes = computed(() => (detalle.value?.asistentes ?? []).filter(p =>
    (!asistenteVinculado.value || asistenteVinculado.value === p.id) && matchesSearch(tableFilter.value, p.nombreCompleto, p.rut)
));
const presentIds = computed(() => new Set(detalle.value?.asistentes.map(p => p.personaId)));
const modalTitle = computed(() => modal.value === 'event' ? 'Crear evento' : modal.value === 'column' ? 'Agregar columna' : deletion.value?.kind === 'event' ? 'Eliminar evento' : deletion.value?.kind === 'column' ? 'Eliminar columna' : 'Quitar asistencia');
const fecha = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
const hora = (value: string) => new Date(value).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
const errorText = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación.';

async function refresh() {
    const id = eventoId.value;
    const sequence = ++readSequence;
    const version = revision;
    refreshing.value = true;
    try {
        const data = id ? await apiService.getAsistencia(id) : await apiService.getEventosAsistencia();
        if (disposed || sequence !== readSequence || version !== revision || working.value) return;
        if (id) detalle.value = data as DetalleAsistencia;
        else eventos.value = data as EventoAsistencia[];
        connected.value = true;
        sinAcceso.value = false;
        if (errorCarga && error.value === errorCarga) error.value = '';
        errorCarga = '';
        lastSync.value = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    } catch (e) {
        if (disposed || sequence !== readSequence) return;
        connected.value = false;
        if (e instanceof ApiError && e.status === 403) cerrarSinAcceso();
        else if (e instanceof ApiError && e.status === 404) {
            detalle.value = null;
            error.value = 'Este evento fue eliminado. Vuelve a los eventos para continuar.';
        } else if (loading.value) error.value = errorCarga = errorText(e);
    } finally {
        if (sequence === readSequence && !disposed) { refreshing.value = false; loading.value = false; }
    }
}

function cerrarSinAcceso() {
    sinAcceso.value = true;
    detalle.value = null;
    eventos.value = [];
    error.value = '';
    notice.value = '';
    search.value = '';
    modal.value = null;
    newPersonOpen.value = false;
    grupoPersona.value = null;
}

watch(() => route.params.eventoId, () => {
    ++revision;
    ++searchSequence;
    detalle.value = null;
    loading.value = true;
    connected.value = false;
    sinAcceso.value = false;
    error.value = '';
    notice.value = '';
    search.value = '';
    tableFilter.value = '';
    modal.value = null;
    newPersonOpen.value = false;
    grupoPersona.value = null;
    void refresh();
}, { immediate: true });

watch(search, query => {
    clearTimeout(searchTimer);
    const sequence = ++searchSequence;
    results.value = [];
    searchError.value = '';
    activeResult.value = 0;
    showResults.value = query.trim().length >= 2;
    searching.value = showResults.value;
    if (!showResults.value) return;
    searchTimer = setTimeout(async () => {
        try {
            // Misma búsqueda que EntidadSelector (nombre/apellido en cualquier orden, sin tildes, RUT con o sin formato).
            const data = await buscarCoherente(query.trim(), 'PersonaNatural');
            if (sequence === searchSequence && !disposed) results.value = data.filter(p => p.tipoEntidad === 'PersonaNatural').slice(0, 20);
        } catch (e) {
            if (sequence === searchSequence && !disposed) searchError.value = errorText(e);
        } finally {
            if (sequence === searchSequence && !disposed) searching.value = false;
        }
    }, 250);
});

async function mutate(action: () => Promise<void>) {
    if (working.value) return;
    busy.value = true;
    ++revision;
    error.value = '';
    notice.value = '';
    modalError.value = '';
    try { await action(); }
    catch (e) {
        if (modal.value) modalError.value = errorText(e);
        else error.value = errorText(e);
    } finally {
        busy.value = false;
        ++revision;
        if (!disposed) await refresh();
    }
}

function openEvent() {
    const today = new Date();
    eventForm.value = { nombre: '', fecha: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`, descripcion: '' };
    modalError.value = '';
    modal.value = 'event';
}

async function createEvent() {
    await mutate(async () => {
        const result = await apiService.crearEventoAsistencia({ ...eventForm.value, nombre: eventForm.value.nombre.trim() });
        modal.value = null;
        await router.push(`/asistencia/${result.id}`);
    });
}

function openColumn() {
    columnForm.value = { nombre: '', tipo: 'boolean' };
    modalError.value = '';
    modal.value = 'column';
}

async function createColumn() {
    const id = eventoId.value;
    if (!id) return;
    await mutate(async () => {
        await apiService.crearColumnaAsistencia(id, { ...columnForm.value, nombre: columnForm.value.nombre.trim() });
        modal.value = null;
        notice.value = 'Columna agregada. Ya está disponible para todos los asistentes.';
    });
}

async function addPerson(personaId: number, nombre: string) {
    const id = eventoId.value;
    if (!id || presentIds.value.has(personaId)) return;
    await mutate(async () => {
        const result = await apiService.agregarAsistente(id, personaId);
        search.value = '';
        showResults.value = false;
        notice.value = result.creada ? `${nombre}: asistencia registrada.` : `${nombre} ya estaba en la asistencia. No se duplicó el registro.`;
        await nextTick();
        searchInput.value?.focus();
    });
    searchInput.value?.focus();
}

async function personCreated(rut: string, id?: number) {
    if (id) await addPerson(id, 'Nueva persona');
    else search.value = rut;
}

function chooseActive() {
    const person = results.value[activeResult.value];
    if (showResults.value && person) abrirGrupo(person);
}

function abrirGrupo(person: EntidadResumen) {
    if (working.value) return;
    error.value = '';
    grupoPersona.value = { id: person.id, nombreCompleto: person.nombreCompleto };
    showResults.value = false;
}
// El backend ya registró la asistencia (idempotente); aquí solo se refleja en la lista y se refresca.
const huellaPausada = computed(() => modal.value !== null || newPersonOpen.value || grupoPersona.value !== null);
function registradaPorHuella({ persona, asistenciaId, creada }: { persona: PersonaIdentificada; asistenciaId: number; creada: boolean }) {
    ++revision;
    const actual = detalle.value;
    if (actual && !actual.asistentes.some(p => p.id === asistenciaId || p.personaId === persona.id)) {
        actual.asistentes.unshift({ id: asistenciaId, personaId: persona.id, nombreCompleto: persona.nombreCompleto, rut: persona.rut ?? null, llegada: new Date().toISOString(), valores: {} });
        if (creada) actual.evento.totalAsistentes++;
    }
    if (!disposed && !working.value) void refresh();
}
function grupoPorHuella(persona: PersonaIdentificada) {
    abrirGrupo({ id: persona.id, nombreCompleto: persona.nombreCompleto, tipoEntidad: 'PersonaNatural', identificador: persona.rut ?? '' });
}
async function agregarGrupo(personas: PersonaGrupo[]) {
    const id = eventoId.value;
    if (!id) return;
    await mutate(async () => {
        let creadas = 0;
        for (const p of personas) {
            if (presentIds.value.has(p.id)) continue;
            try {
                const result = await apiService.agregarAsistente(id, p.id);
                if (result.creada) creadas++;
            } catch (e) {
                throw new Error(`${creadas} asistencias nuevas guardadas. Falló ${p.nombreCompleto}: ${errorText(e)}. Puedes reintentar; no se duplicarán las asistencias.`);
            }
        }
        grupoPersona.value = null;
        search.value = '';
        notice.value = `${creadas} asistencias registradas. Las personas que ya estaban presentes no se duplicaron.`;
    });
}

function confirmDelete(kind: 'event' | 'column' | 'person', id: number, name: string, eventId = eventoId.value) {
    if (!eventId) return;
    deletion.value = { kind, id, name, eventoId: eventId };
    modalError.value = '';
    modal.value = 'delete';
}

async function performDelete() {
    const target = deletion.value;
    if (!target) return;
    await mutate(async () => {
        if (target.kind === 'event') {
            await apiService.eliminarEventoAsistencia(target.id);
            if (eventoId.value === target.id) await router.push('/asistencia');
        } else if (target.kind === 'column') await apiService.eliminarColumnaAsistencia(target.eventoId, target.id);
        else await apiService.quitarAsistente(target.eventoId, target.id);
        modal.value = null;
        notice.value = target.kind === 'person' ? 'Asistencia retirada. La persona sigue en el sistema.' : 'Eliminado correctamente.';
    });
}

async function saveCell(asistenciaId: number, columnaId: number, dato: ValorAsistencia): Promise<ValorAsistencia> {
    const id = eventoId.value;
    if (!id) throw new Error('Selecciona un evento.');
    // The page owns pending requests even if a filter or remote deletion unmounts the cell.
    ++pendingWrites.value;
    ++revision;
    error.value = '';
    try {
        const result = await apiService.guardarValorAsistencia(id, asistenciaId, columnaId, dato);
        const row = detalle.value?.evento.id === id ? detalle.value.asistentes.find(p => p.id === asistenciaId) : undefined;
        if (row) row.valores[String(columnaId)] = result;
        return result;
    } catch (e) {
        error.value = errorText(e);
        throw e;
    } finally {
        --pendingWrites.value;
        ++revision;
        if (!disposed && !working.value) void refresh();
    }
}

function summary(column: ColumnaAsistencia) {
    const values = (detalle.value?.asistentes ?? []).map(p => p.valores[String(column.id)]?.valor);
    if (column.tipo === 'boolean') return `${values.filter(v => v === true).length} sí · ${values.filter(v => v === false).length} no`;
    if (column.tipo === 'number') return `Total: ${values.reduce<number>((sum, v) => sum + (typeof v === 'number' ? v : 0), 0).toLocaleString('es-CL')}`;
    const count = values.filter(v => typeof v === 'string' && v.trim()).length;
    return `${count} ${count === 1 ? 'respuesta' : 'respuestas'}`;
}

async function copyLink() {
    try { await navigator.clipboard.writeText(window.location.href); notice.value = 'Enlace copiado. Ábrelo en otro equipo con acceso al sistema.'; }
    catch { error.value = 'No se pudo copiar el enlace. Puedes copiar la dirección del navegador.'; }
}

function resume() { if (!document.hidden && !sinAcceso.value && !working.value && !refreshing.value) void refresh(); }
onMounted(() => {
    pollTimer = setInterval(resume, 3000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
});
onBeforeUnmount(() => {
    disposed = true;
    ++readSequence;
    ++searchSequence;
    clearTimeout(searchTimer);
    clearInterval(pollTimer);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', resume);
});
</script>

<template>
    <main class="attendance-page">
        <header v-if="eventoId" class="event-header">
            <RouterLink to="/asistencia" class="back-link" aria-label="Todos los eventos" title="Todos los eventos"><ArrowLeft :size="18" /></RouterLink>
            <div class="event-title">
                <h1>{{ detalle?.evento.nombre ?? 'Asistencia del evento' }}</h1>
                <p v-if="detalle" class="event-meta"><CalendarDays :size="14" class="shrink-0" /> <span class="shrink-0">{{ fecha(detalle.evento.fecha) }}</span><span v-if="detalle.evento.descripcion" class="truncate" :title="detalle.evento.descripcion">· {{ detalle.evento.descripcion }}</span></p>
            </div>
            <template v-if="detalle">
                <div class="attendance-count"><strong>{{ detalle.asistentes.length }}</strong><span>presentes</span></div>
                <div class="sync-status" :class="{ offline: !connected }" :title="lastSync ? `Última actualización ${lastSync}` : 'Conectando con el evento'"><span class="sync-dot" /><strong>{{ pendingWrites ? 'Guardando…' : connected ? (lastSync ? `Actualizado ${lastSync}` : 'Conectando…') : 'Reconectando…' }}</strong></div>
                <div class="flex flex-wrap gap-1 items-center">
                    <CompartirAcceso class="btn-secondary !py-2" tipo="evento_asistencia" :recurso-id="detalle.evento.id" :nombre="`«${detalle.evento.nombre}»`" />
                    <button class="btn-secondary !py-2" @click="copyLink"><Link :size="16" /> Copiar enlace</button>
                    <button class="btn-ghost !p-2" aria-label="Eliminar evento" :disabled="working" @click="confirmDelete('event', detalle.evento.id, detalle.evento.nombre)"><Trash2 :size="18" /></button>
                </div>
            </template>
        </header>

        <div v-if="error" role="alert" class="message error-message">{{ error }} <button class="underline ml-2" @click="refresh">Reintentar</button></div>
        <div v-if="notice" role="status" class="message success-message"><Check :size="18" /> {{ notice }} <button class="ml-auto" aria-label="Cerrar aviso" @click="notice = ''">×</button></div>
        <div v-if="!loading && !connected && !sinAcceso" role="status" class="message error-message">No se pudo actualizar la lista. Reintentando automáticamente…</div>
        <div v-if="loading" class="empty-state"><LoaderCircle class="animate-spin" :size="28" /><p>Cargando asistencia…</p></div>

        <div v-else-if="sinAcceso" role="alert" class="empty-state surface-card">
            <CalendarCheck :size="44" class="accent" />
            <h2>No tienes acceso a esta asistencia</h2>
            <p>No está compartida contigo o tu acceso terminó. Si la necesitas, pide a un administrador que la comparta contigo.</p>
            <div class="flex flex-wrap justify-center gap-2 mt-2"><button class="btn-secondary" :disabled="refreshing" @click="refresh">Volver a intentar</button><RouterLink v-if="eventoId" to="/asistencia" class="btn-primary">Ver mis eventos</RouterLink></div>
        </div>

        <template v-else-if="!eventoId">
            <div class="section-bar">
                <div class="flex flex-wrap items-center gap-3">
                    <label class="search-field"><Search :size="18" /><input v-model="eventFilter" aria-label="Buscar evento" placeholder="Buscar evento…" /></label>
                    <p class="muted text-sm">{{ eventos.length }} {{ eventos.length === 1 ? 'evento' : 'eventos' }}</p>
                </div>
                <button v-if="esAdmin" class="btn-primary" :disabled="working" @click="openEvent"><Plus :size="19" /> Crear evento</button>
            </div>
            <div v-if="!eventos.length && connected" class="empty-state surface-card">
                <CalendarCheck :size="44" class="accent" />
                <template v-if="esAdmin">
                    <h2>El próximo encuentro empieza aquí</h2>
                    <button class="btn-primary mt-2" @click="openEvent"><Plus :size="18" /> Crear primer evento</button>
                </template>
                <template v-else>
                    <h2>No tienes eventos compartidos</h2>
                    <p>Para ver una lista de asistencia, un administrador debe compartir el evento contigo.</p>
                </template>
            </div>
            <p v-else-if="eventos.length && !filteredEvents.length" class="empty-state muted">No hay eventos que coincidan con la búsqueda.</p>
            <div class="events-grid">
                <article v-for="event in filteredEvents" :key="event.id" class="event-card">
                    <RouterLink :to="`/asistencia/${event.id}`" class="event-link">
                        <span class="event-date"><CalendarDays :size="16" /> {{ fecha(event.fecha) }}</span>
                        <h2>{{ event.nombre }}</h2>
                        <p v-if="event.descripcion" class="muted event-description">{{ event.descripcion }}</p>
                        <span class="event-bottom"><span class="flex items-center gap-2"><Users :size="18" /> <strong>{{ event.totalAsistentes }}</strong> asistentes</span><ArrowUpRight :size="22" /></span>
                    </RouterLink>
                    <button class="event-delete btn-ghost !p-2" :aria-label="`Eliminar ${event.nombre}`" :disabled="working" @click="confirmDelete('event', event.id, event.nombre, event.id)"><Trash2 :size="16" /></button>
                </article>
            </div>
        </template>

        <template v-else-if="detalle">
            <section class="arrival-panel" aria-labelledby="arrival-title">
                <div class="arrival-label"><UserPlus :size="20" /><h2 id="arrival-title">Registrar llegada</h2></div>
                <div class="person-search">
                    <label for="attendance-person-search" class="sr-only">Buscar persona por nombre o RUT</label>
                    <div class="search-field large"><Search :size="20" /><input id="attendance-person-search" ref="searchInput" v-model="search" placeholder="Nombre o RUT de la persona…" autocomplete="off" role="combobox" :aria-expanded="showResults" aria-controls="attendance-person-results" :aria-activedescendant="showResults && results.length ? `person-result-${activeResult}` : undefined" :disabled="busy" @focus="showResults = search.trim().length >= 2" @keydown.down.prevent="activeResult = Math.min(activeResult + 1, results.length - 1)" @keydown.up.prevent="activeResult = Math.max(0, activeResult - 1)" @keydown.enter.prevent="chooseActive" @keydown.esc="showResults = false" /> <LoaderCircle v-if="searching" :size="18" class="animate-spin" /></div>
                    <div v-if="showResults" class="search-dropdown">
                        <p v-if="searching" class="p-4 muted" role="status">Buscando personas…</p>
                        <p v-else-if="searchError" class="p-4" role="alert">{{ searchError }}</p>
                        <div v-else-if="!results.length" class="p-4"><p class="muted mb-2">No encontramos personas.</p><button type="button" class="btn-primary" :disabled="working" @click="showResults = false; newPersonOpen = true">Crear «{{ search.trim() }}» y agregar</button></div>
                        <ul id="attendance-person-results" role="listbox" aria-label="Personas encontradas">
                            <li v-for="(person, index) in results" :id="`person-result-${index}`" :key="person.id" role="option" :aria-selected="index === activeResult">
                                <button type="button" class="person-result" :class="{ active: index === activeResult }" :disabled="working" @click="abrirGrupo(person)">
                                    <span><strong>{{ person.nombreCompleto }}</strong><small>{{ person.rut || person.identificador }}{{ presentIds.has(person.id) ? ' · Ya presente' : '' }}</small></span><span class="result-action">Ver grupo <Users :size="16" /></span>
                                </button>
                            </li>
                        </ul>
                        <p v-if="results.length === 20" class="p-3 text-xs muted">Mostrando 20 resultados. Escribe más para precisar la búsqueda.</p>
                    </div>
                </div>
                <HuellaContinua :key="detalle.evento.id" :evento-id="detalle.evento.id" :pausado="huellaPausada" @registrada="registradaPorHuella" @grupo="grupoPorHuella" />
                <button class="btn-secondary" :disabled="working" @click="showResults = false; newPersonOpen = true"><Plus :size="17" /> Nueva persona</button>
            </section>

            <section class="attendance-sheet" aria-labelledby="sheet-title">
                <h2 id="sheet-title" class="sr-only">Lista de asistencia</h2>
                <TablaHerramientas v-model:busqueda="tableFilter" :tabla="tabla" :titulo="detalle.evento.nombre" :detalle="`${asistentes.length} de ${detalle.asistentes.length} asistentes`" placeholder="Buscar en esta lista…">
                    <RouterLink v-if="asistenteVinculado" class="tool" :to="{ name: 'asistencia', params: { eventoId: String(eventoId) } }">Ver todos los asistentes</RouterLink>
                    <button type="button" class="tool" :disabled="working" @click="openColumn"><Columns3 :size="14" /> Agregar columna</button>
                </TablaHerramientas>
                <div v-if="detalle.columnas.length" class="column-totals" aria-label="Totales del evento"><div v-for="column in detalle.columnas" :key="column.id"><span>{{ column.nombre }}</span><strong>{{ summary(column) }}</strong></div></div>
                <div class="list-scroll" tabindex="0" aria-label="Listado de asistentes" role="region">
                    <table ref="tabla" class="list-table list-pin-first">
                        <thead><tr><th class="person-column">Persona</th><th>RUT</th><th>Llegada</th><th v-for="column in detalle.columnas" :key="column.id"><div class="column-heading"><span>{{ column.nombre }}<small>{{ column.tipo === 'boolean' ? 'Sí / No' : column.tipo === 'number' ? 'Número' : 'Texto' }}</small></span><button class="btn-ghost !p-2" :aria-label="`Eliminar columna ${column.nombre}`" :disabled="working" @click="confirmDelete('column', column.id, column.nombre)"><Trash2 :size="14" /></button></div></th><th class="no-print"><span class="sr-only">Acciones</span></th></tr></thead>
                        <tbody>
                            <tr v-for="person in asistentes" :key="person.id"><td class="person-column"><span class="person-name">{{ person.nombreCompleto }}</span></td><td class="rut-cell">{{ person.rut || 'Sin RUT' }}</td><td class="muted tabular-nums">{{ hora(person.llegada) }}</td><td v-for="column in detalle.columnas" :key="column.id"><AsistenciaCelda :persona-nombre="person.nombreCompleto" :columna="column" :dato="person.valores[String(column.id)]" :save-value="dato => saveCell(person.id, column.id, dato)" /></td><td><button class="btn-ghost !p-2" :aria-label="`Quitar asistencia de ${person.nombreCompleto}`" :disabled="working" @click="confirmDelete('person', person.id, person.nombreCompleto)"><Trash2 :size="16" /></button></td></tr>
                        </tbody>
                    </table>
                </div>
                <div v-if="!detalle.asistentes.length" class="empty-state sheet-empty"><ClipboardList :size="34" class="accent" /><h3>Esperando a la primera persona</h3></div>
                <p v-else-if="!asistentes.length" class="empty-state muted">No hay asistentes que coincidan con la búsqueda.</p>
                <footer class="grid-footer">{{ asistentes.length }}<template v-if="asistentes.length !== detalle.asistentes.length"> de {{ detalle.asistentes.length }}</template> asistentes</footer>
            </section>
        </template>

        <AsistenciaDialog :open="modal !== null" :title="modalTitle" :busy="busy" @close="modal = null">
            <p v-if="modalError" role="alert" class="message error-message mb-4">{{ modalError }}</p>
            <form v-if="modal === 'event'" class="dialog-form" @submit.prevent="createEvent">
                <label>Nombre del evento<input v-model="eventForm.nombre" required maxlength="120" placeholder="Ej. 18 de septiembre" autofocus :disabled="busy" /></label>
                <label>Fecha<input v-model="eventForm.fecha" type="date" required :disabled="busy" /></label>
                <label>Descripción <span class="font-normal">(opcional)</span><textarea v-model="eventForm.descripcion" maxlength="2000" rows="3" placeholder="Lugar, motivo u otros detalles del encuentro" :disabled="busy" /></label>
                <div class="dialog-actions"><button type="button" class="btn-secondary" :disabled="busy" @click="modal = null">Cancelar</button><button class="btn-primary" :disabled="busy || !eventForm.nombre.trim()">{{ busy ? 'Creando…' : 'Crear evento' }}</button></div>
            </form>
            <form v-else-if="modal === 'column'" class="dialog-form" @submit.prevent="createColumn">
                <label>Nombre de la columna<input v-model="columnForm.nombre" required maxlength="120" placeholder="Ej. Traje típico o Recibió choripán" autofocus :disabled="busy" /></label>
                <label>Tipo de respuesta<select v-model="columnForm.tipo" :disabled="busy"><option value="boolean">Sí / No — marcar con un clic</option><option value="text">Texto — notas o respuestas libres</option><option value="number">Número — cantidades</option></select></label>
                <div class="dialog-actions"><button type="button" class="btn-secondary" :disabled="busy" @click="modal = null">Cancelar</button><button class="btn-primary" :disabled="busy || !columnForm.nombre.trim()">{{ busy ? 'Agregando…' : 'Agregar columna' }}</button></div>
            </form>
            <div v-else-if="modal === 'delete' && deletion" class="dialog-form">
                <p><strong>{{ deletion.name }}</strong></p>
                <p class="muted">{{ deletion.kind === 'event' ? 'Se eliminarán el evento, su lista de asistencia y todas sus columnas. Las personas seguirán en el sistema. Esta acción no se puede deshacer.' : deletion.kind === 'column' ? 'Se eliminará esta columna y todas sus respuestas en el evento. Esta acción no se puede deshacer.' : 'Se quitará a esta persona de la lista y se borrarán sus respuestas en este evento. Su ficha seguirá en el sistema.' }}</p>
                <div class="dialog-actions"><button class="btn-secondary" :disabled="busy" autofocus @click="modal = null">Cancelar</button><button class="btn-primary" :disabled="busy" @click="performDelete">{{ busy ? 'Eliminando…' : deletion.kind === 'person' ? 'Quitar asistencia' : 'Sí, eliminar' }}</button></div>
            </div>
        </AsistenciaDialog>
        <ModalCrearPersona :is-open="newPersonOpen" :initial-search="search" @close="newPersonOpen = false" @created="personCreated" />
        <GrupoAsistencia v-if="grupoPersona" :key="`${eventoId}-${grupoPersona.id}`" :persona="grupoPersona" :presentes="presentIds" :busy="working" :save-error="error" @close="grupoPersona = null" @agregar="agregarGrupo" />
    </main>
</template>

<style scoped>
.attendance-page { max-width: 1600px; margin: 0 auto; padding: 1rem 1.5rem; color: var(--text-primary); }
.page-heading { display: flex; justify-content: space-between; align-items: center; gap: 1.5rem; margin-bottom: 1.25rem; }
.eyebrow { color: var(--accent-color); text-transform: uppercase; letter-spacing: .18em; font-size: .7rem; font-weight: 700; margin-bottom: .5rem; }
h1 { font-size: clamp(1.8rem, 3vw, 2.5rem); line-height: 1.2; font-weight: 750; letter-spacing: -.035em; overflow-wrap: anywhere; }
h2, h3 { font-weight: 700; }
.muted { color: var(--text-muted); }
.accent { color: var(--accent-color); }
.back-link { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border-radius: .6rem; flex-shrink: 0; color: var(--text-muted); border: 1px solid var(--card-border); }
.back-link:hover { color: var(--accent-color); border-color: var(--accent-color); }
.event-header { display: flex; align-items: center; gap: 1rem; padding: .6rem .9rem; margin-bottom: .75rem; background: var(--bg-card); border: 1px solid var(--card-border); border-radius: .9rem; }
.event-title { flex: 1; min-width: 0; }
.event-title h1 { font-size: 1.25rem; letter-spacing: -.02em; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.event-meta { display: flex; align-items: center; gap: .35rem; font-size: .75rem; color: var(--text-muted); min-width: 0; }
.section-bar { display: flex; justify-content: space-between; gap: 1rem; align-items: center; margin-bottom: 1rem; }
.search-field { display: flex; align-items: center; gap: .5rem; background: var(--input-bg); border: 1px solid var(--input-border); padding: 0 .8rem; border-radius: .75rem; color: var(--text-muted); }
.search-field input { border: 0; box-shadow: none; background: transparent; padding-left: .1rem; min-width: 0; }
.search-field:focus-within { outline: 2px solid var(--accent-color); outline-offset: 2px; }
.search-field input:focus { box-shadow: none; }
.events-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 1.25rem; }
.event-card { position: relative; background: var(--bg-card); border: 1px solid var(--card-border); border-radius: 1.25rem; transition: border-color .18s, box-shadow .18s; overflow: hidden; }
.event-card:hover { border-color: var(--accent-color); box-shadow: var(--shadow-soft); }
.event-link { display: block; padding: 1.5rem; color: var(--text-primary); height: 100%; }
.event-date { display: flex; gap: .5rem; align-items: center; color: var(--text-muted); font-size: .8rem; padding-right: 1.4rem; }
.event-card h2 { font-size: 1.45rem; letter-spacing: -.03em; margin-top: 1.25rem; overflow-wrap: anywhere; }
.event-description { font-size: .9rem; margin: .5rem 0 1.8rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 2.6rem; }
.event-bottom { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--card-border); padding-top: 1rem; color: var(--accent-color); font-size: .85rem; }
.event-delete { position: absolute; right: .6rem; top: .85rem; }
.empty-state { padding: 3.5rem 1rem; display: flex; flex-direction: column; align-items: center; text-align: center; gap: .75rem; }
.empty-state h2 { font-size: 1.4rem; }
.empty-state p { color: var(--text-muted); max-width: 30rem; }
.message { display: flex; gap: .65rem; align-items: center; padding: .9rem 1rem; border: 1px solid var(--card-border); border-radius: .75rem; margin-bottom: 1rem; font-size: .9rem; }
.error-message { background: var(--surface-strong); border-left: 3px solid #d58925; }
.success-message { background: var(--accent-color-muted); color: var(--text-primary); }
.attendance-count { display: flex; align-items: baseline; gap: .4rem; flex-shrink: 0; padding: 0 1rem; border-left: 1px solid var(--card-border); border-right: 1px solid var(--card-border); }
.attendance-count strong { font-size: 1.75rem; font-weight: 750; letter-spacing: -.04em; line-height: 1; color: var(--accent-color); }
.attendance-count span { font-size: .8rem; color: var(--text-muted); }
.sync-status { display: flex; align-items: center; gap: .45rem; font-size: .7rem; flex-shrink: 0; white-space: nowrap; }
.sync-status strong { color: var(--text-muted); font-weight: 500; }
.sync-dot { width: 8px; height: 8px; border-radius: 100%; background: #24a176; flex-shrink: 0; }
.offline .sync-dot { background: #d58925; }
.arrival-panel { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1rem; padding: .75rem 1rem; border-radius: .9rem; background: var(--accent-color-muted); margin-bottom: .75rem; }
.arrival-label { display: flex; gap: .5rem; align-items: center; white-space: nowrap; }
.arrival-label h2 { font-size: .95rem; }
.arrival-label > svg { color: var(--accent-color); flex-shrink: 0; }
.arrival-label p { font-size: .75rem; margin-top: .2rem; }
.person-search { flex: 1; position: relative; min-width: 200px; }
.large { background: var(--bg-card); min-height: 42px; }
.search-dropdown { position: absolute; top: calc(100% + .5rem); left: 0; right: 0; z-index: 20; border: 1px solid var(--card-border); background: var(--bg-card); box-shadow: var(--shadow-soft); border-radius: .75rem; overflow: auto; max-height: 360px; }
.person-result { display: flex; align-items: center; justify-content: space-between; gap: 1rem; text-align: left; width: 100%; padding: .8rem 1rem; border-bottom: 1px solid var(--card-border); }
.person-result.active, .person-result:hover { background: var(--surface-muted); }
.person-result strong, .person-result small { display: block; }
.person-result strong { font-size: .9rem; }
.person-result small { color: var(--text-muted); font-size: .75rem; margin-top: .2rem; }
.result-action { display: flex; gap: .35rem; align-items: center; font-size: .75rem; color: var(--accent-color); white-space: nowrap; }
.attendance-sheet { background: var(--bg-card); border: 1px solid var(--card-border); border-radius: .5rem; overflow: hidden; }
.column-totals { display: flex; flex-wrap: wrap; gap: .5rem; padding: .6rem .75rem; border-bottom: 1px solid var(--card-border); }
.column-totals > div { display: flex; gap: .65rem; font-size: .75rem; align-items: center; padding: .5rem .75rem; background: var(--surface-muted); border-radius: .5rem; overflow-wrap: anywhere; }
.column-totals span { color: var(--text-muted); }
.person-column { min-width: 200px; }
.person-name { font-weight: 650; }
.rut-cell { white-space: nowrap; font-variant-numeric: tabular-nums; }
.column-heading { display: flex; align-items: center; justify-content: space-between; gap: .7rem; min-width: 155px; max-width: 290px; overflow-wrap: anywhere; }
.column-heading small { display: block; opacity: .75; font-size: .65rem; margin-top: .2rem; }
.dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .75rem; margin-top: .5rem; }
button:disabled { opacity: .5; cursor: not-allowed; }
@media (max-width: 1000px) { .event-header { flex-wrap: wrap; gap: .5rem .75rem; } .event-title { flex-basis: calc(100% - 3rem); } .attendance-count { border-left: 0; padding-left: 0; } .sync-status { margin-right: auto; } }
@media (max-width: 640px) { .attendance-page { padding: .75rem; } .page-heading, .section-bar { flex-direction: column; align-items: stretch; } .page-heading { gap: 1rem; } .arrival-panel { flex-wrap: wrap; padding: .75rem; gap: .6rem; } .person-search { flex-basis: 100%; min-width: 0; } .column-totals { padding-left: 1rem; padding-right: 1rem; } .person-column { position: static; min-width: 180px; } }
</style>
