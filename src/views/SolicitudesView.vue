<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { canChangeResponsible, resolveCurrentResponsible } from '../auth/currentResponsible';
import type { EntidadResumen, CatalogoItem, LineaEscaneada, SolicitudPayload } from '../types';
import { apiService } from '../api/apiService';
import EntidadSelector from '../components/EntidadSelector.vue';
import ModalRegistroCatalogo from '../components/ModalRegistroCatalogo.vue';
import { Plus, Trash2, Send, ScanBarcode } from 'lucide-vue-next';
import EscanerCodigos from '../components/EscanerCodigos.vue';
import SolicitudesLista from '../components/SolicitudesLista.vue';
import BotonImprimirTabla from '../components/BotonImprimirTabla.vue';

// Miembros piden (a su nombre) y ven lo suyo; administradores ven todo y entregan.
const esAdmin = canChangeResponsible;
const yo = ref<EntidadResumen | null>(null);
const resolviendoYo = ref(true);
const errorYo = ref<string | null>(null);

// "nueva": pedir; "registradas": entregar o cancelar lo pedido.
const vista = ref<'nueva' | 'registradas'>('registradas');
const route = useRoute();
const showEscaner = ref(false);

type DraftItem = {
    id: number;
    itemCatalogoId: number | null;
    nombre: string;
    descripcionManual: string | null;
    cantidadRequerida: number;
};

const today = new Date().toISOString().split('T')[0];

const solicitante = ref<EntidadResumen | null>(null);

const programa = ref('');
const fechaSolicitud = ref(today);
const horaSolicitud = ref('10:00');

const items = ref<DraftItem[]>([]);
const tablaItems = ref<HTMLTableElement | null>(null);

const catalogQuery = ref('');
const catalogResults = ref<CatalogoItem[]>([]);
const catalogLoading = ref(false);
const showCatalogDropdown = ref(false);
const selectedCatalogItem = ref<CatalogoItem | null>(null);
const cantidadCatalog = ref(1);

const manualDescripcion = ref('');
const cantidadManual = ref(1);

const message = ref<{ type: 'success' | 'error'; text: string } | null>(null);
const showCatalogoModal = ref(false);

const debounce = (fn: (...args: any[]) => void, delay = 300) => {
    let timer: ReturnType<typeof setTimeout>;
    return (...args: any[]) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
};

const showToast = (type: 'success' | 'error', text: string) => {
    message.value = { type, text };
    setTimeout(() => {
        if (message.value?.text === text) {
            message.value = null;
        }
    }, 4000);
};

const handleCatalogoCreado = () => {
    showCatalogoModal.value = false;
    if (catalogQuery.value.length >= 2) {
        searchCatalogo(catalogQuery.value);
    }
};

const searchCatalogo = debounce(async (query: string) => {
    if (!query || query.trim().length < 2) {
        catalogResults.value = [];
        return;
    }
    catalogLoading.value = true;
    try {
        catalogResults.value = await apiService.buscarCatalogo(query);
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo buscar en el catálogo.');
    } finally {
        catalogLoading.value = false;
    }
});

const addCatalogItem = () => {
    if (!selectedCatalogItem.value) {
        showToast('error', 'Selecciona un ítem del catálogo.');
        return;
    }
    items.value.push({
        id: Date.now(),
        itemCatalogoId: selectedCatalogItem.value.id,
        nombre: selectedCatalogItem.value.nombre,
        descripcionManual: null,
        cantidadRequerida: cantidadCatalog.value
    });
    selectedCatalogItem.value = null;
    catalogQuery.value = '';
    cantidadCatalog.value = 1;
};

const addManualItem = () => {
    if (!manualDescripcion.value.trim()) {
        showToast('error', 'Describe el ítem manual.');
        return;
    }
    items.value.push({
        id: Date.now(),
        itemCatalogoId: null,
        nombre: manualDescripcion.value.trim(),
        descripcionManual: manualDescripcion.value.trim(),
        cantidadRequerida: cantidadManual.value
    });
    manualDescripcion.value = '';
    cantidadManual.value = 1;
};

