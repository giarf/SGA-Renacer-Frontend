<script setup lang="ts">
import { normalizeWhatsappNumber } from '../utils/whatsapp';
import { matchesSearch } from '../utils/search';
import { ref, computed, onMounted, nextTick, reactive, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import type { EntidadResumen, ActualizarEntidadPayload, ActualizarPersonaPayload, ActualizarInstitucionPayload, Etiqueta, PersonaIdentificada } from '../types';
import { apiService } from '../api/apiService';
import ModalCrearPersona from '../components/ModalCrearPersona.vue';
import InstitucionForm from '../components/InstitucionForm.vue';
import ModalEditar from '../components/ModalEditar.vue';
import ModalConfirmacionEliminar from '../components/ModalConfirmacionEliminar.vue';
import LeerHuellaButton from '../components/LeerHuellaButton.vue';
import CompartirAcceso from '../components/CompartirAcceso.vue';
import TablaHerramientas from '../components/TablaHerramientas.vue';
import { formatRutForDisplay } from '../utils/rutFormatter';
import { vDialogFocus } from '../utils/dialogFocus';
import { Trash2, Plus, Pencil, Users, Building2, Tags, X, MessageCircle, ArrowUp, ArrowDown } from 'lucide-vue-next';

type WhatsappRecipient = {
    persona: EntidadResumen;
    numero: string;
};

const personas = ref<EntidadResumen[]>([]);
const instituciones = ref<EntidadResumen[]>([]);
const loading = ref(true);
const personaSearch = ref('');
const institucionSearch = ref('');
const activeSection = ref<'personas' | 'instituciones'>('personas');
const createMode = ref<'persona' | 'institucion' | null>(null);
const isEditModalOpen = ref(false);
const selectedEntidad = ref<EntidadResumen | null>(null);
const message = ref<{ type: 'success' | 'error'; text: string } | null>(null);
const isDeleteModalOpen = ref(false);
const isDeleting = ref(false);
const deleteTarget = ref<{ id: number; tipo: 'PersonaNatural' | 'Institucion'; nombre: string } | null>(null);
const highlightedPersonaId = ref<number | null>(null);
const fotoAmpliadaId = ref<number | null>(null);
const toggleFotoAmpliada = (id: number) => {
    fotoAmpliadaId.value = fotoAmpliadaId.value === id ? null : id;
};
const gestorFallback = reactive<Record<number, EntidadResumen>>({});
const etiquetas = ref<Etiqueta[]>([]);
const selectedPersonaIds = ref<Set<number>>(new Set());
const selectedEtiquetaId = ref<number | ''>('');
const selectedEtiquetaFilter = ref<number | ''>('');
const nuevaEtiquetaNombre = ref('');
const bulkApplying = ref(false);
const isWhatsappModalOpen = ref(false);
const whatsappMessage = ref('Hola {nombre}, te escribimos desde Fundación Familia Renacer.');
const currentWhatsappIndex = ref(0);
const openedWhatsappIds = ref<Set<number>>(new Set());
let highlightTimeout: ReturnType<typeof setTimeout> | null = null;

const personaDictionary = computed(() => {
    const dict: Record<number, EntidadResumen> = {};
    personas.value.forEach(persona => {
        dict[persona.id] = persona;
    });
    return dict;
});

const personasCount = computed(() => personas.value.length);
const institucionesCount = computed(() => instituciones.value.length);
const tablaPersonas = ref<HTMLTableElement | null>(null);
const tablaInstituciones = ref<HTMLTableElement | null>(null);
const detallePersonas = computed(() => {
    const etiqueta = etiquetas.value.find(e => e.id === selectedEtiquetaFilter.value)?.nombre;
    return [`${sortedFilteredPersonas.value.length} de ${personasCount.value} personas`, etiqueta && `Etiqueta: ${etiqueta}`].filter(Boolean).join(' · ');
});
const selectedPersonasCount = computed(() => selectedPersonaIds.value.size);
const allVisiblePersonasSelected = computed(() => filteredPersonas.value.length > 0 && filteredPersonas.value.every(persona => selectedPersonaIds.value.has(persona.id)));

// El ID sirve como código para identificar a una persona sin compartir sus datos; acepta «231» o «#231».
const coincideId = (q: string, id: number) => /^#?\s*\d+$/.test(q.trim()) && Number(q.trim().replace(/^#\s*/, '')) === id;

const filteredPersonas = computed(() => {
    const q = personaSearch.value;
    const etiquetaId = selectedEtiquetaFilter.value;
    return personas.value.filter(persona => {
        const matchesText = coincideId(q, persona.id) || matchesSearch(q, persona.nombreCompleto, persona.identificador, persona.comuna);
        const matchesEtiqueta = !etiquetaId || persona.etiquetas?.some(etiqueta => etiqueta.id === Number(etiquetaId));
        return matchesText && matchesEtiqueta;
    });
});

const filteredInstituciones = computed(() => {
    const q = institucionSearch.value;
    if (!q) return instituciones.value;
    return instituciones.value.filter(inst => {
        return coincideId(q, inst.id) || matchesSearch(q, inst.nombreCompleto, inst.identificador, inst.comuna);
    });
});
const sortKey = ref<string | null>(null);
const sortAsc = ref(true);

const toggleSort = (key: string) => {
    if (sortKey.value === key) {
        if (sortAsc.value) {
            sortAsc.value = false;
        } else {
            sortKey.value = null;
            sortAsc.value = true;
        }
    } else {
        sortKey.value = key;
        sortAsc.value = true;
    }
};

const sortedFilteredPersonas = computed(() => {
    const arr = [...filteredPersonas.value];
    if (!sortKey.value) return arr;
    arr.sort((a, b) => {
        let valA: string | number = '';
        let valB: string | number = '';
        switch (sortKey.value) {
            case 'id':
                valA = a.id;
                valB = b.id;
                break;
            case 'nombre':
                valA = a.nombreCompleto?.toLowerCase() || '';
                valB = b.nombreCompleto?.toLowerCase() || '';
                break;
            case 'contacto':
                valA = (a.telefono || a.correo || '').toLowerCase();
                valB = (b.telefono || b.correo || '').toLowerCase();
                break;
            case 'ubicacion':
                valA = (a.comuna || a.direccion || '').toLowerCase();
                valB = (b.comuna || b.direccion || '').toLowerCase();
                break;
            case 'gestor':
                valA = getGestorLabel(a).toLowerCase();
                valB = getGestorLabel(b).toLowerCase();
                break;
        }
        if (valA < valB) return sortAsc.value ? -1 : 1;
        if (valA > valB) return sortAsc.value ? 1 : -1;
        return 0;
    });
    return arr;
});

const instSortKey = ref<string | null>(null);
const instSortAsc = ref(true);

const toggleInstSort = (key: string) => {
    if (instSortKey.value === key) {
        if (instSortAsc.value) {
            instSortAsc.value = false;
        } else {
            instSortKey.value = null;
            instSortAsc.value = true;
        }
    } else {
        instSortKey.value = key;
        instSortAsc.value = true;
    }
};

const sortedFilteredInstituciones = computed(() => {
    const arr = [...filteredInstituciones.value];
    if (!instSortKey.value) return arr;
    arr.sort((a, b) => {
        let valA: string | number = '';
        let valB: string | number = '';
        switch (instSortKey.value) {
            case 'id':
                valA = a.id;
                valB = b.id;
                break;
            case 'nombre':
                valA = a.nombreCompleto?.toLowerCase() || '';
                valB = b.nombreCompleto?.toLowerCase() || '';
                break;
            case 'contacto':
                valA = (a.telefono || a.correo || '').toLowerCase();
                valB = (b.telefono || b.correo || '').toLowerCase();
                break;
            case 'ubicacion':
                valA = (a.comuna || a.direccion || '').toLowerCase();
                valB = (b.comuna || b.direccion || '').toLowerCase();
                break;
        }
        if (valA < valB) return instSortAsc.value ? -1 : 1;
        if (valA > valB) return instSortAsc.value ? 1 : -1;
        return 0;
    });
    return arr;
});

const whatsappRecipients = computed<WhatsappRecipient[]>(() =>
    sortedFilteredPersonas.value
        .filter(persona => selectedPersonaIds.value.has(persona.id))
        .map(persona => ({ persona, numero: normalizeWhatsappNumber(persona.telefono) }))
        .filter((recipient): recipient is WhatsappRecipient => Boolean(recipient.numero))
);

const selectedVisiblePersonasCount = computed(() => sortedFilteredPersonas.value.filter(persona => selectedPersonaIds.value.has(persona.id)).length);

const whatsappInvalidCount = computed(() => selectedVisiblePersonasCount.value - whatsappRecipients.value.length);

const currentWhatsappRecipient = computed(() => whatsappRecipients.value[currentWhatsappIndex.value] ?? null);

const loadData = async () => {
    loading.value = true;
    try {
        const [personasData, institucionesData] = await Promise.all([
            apiService.getPersonas(),
            apiService.getInstituciones()
        ]);
        personas.value = personasData;
        instituciones.value = institucionesData;
    } catch (e: any) {
        message.value = { type: 'error', text: e.message || 'No se pudieron cargar las entidades.' };
    } finally {
        loading.value = false;
    }
};

const loadEtiquetas = async () => {
    try {
        etiquetas.value = await apiService.getEtiquetas();
    } catch (e: any) {
        showToast('error', e.message || 'No se pudieron cargar las etiquetas.');
    }
};

const showToast = (type: 'success' | 'error', text: string) => {
    message.value = { type, text };
    setTimeout(() => {
        if (message.value?.text === text) {
            message.value = null;
        }
    }, 3500);
};

const whatsappUrl = (telefono?: string) => {
    const normalized = normalizeWhatsappNumber(telefono);
    return normalized ? `https://wa.me/${normalized}` : '';
};

const renderWhatsappMessage = (persona: EntidadResumen) =>
    whatsappMessage.value
        .replace(/\{nombreCompleto\}/g, persona.nombreCompleto || '')
        .replace(/\{nombre\}/g, (persona.nombres || persona.nombreCompleto || '').trim().split(/\s+/)[0] || '')
        .replace(/\{rut\}/g, formatRutForDisplay(persona.identificador || ''))
        .replace(/\{comuna\}/g, persona.comuna || '');

const currentWhatsappMessage = computed(() =>
    currentWhatsappRecipient.value ? renderWhatsappMessage(currentWhatsappRecipient.value.persona) : ''
);

const whatsappInitial = (persona: EntidadResumen) =>
    (persona.nombres || persona.nombreCompleto || '?').charAt(0).toUpperCase();

const currentWhatsappUrl = computed(() => {
    if (!currentWhatsappRecipient.value) return '';
    return `https://wa.me/${currentWhatsappRecipient.value.numero}?text=${encodeURIComponent(currentWhatsappMessage.value)}`;
});

const openWhatsappModal = () => {
    if (whatsappRecipients.value.length === 0) {
        showToast('error', 'Selecciona al menos una persona visible con teléfono válido.');
        return;
    }
    currentWhatsappIndex.value = 0;
    openedWhatsappIds.value = new Set();
    isWhatsappModalOpen.value = true;
};

const closeWhatsappModal = () => {
    isWhatsappModalOpen.value = false;
};

const goToNextWhatsappRecipient = () => {
    if (currentWhatsappIndex.value < whatsappRecipients.value.length - 1) {
        currentWhatsappIndex.value += 1;
    }
};

const goToPreviousWhatsappRecipient = () => {
    if (currentWhatsappIndex.value > 0) {
        currentWhatsappIndex.value -= 1;
    }
};

const openCurrentWhatsapp = () => {
    if (!currentWhatsappRecipient.value || !currentWhatsappUrl.value) return;
    window.open(currentWhatsappUrl.value, '_blank', 'noopener,noreferrer');
    const next = new Set(openedWhatsappIds.value);
    next.add(currentWhatsappRecipient.value.persona.id);
    openedWhatsappIds.value = next;
};

const openCreatePanel = (mode: 'persona' | 'institucion') => {
    cancelarApertura();
    createMode.value = mode;
    activeSection.value = mode === 'persona' ? 'personas' : 'instituciones';
};

const closeCreatePanel = () => {
    createMode.value = null;
};

const huellaIdentificada = (persona: PersonaIdentificada) => {
    const encontrada = personas.value.find(p => p.id === persona.id);
    personaSearch.value = encontrada?.identificador || persona.rut || persona.nombreCompleto;
    showToast('success', `Huella reconocida: ${persona.nombreCompleto}.`);
};

const abriendoId = ref<number | null>(null);
let edicion = 0;
// Guardar reemplaza la ficha completa y el listado de personas puede venir reducido: se edita sobre la ficha pedida a la API.
const startEdit = async (entidad: EntidadResumen) => {
    const actual = ++edicion;
    let ficha = entidad;
    if (entidad.tipoEntidad === 'PersonaNatural') {
        abriendoId.value = entidad.id;
        try {
            ficha = await apiService.getPersona(entidad.id);
        } catch (e: any) {
            if (actual === edicion) showToast('error', `No se pudo abrir la ficha: ${e.message || 'inténtalo de nuevo.'}`);
            return;
        } finally {
            if (actual === edicion) abriendoId.value = null;
        }
        if (actual !== edicion) return;
    }
    abriendoId.value = null;
    selectedEntidad.value = ficha;
    isEditModalOpen.value = true;
};
/** Descarta una ficha que todavía se está pidiendo. */
const cancelarApertura = () => { edicion++; abriendoId.value = null; };

const syncPersonaEtiquetas = async (personaId: number, etiquetaIds: number[]) => {
    const currentIds = selectedEntidad.value?.id === personaId
        ? selectedEntidad.value.etiquetas?.map(etiqueta => etiqueta.id) ?? []
        : [];
    const current = new Set(currentIds);
    const next = new Set(etiquetaIds);
    const toAdd = etiquetaIds.filter(id => !current.has(id));
    const toRemove = currentIds.filter(id => !next.has(id));

    await Promise.all([
        ...toAdd.map(id => apiService.asignarEtiquetaEntidad(personaId, id)),
        ...toRemove.map(id => apiService.quitarEtiquetaEntidad(personaId, id))
    ]);
};

const handleSaveEdit = async (payload: ActualizarEntidadPayload, foto?: File, etiquetaIds?: number[], quitarFoto?: boolean) => {
    try {
        await apiService.actualizarEntidad(payload.id, payload);
        if (payload.tipoEntidad === 'PersonaNatural' && foto) {
            await apiService.actualizarFotoPersona(payload.id, foto);
        } else if (payload.tipoEntidad === 'PersonaNatural' && quitarFoto) {
            await apiService.eliminarFotoPersona(payload.id);
        }
        if (payload.tipoEntidad === 'PersonaNatural' && etiquetaIds) {
            await syncPersonaEtiquetas(payload.id, etiquetaIds);
        }
        await loadData();
        if (selectedEntidad.value && selectedEntidad.value.id === payload.id) {
            const base: EntidadResumen = {
                ...selectedEntidad.value,
                ...payload,
                tipoEntidad: payload.tipoEntidad
            };
            if (payload.tipoEntidad === 'PersonaNatural') {
                const personaPayload = payload as ActualizarPersonaPayload;
                base.nombres = personaPayload.nombres ?? base.nombres;
                base.apellidos = personaPayload.apellidos ?? base.apellidos;
                base.nombreCompleto =
                    `${personaPayload.nombres ?? base.nombres ?? ''} ${personaPayload.apellidos ?? base.apellidos ?? ''}`.trim() ||
                    base.nombreCompleto;
                base.correo = personaPayload.correo ?? base.correo;
                base.telefono = personaPayload.telefono ?? base.telefono;
                base.direccion = personaPayload.direccion ?? base.direccion;
                base.comuna = personaPayload.comuna ?? base.comuna;
                base.genero = personaPayload.genero ?? base.genero;
                base.ocupacion = personaPayload.ocupacion ?? base.ocupacion;
                base.redSocial = personaPayload.redSocial ?? base.redSocial;
                base.gestorId = personaPayload.gestorId ?? base.gestorId;
                base.anotaciones = personaPayload.anotaciones ?? base.anotaciones;
                base.sector = personaPayload.sector ?? base.sector;
                if (quitarFoto && !foto) base.fotoUrl = undefined;
            } else {
                const institucionPayload = payload as ActualizarInstitucionPayload;
                base.nombreCompleto =
                    institucionPayload.nombre ??
                    institucionPayload.nombreFantasia ??
                    institucionPayload.razonSocial ??
                    base.nombreCompleto;
                base.razonSocial = institucionPayload.razonSocial ?? base.razonSocial;
                base.nombreFantasia = institucionPayload.nombreFantasia ?? base.nombreFantasia;
                base.subtipoInstitucion = institucionPayload.subtipoInstitucion ?? base.subtipoInstitucion;
                base.rubro = institucionPayload.rubro ?? base.rubro;
                base.redSocial = institucionPayload.redSocial ?? base.redSocial;
                base.gestorId = institucionPayload.gestorId ?? base.gestorId;
                base.anotaciones = institucionPayload.anotaciones ?? base.anotaciones;
                base.sector = institucionPayload.sector ?? base.sector;
                base.correo = institucionPayload.correo ?? base.correo;
                base.telefono = institucionPayload.telefono ?? base.telefono;
                base.direccion = institucionPayload.direccion ?? base.direccion;
                base.comuna = institucionPayload.comuna ?? base.comuna;
            }
            selectedEntidad.value = base;
        }
        isEditModalOpen.value = false;
        showToast('success', 'Entidad actualizada exitosamente.');
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo actualizar la entidad.');
    }
};

const confirmDelete = (entidad: EntidadResumen) => {
    cancelarApertura();
    deleteTarget.value = {
        id: entidad.id,
        tipo: entidad.tipoEntidad,
        nombre: entidad.nombreCompleto || formatRutForDisplay(entidad.identificador || '')
    };
    isDeleteModalOpen.value = true;
};

const closeDeleteModal = () => {
    isDeleteModalOpen.value = false;
    deleteTarget.value = null;
};

const handleDelete = async () => {
    if (!deleteTarget.value) return;
    const target = { ...deleteTarget.value };
    isDeleting.value = true;
    try {
        if (target.tipo === 'PersonaNatural') {
            await apiService.eliminarPersona(target.id);
        } else {
            await apiService.eliminarInstitucion(target.id);
        }
        await loadData();
        showToast('success', target.tipo === 'PersonaNatural' ? 'Persona eliminada exitosamente.' : 'Institución eliminada exitosamente.');
        closeDeleteModal();
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo eliminar la entidad.');
    } finally {
        isDeleting.value = false;
    }
};

const handlePersonaCreada = async () => {
    createMode.value = null;
    await loadData();
    showToast('success', 'Persona creada correctamente.');
};

const handleInstitucionCreada = async () => {
    createMode.value = null;
    await loadData();
    showToast('success', 'Institución creada correctamente.');
};

const getGestorLabel = (persona: EntidadResumen) => {
    if (!persona.gestorId) return 'Sin asignar';
    const gestor = personaDictionary.value[persona.gestorId] || gestorFallback[persona.gestorId];
    if (gestor) {
        return gestor.nombreCompleto || formatRutForDisplay(gestor.identificador);
    }
    if (persona.gestorNombre) return persona.gestorNombre;
    if (persona.gestorRut) return formatRutForDisplay(persona.gestorRut);
    return `ID ${persona.gestorId}`;
};

const ensureGestorLoaded = async (gestorId: number) => {
    if (personaDictionary.value[gestorId]) {
        return personaDictionary.value[gestorId];
    }
    if (gestorFallback[gestorId]) {
        return gestorFallback[gestorId];
    }
    try {
        const gestor = await apiService.getPersona(gestorId);
        gestorFallback[gestorId] = gestor;
        return gestor;
    } catch (e) {
        console.error('No se pudo cargar el gestor', e);
        return null;
    }
};

const focusPersona = async (gestorId: number) => {
    if (!gestorId) return;
    await ensureGestorLoaded(gestorId);
    highlightedPersonaId.value = gestorId;
    await nextTick();
    const row = document.getElementById(`persona-row-${gestorId}`);
    if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (highlightTimeout) clearTimeout(highlightTimeout);
    highlightTimeout = window.setTimeout(() => {
        highlightedPersonaId.value = null;
    }, 4000);
};

const isPersonaSelected = (id: number) => selectedPersonaIds.value.has(id);

const setPersonaSelected = (id: number, checked: boolean) => {
    const next = new Set(selectedPersonaIds.value);
    if (checked) next.add(id);
    else next.delete(id);
    selectedPersonaIds.value = next;
};

const toggleAllVisiblePersonas = (checked: boolean) => {
    const next = new Set(selectedPersonaIds.value);
    sortedFilteredPersonas.value.forEach(persona => {
        if (checked) next.add(persona.id);
        else next.delete(persona.id);
    });
    selectedPersonaIds.value = next;
};

const clearPersonaSelection = () => {
    selectedPersonaIds.value = new Set();
};

const crearEtiquetaRapida = async () => {
    const nombre = nuevaEtiquetaNombre.value.trim();
    if (!nombre) return showToast('error', 'Escribe el nombre de la etiqueta.');
    try {
        const created = await apiService.crearEtiqueta({ nombre });
        nuevaEtiquetaNombre.value = '';
        await loadEtiquetas();
        selectedEtiquetaId.value = created.id;
        showToast('success', 'Etiqueta creada.');
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo crear la etiqueta.');
    }
};

const asignarEtiquetaSeleccionadas = async () => {
    if (!selectedEtiquetaId.value) return showToast('error', 'Selecciona una etiqueta.');
    const ids = Array.from(selectedPersonaIds.value);
    if (!ids.length) return showToast('error', 'Selecciona al menos una persona.');
    bulkApplying.value = true;
    try {
        const result = await apiService.asignarEtiquetaMasiva(Number(selectedEtiquetaId.value), ids);
        await loadData();
        clearPersonaSelection();
        const asignadas = result.asignadas ?? ids.length;
        showToast('success', asignadas > 0 ? `Etiqueta asignada a ${asignadas} persona(s).` : 'La etiqueta ya estaba asignada a las personas seleccionadas.');
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo asignar la etiqueta.');
    } finally {
        bulkApplying.value = false;
    }
};

const isGestionarEtiquetasModalOpen = ref(false);

const openGestionarEtiquetasModal = () => {
    isGestionarEtiquetasModalOpen.value = true;
};

const closeGestionarEtiquetasModal = () => {
    isGestionarEtiquetasModalOpen.value = false;
    nuevaEtiquetaNombre.value = '';
};

const eliminarEtiqueta = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar esta etiqueta? Se quitará de todas las entidades.')) return;
    try {
        await apiService.eliminarEtiqueta(id);
        await loadEtiquetas();
        if (selectedEtiquetaId.value === id) selectedEtiquetaId.value = '';
        if (selectedEtiquetaFilter.value === id) selectedEtiquetaFilter.value = '';
        await loadData();
        showToast('success', 'Etiqueta eliminada.');
    } catch(e: any) {
        showToast('error', e.message || 'Error al eliminar etiqueta.');
    }
};

