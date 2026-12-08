<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Ban, PackageCheck, RefreshCw } from 'lucide-vue-next';
import type { CatalogoItem, EntidadResumen, SolicitudItemPayload, SolicitudRegistrada } from '../types';
import { apiService } from '../api/apiService';
import ModalEntregaSolicitud from './ModalEntregaSolicitud.vue';
import TablaHerramientas from './TablaHerramientas.vue';
import { matchesSearch } from '../utils/search';

type Filtro = 'Pendiente' | 'Entregada' | 'Cancelada' | 'todas';

// Administradores ven todas y entregan; un miembro ve solo las suyas (solicitanteId) y puede cancelarlas.
const props = withDefaults(defineProps<{ puedeEntregar?: boolean; solicitanteId?: number | null; registroId?: number }>(), {
    puedeEntregar: false,
    solicitanteId: null
});

const solicitudes = ref<SolicitudRegistrada[]>([]);
const catalogo = ref(new Map<number, CatalogoItem>());
const entidades = ref(new Map<number, EntidadResumen>());
const cargando = ref(false);
const error = ref<string | null>(null);
const aviso = ref<string | null>(null);
const filtro = ref<Filtro>(props.registroId ? 'todas' : 'Pendiente');
const entregando = ref<SolicitudRegistrada | null>(null);
const cancelandoId = ref<number | null>(null);

const filtros: { valor: Filtro; texto: string }[] = [
    { valor: 'Pendiente', texto: 'Pendientes' },
    { valor: 'Entregada', texto: 'Entregadas' },
    { valor: 'Cancelada', texto: 'Canceladas' },
    { valor: 'todas', texto: 'Todas' }
];

const cargar = async () => {
    cargando.value = true;
    error.value = null;
    try {
        const [lista, items, personas] = await Promise.all([
            apiService.getSolicitudes(),
            apiService.getCatalogoItems(),
            apiService.getEntidades().catch(() => [] as EntidadResumen[])
        ]);
        solicitudes.value = lista.filter(s => (props.solicitanteId == null || s.solicitanteId === props.solicitanteId)
            && (!props.registroId || s.id === props.registroId));
        catalogo.value = new Map(items.map(item => [item.id, item]));
        entidades.value = new Map(personas.map(entidad => [entidad.id, entidad]));
    } catch (e: any) {
        error.value = e.message || 'No se pudieron cargar las solicitudes.';
    } finally {
        cargando.value = false;
    }
};

const busqueda = ref('');
const tabla = ref<HTMLTableElement | null>(null);
const visibles = computed(() => solicitudes.value.filter(s =>
    (filtro.value === 'todas' || (s.estado || 'Pendiente') === filtro.value)
    && matchesSearch(busqueda.value, `#${s.id}`, s.programa, nombreSolicitante(s), ...s.items.map(nombreItem))
));
const detalleImpresion = computed(() => [
    `${visibles.value.length} de ${solicitudes.value.length} solicitudes`,
    filtro.value !== 'todas' && `Estado: ${filtros.find(f => f.valor === filtro.value)?.texto.toLowerCase()}`
].filter(Boolean).join(' · '));
const conteo = (valor: Filtro) =>
    valor === 'todas' ? solicitudes.value.length : solicitudes.value.filter(s => (s.estado || 'Pendiente') === valor).length;

const nombreSolicitante = (s: SolicitudRegistrada) =>
    (s.solicitanteId && entidades.value.get(s.solicitanteId)?.nombreCompleto) || (s.solicitanteId ? `Entidad #${s.solicitanteId}` : 'Sin solicitante');

const nombreItem = (item: SolicitudItemPayload) =>
    item.itemCatalogoId ? catalogo.value.get(item.itemCatalogoId)?.nombre || `Ítem #${item.itemCatalogoId}` : item.descripcionManual || 'Ítem';

const unidadItem = (item: SolicitudItemPayload) =>
    item.itemCatalogoId ? catalogo.value.get(item.itemCatalogoId)?.unidadMedidaEstandar || '' : '';

const formatoFecha = (valor: string | null) => {
    if (!valor) return '';
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? valor : fecha.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
};

const estadoClase = (estado: string | null) => {
    if (estado === 'Entregada') return 'bg-[color-mix(in_srgb,var(--color-success)_14%,var(--bg-card))] text-[color-mix(in_srgb,var(--color-success)_80%,var(--text-primary))]';
    if (estado === 'Cancelada') return 'bg-[var(--surface-muted)] text-[var(--text-muted)]';
    return 'bg-[color-mix(in_srgb,var(--color-warning)_14%,var(--bg-card))] text-[color-mix(in_srgb,var(--color-warning)_80%,var(--text-primary))]';
};

const cancelar = async (s: SolicitudRegistrada) => {
    if (!window.confirm(`¿Cancelar la solicitud #${s.id}? No se va a entregar.`)) return;
    cancelandoId.value = s.id;
    try {
        await apiService.cancelarSolicitud(s.id);
        aviso.value = `Solicitud #${s.id} cancelada.`;
        await cargar();
    } catch (e: any) {
        error.value = e.message || 'No se pudo cancelar la solicitud.';
    } finally {
        cancelandoId.value = null;
    }
};