// Lectura del escáner: si el ítem ya está en la solicitud, suma la cantidad.
const agregarEscaneado = (linea: LineaEscaneada) => {
    if (!linea.itemCatalogoId) return;
    const existente = items.value.find(item => item.itemCatalogoId === linea.itemCatalogoId);
    if (existente) {
        existente.cantidadRequerida = Math.round((existente.cantidadRequerida + linea.cantidad) * 1000) / 1000;
        return;
    }
    items.value.push({
        id: Date.now() + Math.random(),
        itemCatalogoId: linea.itemCatalogoId,
        nombre: linea.nombre,
        descripcionManual: null,
        cantidadRequerida: linea.cantidad
    });
};

const removeItem = (id: number) => {
    items.value = items.value.filter(item => item.id !== id);
};

const selectCatalogResult = (item: CatalogoItem) => {
    selectedCatalogItem.value = item;
    catalogQuery.value = item.nombre;
    showCatalogDropdown.value = false;
};

const submitSolicitud = async () => {
    if (!solicitante.value) {
        showToast('error', 'Selecciona a la persona solicitante.');
        return;
    }
    if (!programa.value.trim()) {
        showToast('error', 'Indica el programa o proyecto.');
        return;
    }
    if (items.value.length === 0) {
        showToast('error', 'Agrega al menos un ítem solicitado.');
        return;
    }

    const payload: SolicitudPayload = {
        solicitud: {
            id: 0,
            solicitanteId: solicitante.value.id,
            programa: programa.value.trim(),
            fechaSolicitud: `${fechaSolicitud.value}T${horaSolicitud.value || '12:00'}:00`,
            estado: 'Pendiente',
            autorizadorId: null
        },
        items: items.value.map(item => ({
            id: 0,
            solicitudId: null,
            itemCatalogoId: item.itemCatalogoId,
            descripcionManual: item.descripcionManual,
            cantidadRequerida: item.cantidadRequerida,
            cantidadEntregada: null
        }))
    };

    try {
        const respuesta = await apiService.crearSolicitud(payload);
        showToast('success', `Solicitud #${respuesta.id} registrada. Queda pendiente de entrega.`);
        solicitante.value = yo.value;
        programa.value = '';
        items.value = [];
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo crear la solicitud.');
    }
};

onMounted(async () => {
    try {
        yo.value = await resolveCurrentResponsible();
        // Igual que el responsable interno en otros formularios: parte con quien inició sesión.
        solicitante.value ??= yo.value;
    } catch (e: any) {
        errorYo.value = e.message || 'No se pudo identificar tu persona en el sistema.';
    } finally {
        resolviendoYo.value = false;
    }
});
</script>

