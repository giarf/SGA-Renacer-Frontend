<script setup lang="ts">
import { matchesSearch } from '../utils/search';
import { ref, onMounted, computed } from 'vue';
import type { RegistrarCatalogoPayload, CatalogoItem } from '../types';
import { apiService } from '../api/apiService';
import { X, Info, CheckCircle2, ScanBarcode, Loader2, Sparkles, AlertTriangle } from 'lucide-vue-next';
import EscanerCodigos from './EscanerCodigos.vue';
import { esCodigoValido } from '../utils/barcode';
import { integerFromInput } from '../utils/integerInput';
import { vDialogFocus } from '../utils/dialogFocus';

const props = withDefaults(defineProps<{
    /** Prellenado opcional (por ejemplo desde un código escaneado). */
    codigoInicial?: string;
    nombreInicial?: string;
}>(), { codigoInicial: '', nombreInicial: '' });

const emit = defineEmits<{
    (e: 'close'): void
    (e: 'created'): void
}>();

// State
const categorias = ref<string[]>([]);
const loadingCategorias = ref(false);
const showSuggestions = ref(false);


const formData = ref<RegistrarCatalogoPayload>({
    nombre: props.nombreInicial,
    categoria: '',
    unidadMedidaEstandar: '',
    precioReferencia: 0
});

const codigoBarras = ref(props.codigoInicial);

const showEscaner = ref(false);
const codigoError = computed(() => {
    const codigo = codigoBarras.value.trim();
    return codigo && !esCodigoValido(codigo) ? 'Código inválido: revisa los dígitos (8, 12 o 13 con verificador correcto).' : null;
});

// Sugerencia de la API al escanear (como en donaciones)
const buscandoCodigo = ref(false);
const sugerenciaInfo = ref<{ detalle: string; imagenUrl: string | null } | null>(null);
const itemExistente = ref<CatalogoItem | null>(null);
const avisoCodigo = ref<string | null>(null);
let consultaCodigo = 0;

const aplicarSugerencia = async (codigo: string) => {
    codigoBarras.value = codigo;
    sugerenciaInfo.value = null;
    itemExistente.value = null;
    avisoCodigo.value = null;
    if (!esCodigoValido(codigo)) return;
    const consulta = ++consultaCodigo;
    buscandoCodigo.value = true;
    try {
        const resultado = await apiService.buscarPorCodigoBarras(codigo);
        if (consulta !== consultaCodigo) return;
        if (resultado.fuente === 'catalogo') {
            itemExistente.value = resultado.item;
        } else if (resultado.fuente === 'openfoodfacts') {
            const s = resultado.sugerencia;
            // Solo rellena lo que el usuario no ha escrito
            if (!formData.value.nombre.trim() && s.nombre) formData.value.nombre = s.nombre;
            if (!formData.value.categoria.trim() && s.categoria) formData.value.categoria = s.categoria;
            if (!formData.value.unidadMedidaEstandar.trim()) formData.value.unidadMedidaEstandar = 'unidad';
            sugerenciaInfo.value = { detalle: [s.marca, s.cantidad].filter(Boolean).join(' · '), imagenUrl: s.imagenUrl };
        } else {
            avisoCodigo.value = 'Sin sugerencias para este código; completa los datos manualmente.';
        }
    } catch (e: any) {
        if (consulta !== consultaCodigo) return;
        avisoCodigo.value = e?.message || 'No se pudo consultar el código';
    } finally {
        if (consulta === consultaCodigo) buscandoCodigo.value = false;
    }
};

const submitting = ref(false);
const error = ref<string | null>(null);
const success = ref(false);

// Load categories
const cargarCategorias = async () => {
    loadingCategorias.value = true;
    try {
        categorias.value = await apiService.getCategorias();
    } catch (e) {
        console.error('Error loading categories:', e);
        categorias.value = [];
    } finally {
        loadingCategorias.value = false;
    }
};

// Filter categories based on input
const filteredCategorias = computed(() => {
    if (!formData.value.categoria) return categorias.value;
    const query = formData.value.categoria.toLowerCase();
    return categorias.value.filter(cat => 
        matchesSearch(query, cat)
    );
});

const selectCategoria = (categoria: string) => {
    formData.value.categoria = categoria;
    showSuggestions.value = false;
};

const onCategoriaFocus = () => {
    showSuggestions.value = true;
};