const alEntregar = async (egresoId: number) => {
    const id = entregando.value?.id;
    entregando.value = null;
    aviso.value = `Solicitud #${id} entregada: consumo interno #${egresoId}.`;
    await cargar();
};

defineExpose({ cargar });
watch(() => props.registroId, id => { filtro.value = id ? 'todas' : 'Pendiente'; });
watch(() => [props.solicitanteId, props.registroId], cargar, { immediate: true });
</script>

<template>
    <div class="space-y-3">
        <div v-if="aviso" class="message-banner message-success" role="status">{{ aviso }}</div>
        <div v-if="error" class="message-banner message-error" role="alert">{{ error }}</div>

        <section class="grid-shell">
        <TablaHerramientas
            v-model:busqueda="busqueda"
            :tabla="tabla"
            titulo="Solicitudes"
            :detalle="detalleImpresion"
            :filtros-activos="filtro === 'todas' ? 0 : 1"
            placeholder="Buscar programa, persona o ítem…"
            @limpiar="filtro = 'todas'"
        >
            <template #filtros>
                <div class="filter-fields">
                    <label>Estado
                        <select v-model="filtro">
                            <option v-for="opcion in filtros" :key="opcion.valor" :value="opcion.valor">{{ opcion.texto }} ({{ conteo(opcion.valor) }})</option>
                        </select>
                    </label>
                </div>
            </template>
            <button type="button" class="tool" :disabled="cargando" aria-label="Actualizar solicitudes" title="Actualizar" @click="cargar"><RefreshCw :size="14" :class="{ 'animate-spin': cargando }" /></button>
        </TablaHerramientas>

        <p v-if="cargando && visibles.length === 0" class="state-loading" role="status">Cargando solicitudes…</p>
        <p v-if="!cargando && visibles.length === 0" class="state-empty" role="status">
            No hay solicitudes {{ filtro === 'todas' ? '' : filtros.find(f => f.valor === filtro)?.texto.toLowerCase() }}{{ busqueda.trim() ? ' que coincidan con la búsqueda' : '' }}.
        </p>

        <div v-if="visibles.length" class="list-scroll" tabindex="0" role="region" aria-label="Listado de solicitudes">
            <table ref="tabla" class="list-table list-pin-first">
                <thead><tr><th scope="col">Solicitud</th><th scope="col">Estado</th><th scope="col">Ítems</th><th scope="col" class="text-right no-print">Acciones</th></tr></thead>
                <tbody>
                <tr v-for="s in visibles" :key="s.id">
                <td class="min-w-40 align-top">
                    <p class="text-xs text-[var(--text-muted)]">#{{ s.id }} · {{ formatoFecha(s.fechaSolicitud) }}</p>
                    <h4 class="font-semibold text-[var(--text-primary)]">{{ s.programa || 'Sin programa' }}</h4>
                    <p class="text-sm text-[var(--text-muted)]">Pide {{ nombreSolicitante(s) }}</p>
                </td>
                <td class="align-top"><span class="inline-block rounded-full px-2.5 py-1 text-xs font-semibold" :class="estadoClase(s.estado)">{{ s.estado || 'Pendiente' }}</span></td>

            <td class="min-w-44 align-top"><ul class="space-y-1">
                <li v-for="item in s.items" :key="item.id" class="flex justify-between gap-3">
                    <span class="text-[var(--text-primary)]">
                        {{ nombreItem(item) }}
                        <span v-if="!item.itemCatalogoId" class="text-xs text-[var(--color-warning)]">(fuera del catálogo)</span>
                    </span>
                    <span class="shrink-0 text-[var(--text-muted)]">
                        <template v-if="s.estado === 'Entregada'">{{ item.cantidadEntregada ?? 0 }} de </template>{{ item.cantidadRequerida }} {{ unidadItem(item) }}
                    </span>
                </li>
            </ul>

            <p v-if="s.egresoIds.length" class="mt-2 text-xs text-[var(--text-muted)]">
                Entregada como consumo interno {{ s.egresoIds.map(id => `#${id}`).join(', ') }} (ver en Logs).
            </p>
            </td>

            <td class="align-top"><div v-if="(s.estado || 'Pendiente') === 'Pendiente'" class="flex flex-wrap justify-end gap-2">
                <button type="button" class="btn-secondary h-9 px-3 text-sm" :disabled="cancelandoId === s.id" @click="cancelar(s)">
                    <Ban class="h-4 w-4" aria-hidden="true" /> Cancelar
                </button>
                <button v-if="puedeEntregar" type="button" class="btn-primary h-9 px-4 text-sm" @click="entregando = s">
                    <PackageCheck class="h-4 w-4" aria-hidden="true" /> Entregar
                </button>
            </div></td>
                </tr>
                </tbody>
            </table>
        </div>
        <footer class="grid-footer">{{ visibles.length }} de {{ solicitudes.length }} solicitudes</footer>
        </section>

        <ModalEntregaSolicitud
            v-if="entregando"
            :solicitud="entregando"
            :catalogo="catalogo"
            :solicitante-nombre="nombreSolicitante(entregando)"
            @close="entregando = null"
            @entregada="alEntregar"
        />
    </div>
</template>