watch(activeSection, section => {
    if (createMode.value === 'persona' && section !== 'personas') {
        createMode.value = null;
    }
    if (createMode.value === 'institucion' && section !== 'instituciones') {
        createMode.value = null;
    }
});

const route = useRoute();
function abrirEntidadVinculada() {
    const { persona, institucion } = route.query;
    if (!persona && !institucion) return;
    const entidad = (persona ? personas : instituciones).value.find(e => e.id === Number(persona ?? institucion));
    if (entidad) {
        activeSection.value = persona ? 'personas' : 'instituciones';
        startEdit(entidad);
    }
}
watch(() => [route.query.persona, route.query.institucion], abrirEntidadVinculada);

onMounted(async () => {
    await Promise.all([loadData(), loadEtiquetas()]);
    abrirEntidadVinculada();
});

onBeforeUnmount(() => {
    cancelarApertura();
    if (highlightTimeout) {
        clearTimeout(highlightTimeout);
    }
});
</script>

<template>
    <div class="form-page space-y-4">
        <div
            v-if="message"
            :class="['message-banner font-medium', message.type === 'success' ? 'message-success' : 'message-error']"
            :role="message.type === 'error' ? 'alert' : 'status'"
        >
            {{ message.text }}
        </div>

        <div class="page-toolbar">
            <div class="segmented" role="tablist" aria-label="Tipo de entidad">
                <button
                    type="button"
                    role="tab"
                    :aria-selected="activeSection === 'personas'"
                    :class="{ 'is-active': activeSection === 'personas' }"
                    @click="activeSection = 'personas'"
                >
                    <Users class="w-4 h-4" />
                    Personas
                    <span class="pill !px-2 !py-0 text-[11px] num">{{ personasCount }}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    :aria-selected="activeSection === 'instituciones'"
                    :class="{ 'is-active': activeSection === 'instituciones' }"
                    @click="activeSection = 'instituciones'"
                >
                    <Building2 class="w-4 h-4" />
                    Instituciones
                    <span class="pill !px-2 !py-0 text-[11px] num">{{ institucionesCount }}</span>
                </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
                <button
                    v-if="createMode === 'institucion'"
                    class="btn btn-ghost"
                    @click="closeCreatePanel"
                >
                    Volver a la lista
                </button>
                <CompartirAcceso class="btn btn-secondary" tipo="entidades" nombre="Entidades" />
                <button class="btn btn-secondary" type="button" @click="openCreatePanel('institucion')">
                    <Plus class="w-4 h-4" /> Institución
                </button>
                <button class="btn btn-primary" type="button" @click="openCreatePanel('persona')">
                    <Plus class="w-4 h-4" /> Persona
                </button>
            </div>
        </div>

        <section v-if="activeSection === 'personas'" class="space-y-4">
            <div class="grid-shell">
                <TablaHerramientas
                    v-model:busqueda="personaSearch"
                    :tabla="tablaPersonas"
                    titulo="Personas"
                    :detalle="detallePersonas"
                    :filtros-activos="selectedEtiquetaFilter === '' ? 0 : 1"
                    placeholder="Buscar ID, nombre, RUT o comuna…"
                    @limpiar="selectedEtiquetaFilter = ''"
                >
                    <template #filtros>
                        <div class="filter-fields">
                            <label>Etiqueta
                                <select v-model="selectedEtiquetaFilter">
                                    <option value="">Todas las etiquetas</option>
                                    <option v-for="etiqueta in etiquetas" :key="etiqueta.id" :value="etiqueta.id">{{ etiqueta.nombre }}</option>
                                </select>
                            </label>
                        </div>
                    </template>
                    <button class="tool" type="button" @click="openGestionarEtiquetasModal"><Tags :size="14" /> Etiquetas</button>
                    <LeerHuellaButton class="table-fingerprint" @identificada="huellaIdentificada" @error="showToast('error', $event)" />
                </TablaHerramientas>

                <div v-if="selectedPersonasCount > 0" class="flex flex-col gap-3 border-b border-[var(--card-border)] bg-[var(--accent-color-muted)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between transition-colors">
                    <div class="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                        <Tags class="h-4 w-4 text-[var(--accent-color)]" />
                        <span>{{ selectedPersonasCount }} seleccionada(s)</span>
                    </div>
                    
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="flex items-center gap-2 bg-[var(--bg-card)] rounded-lg p-1 border border-[var(--card-border)]">
                            <select v-model="selectedEtiquetaId" class="compact-control h-8 min-w-[140px] text-xs border-none bg-transparent focus:ring-0">
                                <option value="">Seleccionar etiqueta...</option>
                                <option v-for="etiqueta in etiquetas" :key="etiqueta.id" :value="etiqueta.id">
                                    {{ etiqueta.nombre }}
                                </option>
                            </select>
                            <button class="btn btn-primary h-8 px-3 py-1 text-xs" type="button" :disabled="bulkApplying || !selectedEtiquetaId" @click="asignarEtiquetaSeleccionadas">
                                Asignar
                            </button>
                        </div>
                        
                        <button
                            type="button"
                            class="btn btn-outline h-10 px-3 flex items-center gap-2 bg-[var(--bg-card)]"
                            :disabled="whatsappRecipients.length === 0"
                            @click="openWhatsappModal"
                        >
                            <MessageCircle class="h-4 w-4" /> WhatsApp
                        </button>
                        <button class="btn btn-ghost h-10 px-3 bg-[var(--bg-card)] !border-[var(--card-border)]" type="button" @click="clearPersonaSelection" title="Limpiar selección" aria-label="Limpiar selección">
                            <X class="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div class="list-scroll" tabindex="0" aria-label="Listado de personas" role="region">
                    <table ref="tablaPersonas" class="list-table list-pin-first list-selection">
                        <thead>
                            <tr>
                                <th class="w-16 text-center no-print">
                                    <input
                                        type="checkbox"
                                        class="selection-checkbox"
                                        :checked="allVisiblePersonasSelected"
                                        aria-label="Seleccionar todas las personas visibles"
                                        @change="toggleAllVisiblePersonas(($event.target as HTMLInputElement).checked)"
                                    >
                                </th>
                                <th class="list-pin id-col num cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" title="Código para identificar sin compartir datos" :aria-sort="sortKey === 'id' ? (sortAsc ? 'ascending' : 'descending') : undefined" @click="toggleSort('id')">
                                    <div class="flex items-center justify-end gap-1">
                                        <ArrowUp v-if="sortKey === 'id' && sortAsc" class="w-4 h-4 text-[var(--accent-color)]" aria-hidden="true" />
                                        <ArrowDown v-else-if="sortKey === 'id' && !sortAsc" class="w-4 h-4 text-[var(--accent-color)]" aria-hidden="true" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" aria-hidden="true" />
                                        ID
                                    </div>
                                </th>
                                <th class="list-pin after-id min-w-[220px] cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="sortKey === 'nombre' ? (sortAsc ? 'ascending' : 'descending') : undefined" @click="toggleSort('nombre')">
                                    <div class="flex items-center gap-2">
                                        Persona
                                        <ArrowUp v-if="sortKey === 'nombre' && sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="sortKey === 'nombre' && !sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="sortKey === 'contacto' ? (sortAsc ? 'ascending' : 'descending') : undefined" @click="toggleSort('contacto')">
                                    <div class="flex items-center gap-2">
                                        Contacto
                                        <ArrowUp v-if="sortKey === 'contacto' && sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="sortKey === 'contacto' && !sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="w-44 cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="sortKey === 'ubicacion' ? (sortAsc ? 'ascending' : 'descending') : undefined" @click="toggleSort('ubicacion')">
                                    <div class="flex items-center gap-2">
                                        Ubicación
                                        <ArrowUp v-if="sortKey === 'ubicacion' && sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="sortKey === 'ubicacion' && !sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th>Etiquetas</th>
                                <th class="cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="sortKey === 'gestor' ? (sortAsc ? 'ascending' : 'descending') : undefined" @click="toggleSort('gestor')">
                                    <div class="flex items-center gap-2">
                                        Gestor asignado
                                        <ArrowUp v-if="sortKey === 'gestor' && sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="sortKey === 'gestor' && !sortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="text-right no-print">Acciones</th>
                            </tr>
                        </thead>
                        <tbody class="bg-[var(--bg-card)]">
                            <tr v-if="loading">
                                <td colspan="8" role="status">Cargando personas…</td>
                            </tr>
                            <tr v-else-if="filteredPersonas.length === 0">
                                <td colspan="8" role="status">No hay coincidencias para este filtro.</td>
                            </tr>
                            <tr
                                v-else
                                v-for="persona in sortedFilteredPersonas"
                                :key="persona.id"
                                :id="`persona-row-${persona.id}`"
                                :class="[
                                    'transition-colors',
                                    { 'highlighted-row ring-1 ring-[var(--accent-color)]': highlightedPersonaId === persona.id }
                                ]"
                            >
                                <td class="w-16 text-center align-middle">
                                    <input
                                        type="checkbox"
                                        class="selection-checkbox"
                                        :checked="isPersonaSelected(persona.id)"
                                        :aria-label="`Seleccionar ${persona.nombreCompleto || 'persona'}`"
                                        @change="setPersonaSelected(persona.id, ($event.target as HTMLInputElement).checked)"
                                    >
                                </td>
                                <td class="list-pin id-col num font-mono font-semibold text-[var(--text-primary)]">{{ persona.id }}</td>
                                <td class="list-pin after-id min-w-[220px]">
                                    <div class="flex items-center gap-3">
                                        <button
                                            v-if="persona.fotoUrl"
                                            type="button"
                                            class="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)]/50"
                                            :class="fotoAmpliadaId === persona.id ? 'cursor-zoom-out' : 'cursor-zoom-in'"
                                            :aria-label="fotoAmpliadaId === persona.id ? 'Achicar foto' : 'Agrandar foto'"
                                            :aria-pressed="fotoAmpliadaId === persona.id"
                                            @click="toggleFotoAmpliada(persona.id)"
                                        >
                                            <img
                                                :src="persona.fotoUrl"
                                                :alt="`Foto de ${persona.nombreCompleto || 'persona'}`"
                                                class="rounded-full object-cover ring-1 ring-[var(--card-border)] transition-all duration-200"
                                                :class="fotoAmpliadaId === persona.id ? 'h-20 w-20' : 'h-11 w-11'"
                                                loading="lazy"
                                            >
                                        </button>
                                        <div v-else class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-muted)] ring-1 ring-[var(--card-border)]">
                                            {{ (persona.nombreCompleto || '?').slice(0, 1).toUpperCase() }}
                                        </div>
                                        <div>
                                            <p class="whitespace-nowrap font-semibold text-[var(--text-primary)]">{{ persona.nombreCompleto || 'Sin nombre' }}</p>
                                            <p class="text-xs text-[var(--text-muted)]">{{ formatRutForDisplay(persona.identificador || '') }}</p>
                                        </div>
                                    </div>
                                </td>
                                <td class="text-[var(--text-muted)]">
                                    <p>{{ persona.correo || 'Sin correo' }}</p>
                                    <a
                                        v-if="whatsappUrl(persona.telefono)"
                                        class="text-xs font-medium text-[var(--accent-color)] hover:underline"
                                        :href="whatsappUrl(persona.telefono)"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {{ persona.telefono }}
                                    </a>
                                    <p v-else class="text-xs text-[var(--text-muted)]">{{ persona.telefono || 'Sin teléfono' }}</p>
                                </td>
                                <td class="w-44 max-w-44 text-[var(--text-muted)]">
                                    <p>{{ persona.comuna || 'Sin comuna' }}</p>
                                    <p class="truncate text-xs text-[var(--text-muted)]" :title="persona.direccion || 'Sin dirección registrada'">{{ persona.direccion || 'Sin dirección registrada' }}</p>
                                </td>
                                <td>
                                    <div v-if="persona.etiquetas?.length" class="flex flex-wrap gap-1.5">
                                        <span
                                            v-for="etiqueta in persona.etiquetas"
                                            :key="etiqueta.id"
                                            class="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold"
                                            :style="{ backgroundColor: etiqueta.color || 'var(--accent-color-muted)', color: etiqueta.color ? '#111827' : 'var(--accent-color)' }"
                                        >
                                            {{ etiqueta.nombre }}
                                        </span>
                                    </div>
                                    <span v-else class="text-xs text-[var(--text-muted)]">Sin etiquetas</span>
                                </td>
                                <td>
                                    <button
                                        v-if="persona.gestorId"
                                        class="inline-flex items-center gap-2 rounded-full border border-[var(--card-border)] px-3 py-1 text-[13px] font-medium text-[var(--accent-color)] hover:bg-[var(--accent-color-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]/40"
                                        @click="focusPersona(persona.gestorId)"
                                    >
                                        {{ getGestorLabel(persona) }}
                                    </button>
                                    <span v-else class="text-[var(--text-muted)] text-sm">Sin asignar</span>
                                </td>
                                <td>
                                    <div class="flex items-center justify-end gap-2">
                                        <button
                                            type="button" class="inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                                            :disabled="abriendoId === persona.id"
                                            @click="startEdit(persona)"
                                        >
                                            <Pencil class="w-3.5 h-3.5" /> {{ abriendoId === persona.id ? 'Abriendo…' : 'Editar' }}
                                        </button>
                                        <button
                                            type="button" class="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--color-destructive)_35%,var(--card-border))] px-3 py-1.5 text-xs font-semibold text-[var(--color-destructive)] hover:bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)]"
                                            @click="confirmDelete(persona)"
                                        >
                                            <Trash2 class="w-3.5 h-3.5" /> Eliminar
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <footer class="grid-footer">{{ sortedFilteredPersonas.length }} de {{ personasCount }} personas</footer>
            </div>
        </section>

        <section v-else class="space-y-4">
            <div v-if="createMode === 'institucion'" class="form-shell p-5">
                <h3 class="mb-4 text-base font-semibold text-[var(--text-primary)]">Registrar nueva institución</h3>
                <InstitucionForm @cancel="closeCreatePanel" @created="handleInstitucionCreada" />
            </div>

            <div class="grid-shell">
                <TablaHerramientas v-model:busqueda="institucionSearch" :tabla="tablaInstituciones" titulo="Instituciones" :detalle="`${sortedFilteredInstituciones.length} de ${institucionesCount} instituciones`" placeholder="Buscar ID, nombre, RUT o comuna…" />

                <div class="list-scroll" tabindex="0" aria-label="Listado de instituciones" role="region">
                    <table ref="tablaInstituciones" class="list-table list-pin-first">
                        <thead>
                            <tr>
                                <th class="id-col num cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" title="Código para identificar sin compartir datos" :aria-sort="instSortKey === 'id' ? (instSortAsc ? 'ascending' : 'descending') : undefined" @click="toggleInstSort('id')">
                                    <div class="flex items-center justify-end gap-1">
                                        <ArrowUp v-if="instSortKey === 'id' && instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" aria-hidden="true" />
                                        <ArrowDown v-else-if="instSortKey === 'id' && !instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" aria-hidden="true" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" aria-hidden="true" />
                                        ID
                                    </div>
                                </th>
                                <th class="list-pin after-id cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="instSortKey === 'nombre' ? (instSortAsc ? 'ascending' : 'descending') : undefined" @click="toggleInstSort('nombre')">
                                    <div class="flex items-center gap-2">
                                        Institución
                                        <ArrowUp v-if="instSortKey === 'nombre' && instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="instSortKey === 'nombre' && !instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="instSortKey === 'contacto' ? (instSortAsc ? 'ascending' : 'descending') : undefined" @click="toggleInstSort('contacto')">
                                    <div class="flex items-center gap-2">
                                        Contacto
                                        <ArrowUp v-if="instSortKey === 'contacto' && instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="instSortKey === 'contacto' && !instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="cursor-pointer hover:bg-[var(--surface-strong)] transition-colors select-none group" :aria-sort="instSortKey === 'ubicacion' ? (instSortAsc ? 'ascending' : 'descending') : undefined" @click="toggleInstSort('ubicacion')">
                                    <div class="flex items-center gap-2">
                                        Ubicación
                                        <ArrowUp v-if="instSortKey === 'ubicacion' && instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowDown v-else-if="instSortKey === 'ubicacion' && !instSortAsc" class="w-4 h-4 text-[var(--accent-color)]" />
                                        <ArrowUp v-else class="w-4 h-4 opacity-0 group-hover:opacity-30 transition-opacity" />
                                    </div>
                                </th>
                                <th class="text-right no-print">Acciones</th>
                            </tr>
                        </thead>
                        <tbody class="bg-[var(--bg-card)]">
                            <tr v-if="loading">
                                <td colspan="5" role="status">Cargando instituciones…</td>
                            </tr>
                            <tr v-else-if="filteredInstituciones.length === 0">
                                <td colspan="5" role="status">No hay coincidencias para este filtro.</td>
                            </tr>
                            <tr
                                v-else
                                v-for="inst in sortedFilteredInstituciones"
                                :key="inst.id"
                                class="transition-colors"
                            >
                                <td class="id-col num font-mono font-semibold text-[var(--text-primary)]">{{ inst.id }}</td>
                                <td class="list-pin after-id">
                                    <p class="font-semibold text-[var(--text-primary)]">{{ inst.nombreCompleto }}</p>
                                    <p class="text-xs text-[var(--text-muted)]">{{ formatRutForDisplay(inst.identificador || '') }}</p>
                                </td>
                                <td class="text-[var(--text-muted)]">
                                    <p>{{ inst.correo || 'Sin correo' }}</p>
                                    <a v-if="whatsappUrl(inst.telefono)" :href="whatsappUrl(inst.telefono)" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs text-[var(--accent-color)] underline" :aria-label="`WhatsApp: ${inst.telefono}`"><MessageCircle :size="12" /> {{ inst.telefono }}</a>
                                    <p v-else class="text-xs text-[var(--text-muted)]">{{ inst.telefono || 'Sin teléfono' }}</p>
                                </td>
                                <td class="text-[var(--text-muted)]">
                                    <p>{{ inst.comuna || 'Sin comuna' }}</p>
                                    <p class="text-xs text-[var(--text-muted)] truncate">{{ inst.direccion || 'Sin dirección registrada' }}</p>
                                </td>
                                <td>
                                    <div class="flex items-center justify-end gap-2">
                                        <button
                                            type="button" class="inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                                            @click="startEdit(inst)"
                                        >
                                            <Pencil class="w-3.5 h-3.5" /> Editar
                                        </button>
                                        <button
                                            type="button" class="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--color-destructive)_35%,var(--card-border))] px-3 py-1.5 text-xs font-semibold text-[var(--color-destructive)] hover:bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)]"
                                            @click="confirmDelete(inst)"
                                        >
                                            <Trash2 class="w-3.5 h-3.5" /> Eliminar
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <footer class="grid-footer">{{ sortedFilteredInstituciones.length }} de {{ institucionesCount }} instituciones</footer>
            </div>
        </section>

        <div v-if="isWhatsappModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-6 backdrop-blur-sm">
            <div class="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--bg-card)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="whatsapp-modal-title" v-dialog-focus="closeWhatsappModal">
                <div class="flex items-start justify-between gap-4 border-b border-[var(--card-border)] px-5 py-4">
                    <div>
                        <p class="text-xs uppercase tracking-[0.25em] text-[var(--accent-color)]">WhatsApp asistido</p>
                        <h3 id="whatsapp-modal-title" class="text-lg font-semibold text-[var(--text-primary)]">Enviar mensaje a personas seleccionadas</h3>
                        <p class="text-sm text-[var(--text-muted)]">
                            {{ selectedVisiblePersonasCount }} seleccionada(s) en la lista visible · {{ whatsappRecipients.length }} destinatario(s) válidos · {{ whatsappInvalidCount }} sin teléfono válido
                        </p>
                    </div>
                    <button type="button" class="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]" aria-label="Cerrar WhatsApp asistido" @click="closeWhatsappModal">
                        <X class="h-5 w-5" />
                    </button>
                </div>

                <div class="space-y-4 p-5">
                    <div>
                        <label for="whatsapp-mensaje" class="mb-1 block text-sm font-semibold">Mensaje</label>
                        <textarea id="whatsapp-mensaje" v-model="whatsappMessage" rows="4" class="compact-control" placeholder="Escribe el mensaje para WhatsApp"></textarea>
                        <p class="mt-1 text-xs text-[var(--text-muted)]">Variables disponibles: <strong>{nombre}</strong>, <strong>{nombreCompleto}</strong>, <strong>{rut}</strong>, <strong>{comuna}</strong>.</p>
                    </div>

                    <div v-if="currentWhatsappRecipient" class="rounded-2xl border border-[var(--card-border)] bg-[var(--surface-muted)]/30 p-4">
                        <div class="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div class="flex items-center gap-3">
                                <div class="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full bg-[var(--accent-color-muted)]">
                                    <img v-if="currentWhatsappRecipient.persona.fotoUrl" :src="currentWhatsappRecipient.persona.fotoUrl" class="h-full w-full object-cover" />
                                    <span v-else class="flex h-full w-full items-center justify-center text-sm font-bold text-[var(--accent-color)]">
                                        {{ whatsappInitial(currentWhatsappRecipient.persona) }}
                                    </span>
                                </div>
                                <div>
                                    <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                                        {{ currentWhatsappIndex + 1 }} de {{ whatsappRecipients.length }}
                                    </p>
                                    <p class="text-base font-semibold text-[var(--text-primary)]">{{ currentWhatsappRecipient.persona.nombreCompleto }}</p>
                                    <p class="text-sm text-[var(--text-muted)]">+{{ currentWhatsappRecipient.numero }}</p>
                                </div>
                            </div>
                            <span
                                class="inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold"
                                :class="openedWhatsappIds.has(currentWhatsappRecipient.persona.id)
                                    ? 'bg-[color-mix(in_srgb,var(--color-success)_14%,transparent)] text-[var(--color-success)]'
                                    : 'bg-[color-mix(in_srgb,var(--color-warning)_14%,transparent)] text-[var(--color-warning)]'"
                            >
                                {{ openedWhatsappIds.has(currentWhatsappRecipient.persona.id) ? 'Abierto' : 'Pendiente' }}
                            </span>
                        </div>
                        <div class="rounded-xl border border-[var(--card-border)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-primary)] whitespace-pre-wrap">{{ currentWhatsappMessage }}</div>
                    </div>

                    <div v-else class="rounded-xl border border-[var(--card-border)] p-4 text-sm text-[var(--text-muted)]">
                        No hay destinatarios válidos entre las personas seleccionadas.
                    </div>
                </div>

                <div class="flex flex-col gap-2 border-t border-[var(--card-border)] p-5 sm:flex-row sm:justify-end">
                    <button type="button" class="btn btn-secondary" @click="closeWhatsappModal">Cerrar</button>
                    <button type="button" class="btn btn-outline" :disabled="!currentWhatsappRecipient || currentWhatsappIndex === 0" @click="goToPreviousWhatsappRecipient">
                        Atrás
                    </button>
                    <button type="button" class="btn btn-outline" :disabled="!currentWhatsappRecipient || currentWhatsappIndex >= whatsappRecipients.length - 1" @click="goToNextWhatsappRecipient">
                        Siguiente
                    </button>
                    <button type="button" class="btn btn-primary" :disabled="!currentWhatsappRecipient || !whatsappMessage.trim()" @click="openCurrentWhatsapp">
                        <MessageCircle class="h-4 w-4" /> Abrir WhatsApp
                    </button>
                </div>
            </div>
        </div>

        <ModalCrearPersona
            :is-open="createMode === 'persona'"
            @close="closeCreatePanel"
            @created="handlePersonaCreada"
        />

        <ModalEditar
            :isOpen="isEditModalOpen"
            :entidad="selectedEntidad"
            @close="isEditModalOpen = false"
            @save="handleSaveEdit"
        />

        <ModalConfirmacionEliminar
            :isOpen="isDeleteModalOpen"
            :entidadNombre="deleteTarget?.nombre || ''"
            :entidadTipo="deleteTarget?.tipo"
            :isDeleting="isDeleting"
            @close="closeDeleteModal"
            @confirm="handleDelete"
        />

        <div v-if="isGestionarEtiquetasModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-6 backdrop-blur-sm">
            <div class="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--bg-card)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="etiquetas-modal-title" v-dialog-focus="closeGestionarEtiquetasModal">
                <div class="flex items-center justify-between border-b border-[var(--card-border)] px-5 py-4">
                    <h3 id="etiquetas-modal-title" class="text-lg font-semibold text-[var(--text-primary)]">Gestionar Etiquetas</h3>
                    <button type="button" class="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]" aria-label="Cerrar gestión de etiquetas" @click="closeGestionarEtiquetasModal">
                        <X class="h-5 w-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <form @submit.prevent="crearEtiquetaRapida" class="flex gap-2">
                        <input v-model="nuevaEtiquetaNombre" aria-label="Nombre de la nueva etiqueta" class="compact-control h-10 flex-1" placeholder="Nombre de la nueva etiqueta" required>
                        <button type="submit" class="btn btn-primary h-10">Crear</button>
                    </form>
                    <div class="max-h-[300px] overflow-y-auto space-y-2 mt-4">
                        <p v-if="etiquetas.length === 0" class="state-empty !py-4">No hay etiquetas creadas.</p>
                        <div v-for="etiqueta in etiquetas" :key="etiqueta.id" class="flex items-center justify-between p-3 rounded-xl border border-[var(--card-border)] bg-[var(--surface-muted)]/30">
                            <span class="text-sm font-semibold">{{ etiqueta.nombre }}</span>
                            <button type="button" class="text-[var(--color-destructive)] p-1.5 rounded-md hover:bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)] transition-colors" title="Eliminar etiqueta" :aria-label="`Eliminar etiqueta ${etiqueta.nombre}`" @click="eliminarEtiqueta(etiqueta.id)">
                                <Trash2 class="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.list-table { --id-width: 4.5rem; }
.list-table > :is(thead, tbody) > tr > .id-col { width: var(--id-width); min-width: var(--id-width); max-width: var(--id-width); }
@media screen and (min-width: 761px) {
    .list-table .list-pin.after-id { --list-pin-offset: calc(var(--selection-width, 0px) + var(--id-width)); }
}
.toolbar-group .table-fingerprint { min-width: 28px; min-height: 28px; height: 28px; padding: 0 .35rem; border-radius: .35rem; border-color: transparent; }
.toolbar-group .table-fingerprint :deep(svg) { width: 16px; height: 16px; }
.selection-checkbox {
    width: 1.35rem;
    height: 1.35rem;
    cursor: pointer;
    appearance: none;
    border: 2px solid var(--accent-color);
    border-radius: 0.35rem;
    background: var(--bg-base);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-color) 14%, transparent);
    display: inline-grid;
    place-content: center;
}

.selection-checkbox::before {
    content: '';
    width: 0.7rem;
    height: 0.7rem;
    transform: scale(0);
    transition: transform 120ms ease-in-out;
    clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0, 43% 62%);
    background: var(--on-accent);
}

.selection-checkbox:checked {
    background: var(--accent-color);
}

.selection-checkbox:checked::before {
    transform: scale(1);
}
</style>