const onCategoriaBlur = () => {
    // Delay to allow click on suggestion
    setTimeout(() => {
        showSuggestions.value = false;
    }, 200);
};

const submitForm = async () => {
    if (codigoError.value) return;
    submitting.value = true;
    error.value = null;
    success.value = false;
    
    try {
        const codigo = codigoBarras.value.trim();
        await apiService.registrarItemCatalogo({ ...formData.value, ...(codigo ? { codigoBarras: codigo } : {}) });
        success.value = true;
        
        // Wait a bit to show success message, then emit
        setTimeout(() => {
            emit('created');
        }, 800);
    } catch (e: any) {
        error.value = e.message || 'Error al registrar el item';
    } finally {
        submitting.value = false;
    }
};



onMounted(() => {
    cargarCategorias();
    if (props.codigoInicial && !props.nombreInicial) void aplicarSugerencia(props.codigoInicial.trim());
});
</script>

<template>
    <div class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[1100] p-4">
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-registro-catalogo-title"
            v-dialog-focus="() => emit('close')"
            class="bg-[var(--bg-card)] text-[var(--text-primary)] rounded-2xl border border-[var(--card-border)] shadow-[var(--shadow-overlay)] max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        >
            <!-- Header -->
            <div class="px-6 py-4 border-b border-[var(--card-border)] flex justify-between items-center sticky top-0 z-10 bg-[var(--bg-card)]">
                <h3 id="modal-registro-catalogo-title" class="text-xl font-semibold text-[var(--text-primary)]">Registrar Nuevo Item al Catálogo</h3>
                <button type="button" @click="emit('close')" class="icon-button border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]" aria-label="Cerrar">
                    <X class="w-5 h-5" />
                </button>
            </div>

            <!-- Success Message -->
            <div v-if="success" role="status" class="message-banner message-success mx-6 mt-4 flex items-center gap-2">
                <CheckCircle2 class="w-5 h-5 shrink-0" />
                <p class="font-medium">Ítem registrado exitosamente</p>
            </div>

            <!-- Error Message -->
            <div v-if="error" role="alert" class="message-banner message-error mx-6 mt-4">
                <p>{{ error }}</p>
            </div>

            <!-- Form -->
            <form @submit.prevent="submitForm" class="p-6 space-y-6">
                <!-- Info Notice -->
                <div class="flex items-center gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--accent-color)_25%,var(--card-border))] bg-[var(--accent-color-muted)] p-4">
                    <Info class="w-5 h-5 shrink-0 text-[var(--accent-color)]" />
                    <p class="text-sm text-[var(--text-primary)]">
                        Los campos Stock Actual, Precio Promedio Ponderado y Valor Total Stock se inicializarán automáticamente en 0.
                    </p>
                </div>

                <!-- Nombre -->
                <div>
                    <label class="block mb-1" for="catalogo-nombre">
                        Nombre <span class="form-required">*</span>
                    </label>
                    <input 
                        id="catalogo-nombre"
                        v-model="formData.nombre"
                        type="text"
                        required
                        placeholder="Ej: Arroz Grano Largo"
                        class="block w-full"
                    />
                </div>

                <!-- Código de barras -->
                <div>
                    <label class="block mb-1" for="catalogo-codigo">Código de barras</label>
                    <div class="flex gap-2">
                        <input
                            id="catalogo-codigo"
                            v-model="codigoBarras"
                            type="text"
                            inputmode="numeric"
                            pattern="[0-9]*"
                            maxlength="13"
                            autocomplete="off"
                            placeholder="EAN-13, EAN-8 o UPC-A (opcional)"
                            class="compact-control flex-1 font-mono"
                            :aria-invalid="codigoError ? 'true' : undefined"
                            :aria-describedby="codigoError ? 'catalogo-codigo-error' : undefined"
                        />
                        <button type="button" class="btn-secondary h-10 shrink-0 px-3" @click="showEscaner = true">
                            <ScanBarcode class="h-4 w-4" /> Escanear
                        </button>
                    </div>
                    <p v-if="codigoError" id="catalogo-codigo-error" role="alert" class="field-error">{{ codigoError }}</p>
                    <p v-if="buscandoCodigo" role="status" class="mt-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <Loader2 class="h-3 w-3 animate-spin" /> Buscando sugerencias…
                    </p>
                    <div v-else-if="itemExistente" class="mt-2 flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-warning)_35%,var(--card-border))] bg-[color-mix(in_srgb,var(--color-warning)_10%,var(--bg-card))] p-2 text-xs text-[color-mix(in_srgb,var(--color-warning)_75%,var(--text-primary))]">
                        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
                        <span>Este código ya está registrado en el catálogo como <strong>{{ itemExistente.nombre }}</strong>.</span>
                    </div>
                    <div v-else-if="sugerenciaInfo" class="mt-2 flex items-center gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--accent-color)_25%,var(--card-border))] bg-[var(--accent-color-muted)] p-2 text-xs text-[var(--text-primary)]">
                        <img v-if="sugerenciaInfo.imagenUrl" :src="sugerenciaInfo.imagenUrl" alt="" class="h-10 w-10 shrink-0 rounded object-contain bg-white" />
                        <Sparkles v-else class="h-4 w-4 shrink-0 text-[var(--accent-color)]" />
                        <span>Datos sugeridos por Open Food Facts<span v-if="sugerenciaInfo.detalle"> ({{ sugerenciaInfo.detalle }})</span>. Revísalos antes de registrar.</span>
                    </div>
                    <p v-else-if="avisoCodigo" class="field-help">{{ avisoCodigo }}</p>
                </div>

                <!-- Categoría -->
                <div class="relative">
                    <label class="block mb-1" for="catalogo-categoria">
                        Categoría <span class="form-required">*</span>
                    </label>
                    <input 
                        id="catalogo-categoria"
                        v-model="formData.categoria"
                        type="text"
                        required
                        placeholder="Escribe o selecciona una categoría"
                        aria-describedby="catalogo-categoria-help"
                        @focus="onCategoriaFocus"
                        @blur="onCategoriaBlur"
                        class="block w-full"
                    />
                    <!-- Suggestions dropdown -->
                    <div 
                        v-if="showSuggestions && filteredCategorias.length > 0"
                        class="dropdown-panel absolute z-10 mt-1 max-h-60 w-full overflow-auto text-sm"
                    >
                        <button
                            v-for="categoria in filteredCategorias"
                            :key="categoria"
                            type="button"
                            @click="selectCategoria(categoria)"
                        >
                            {{ categoria }}
                        </button>
                    </div>
                    <p id="catalogo-categoria-help" class="field-help">
                        Puedes escribir una nueva categoría o seleccionar una existente
                    </p>
                </div>

                <!-- Unidad de Medida -->
                <div>
                    <label class="block mb-1" for="catalogo-unidad">
                        Unidad de Medida Estándar <span class="form-required">*</span>
                    </label>
                    <input 
                        id="catalogo-unidad"
                        v-model="formData.unidadMedidaEstandar"
                        type="text"
                        required
                        placeholder="Ej: Kg, L, Unidad, Caja"
                        aria-describedby="catalogo-unidad-help"
                        class="block w-full"
                    />
                    <p id="catalogo-unidad-help" class="field-help">Esta unidad se usará en todas las operaciones con este item.</p>
                </div>

                <!-- Precio de Referencia -->
                <div>
                    <label class="block mb-1" for="catalogo-precio">
                        Precio de Referencia <span class="form-required">*</span>
                    </label>
                    <input 
                        id="catalogo-precio"
                        :value="formData.precioReferencia"
                        type="text"
                        inputmode="numeric"
                        pattern="[0-9]*"
                        required
                        placeholder="0"
                        aria-describedby="catalogo-precio-help"
                        class="block w-full tabular"
                        @input="formData.precioReferencia = integerFromInput($event)"
                    />
                    <p id="catalogo-precio-help" class="field-help">Precio de referencia para valorización inicial del item.</p>
                </div>

                <!-- Actions -->
                <div class="flex justify-end gap-3 pt-4 border-t border-[var(--card-border)]">
                    <button 
                        type="button"
                        @click="emit('close')"
                        :disabled="submitting"
                        class="btn btn-secondary"
                    >
                        Cancelar
                    </button>
                    <button 
                        type="submit"
                        :disabled="submitting || success"
                        :aria-busy="submitting ? 'true' : undefined"
                        class="btn btn-primary"
                    >
                        {{ submitting ? 'Registrando...' : success ? 'Registrado' : 'Registrar ítem' }}
                    </button>
                </div>
            </form>
        </div>
    </div>
    <EscanerCodigos v-if="showEscaner" modo="unico" titulo="Escanear código del ítem" @codigo="aplicarSugerencia($event)" @close="showEscaner = false" />
</template>