<template>
    <div class="form-page space-y-4">
        <div v-if="message" :class="['message-banner', message.type === 'success' ? 'message-success' : 'message-error']">
            {{ message.text }}
        </div>

        <div class="flex gap-1" role="tablist">
            <button
                type="button"
                role="tab"
                :aria-selected="vista === 'registradas'"
                class="rounded-full border px-4 py-1.5 text-sm"
                :class="vista === 'registradas' ? 'border-[var(--accent-color)] bg-[var(--accent-color)] text-[var(--on-accent)]' : 'border-[var(--card-border)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'"
                @click="vista = 'registradas'"
            >
                {{ esAdmin ? 'Solicitudes' : 'Mis solicitudes' }}
            </button>
            <button
                type="button"
                role="tab"
                :aria-selected="vista === 'nueva'"
                class="rounded-full border px-4 py-1.5 text-sm"
                :class="vista === 'nueva' ? 'border-[var(--accent-color)] bg-[var(--accent-color)] text-[var(--on-accent)]' : 'border-[var(--card-border)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'"
                @click="vista = 'nueva'"
            >
                <Plus class="inline h-4 w-4" /> Nueva solicitud
            </button>
        </div>

        <SolicitudesLista
            v-if="vista === 'registradas'"
            :puede-entregar="esAdmin"
            :solicitante-id="esAdmin ? null : (yo?.id ?? -1)"
            :registro-id="Number(route.query.registro) || undefined"
        />

        <div v-else class="form-shell">
            <div class="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                <EntidadSelector
                    v-model="solicitante"
                    label="Solicitante"
                    required
                    :locked="!esAdmin"
                    locked-hint="Tú"
                    crear-persona
                    @creada="showToast('success', 'Persona registrada y seleccionada.')"
                >
                    <template #locked-empty>
                        <span v-if="resolviendoYo">Identificando tu persona...</span>
                        <span v-else class="text-[var(--color-destructive)]">{{ errorYo || 'No se encontró tu persona en el sistema.' }} Pide a un administrador que revise tu ficha.</span>
                    </template>
                </EntidadSelector>

                <div>
                    <label for="solicitud-programa" class="block mb-1">Programa o actividad <span class="form-required">*</span></label>
                    <input
                        id="solicitud-programa"
                        v-model="programa"
                        type="text"
                        class="compact-control"
                        placeholder="Ej: Taller de Carpintería, Jornada de invierno..."
                    />
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 border-t border-[var(--card-border)] px-5 py-4 md:grid-cols-2">
                <div>
                    <label for="solicitud-fecha" class="block mb-1">Fecha</label>
                    <input
                        id="solicitud-fecha"
                        v-model="fechaSolicitud"
                        type="date"
                        class="compact-control"
                    />
                </div>
                <div>
                    <label for="solicitud-hora" class="block mb-1">Hora</label>
                    <input
                        id="solicitud-hora"
                        v-model="horaSolicitud"
                        type="time"
                        class="compact-control"
                    />
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 border-t border-[var(--card-border)] px-5 py-4 md:grid-cols-2">
                <div class="space-y-3">
                    <h4 class="form-section-title !mb-0">Desde catálogo</h4>
                    <div class="relative">
                        <div class="flex gap-2">
                            <input
                                v-model="catalogQuery"
                                type="text"
                                placeholder="Buscar ítem del catálogo..."
                                class="compact-control flex-1"
                                @input="searchCatalogo(catalogQuery)"
                                @focus="showCatalogDropdown = true"
                            />
                            <button type="button" class="btn-secondary h-10 shrink-0 px-3" @click="showCatalogDropdown = false; showEscaner = true">
                                <ScanBarcode class="h-4 w-4" /> Escanear
                            </button>
                        </div>
                        <div
                            v-if="showCatalogDropdown && catalogQuery.length >= 2"
                            class="dropdown-panel absolute z-10 mt-1 max-h-56 w-full overflow-y-auto"
                        >
                            <div v-if="catalogLoading" class="p-3 text-sm text-[var(--text-muted)]" role="status">Buscando...</div>
                            <template v-else>
                                <button
                                    v-for="item in catalogResults"
                                    :key="item.id"
                                    type="button"
                                    @click="selectCatalogResult(item)"
                                >
                                    <p class="font-medium text-[var(--text-primary)]">{{ item.nombre }}</p>
                                    <p class="text-xs text-[var(--text-muted)]">{{ item.categoria }} · Stock: {{ item.stockActual }}</p>
                                </button>
                                <div v-if="catalogResults.length === 0" class="p-3 text-center text-sm text-[var(--text-muted)] space-y-2" role="status">
                                    <p>Sin resultados para "{{ catalogQuery }}".</p>
                                    <p v-if="!esAdmin" class="text-xs">Si no está, agrégalo en “Manual”.</p>
                                    <button
                                        v-else
                                        type="button"
                                        class="btn btn-primary text-xs"
                                        @click="showCatalogoModal = true"
                                    >
                                        <Plus class="w-3.5 h-3.5" /> Crear ítem de catálogo
                                    </button>
                                </div>
                            </template>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label for="solicitud-cantidad-catalogo" class="block mb-1">Cantidad</label>
                            <input
                                id="solicitud-cantidad-catalogo"
                                v-model.number="cantidadCatalog"
                                type="number"
                                min="1"
                                class="compact-control"
                            />
                        </div>
                        <div class="flex items-end">
                            <button class="btn btn-primary w-full justify-center" type="button" @click="addCatalogItem">
                                <Plus class="w-4 h-4" /> Agregar
                            </button>
                        </div>
                    </div>
                </div>

                <div class="space-y-3 border-t border-[var(--card-border)] pt-4 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                    <h4 class="form-section-title !mb-0">Manual</h4>
                    <div>
                        <label for="solicitud-descripcion-manual" class="block mb-1">Descripción</label>
                        <input
                            id="solicitud-descripcion-manual"
                            v-model="manualDescripcion"
                            type="text"
                            class="compact-control"
                            placeholder="Ej: Tornillos 2'' (manual)"
                        />
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label for="solicitud-cantidad-manual" class="block mb-1">Cantidad</label>
                            <input
                                id="solicitud-cantidad-manual"
                                v-model.number="cantidadManual"
                                type="number"
                                min="1"
                                class="compact-control"
                            />
                        </div>
                        <div class="flex items-end">
                            <button class="btn btn-outline w-full justify-center" type="button" @click="addManualItem">
                                <Plus class="w-4 h-4" /> Agregar
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="space-y-3 border-t border-[var(--card-border)] px-5 py-4">
                <div class="flex items-center justify-between gap-2">
                    <h4 class="form-section-title !mb-0">Resumen</h4>
                    <BotonImprimirTabla v-if="items.length" :tabla="tablaItems" titulo="Ítems solicitados" :detalle="`${items.length} ${items.length === 1 ? 'ítem' : 'ítems'}`" />
                </div>
                <div v-if="items.length" class="flat-table list-scroll" tabindex="0" role="region" aria-label="Ítems solicitados">
                    <table ref="tablaItems" class="list-table list-pin-first">
                        <thead>
                            <tr>
                                <th scope="col">Ítem</th>
                                <th scope="col">Tipo</th>
                                <th scope="col" class="num">Cantidad</th>
                                <th scope="col" class="no-print"><span class="sr-only">Acciones</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="item in items" :key="item.id">
                                <td class="text-sm text-[var(--text-primary)]">{{ item.nombre }}</td>
                                <td class="text-sm text-[var(--text-muted)]">
                                    {{ item.itemCatalogoId ? 'Catálogo' : 'Manual' }}
                                </td>
                                <td class="num text-sm font-semibold text-[var(--text-primary)]">{{ item.cantidadRequerida }}</td>
                                <td class="no-print text-right">
                                    <button type="button" class="btn btn-ghost btn-sm !text-[var(--color-destructive)]" @click="removeItem(item.id)">
                                        <Trash2 class="w-4 h-4" aria-hidden="true" /> Eliminar
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p v-else class="text-sm text-[var(--text-muted)]">Todavía no agregas ítems a la solicitud.</p>
            </div>

            <div class="form-actions flex justify-end border-t px-5 py-4">
                <button class="btn-primary h-10 px-6" @click="submitSolicitud">
                    <Send class="w-4 h-4" /> Registrar solicitud
                </button>
            </div>
        </div>
    </div>

    <ModalRegistroCatalogo
        v-if="showCatalogoModal"
        @close="showCatalogoModal = false"
        @created="handleCatalogoCreado"
    />
    <EscanerCodigos
        v-if="showEscaner"
        solo-catalogo
        :con-precio="false"
        titulo="Escanear lo que se pide"
        @agregar="agregarEscaneado"
        @close="showEscaner = false"
    />
</template>
