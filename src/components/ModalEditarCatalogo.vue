<script setup lang="ts">
import { matchesSearch } from '../utils/search';
import { ref, onMounted, watch, computed } from 'vue';
import type { CatalogoItem, ActualizarCatalogoPayload } from '../types';
import { apiService } from '../api/apiService';
import { X, ScanBarcode } from 'lucide-vue-next';
import EscanerCodigos from './EscanerCodigos.vue';
import { esCodigoValido } from '../utils/barcode';
import { integerFromInput } from '../utils/integerInput';
import { vDialogFocus } from '../utils/dialogFocus';

const props = defineProps<{
    item: CatalogoItem
}>();

const emit = defineEmits<{
    (e: 'close'): void
    (e: 'updated'): void
}>();

// State
const categorias = ref<string[]>([]);
const loadingCategorias = ref(false);
const showSuggestions = ref(false);


const formData = ref<ActualizarCatalogoPayload>({
    id: props.item.id,
    nombre: props.item.nombre,
    categoria: props.item.categoria,
    unidadMedidaEstandar: props.item.unidadMedidaEstandar,
    precioReferencia: props.item.precioReferencia
});

const codigoBarras = ref(props.item.codigoBarras ?? '');

const showEscaner = ref(false);
const codigoError = computed(() => {
    const codigo = codigoBarras.value.trim();
    return codigo && !esCodigoValido(codigo) ? 'Código inválido: revisa los dígitos (8, 12 o 13 con verificador correcto).' : null;
});

const precioReferenciaFecha = computed(() => {
    const iso = props.item.precioReferenciaFecha;
    if (!iso) return null;
    const [y, m, d] = iso.slice(0, 10).split('-');
    return y && m && d ? `${d}-${m}-${y}` : iso;
});

const submitting = ref(false);
const error = ref<string | null>(null);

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
    
    try {
        await apiService.actualizarItemCatalogo({ ...formData.value, codigoBarras: codigoBarras.value.trim() || null });
        emit('updated');
    } catch (e: any) {
        error.value = e.message || 'Error al actualizar el item';
    } finally {
        submitting.value = false;
    }
};

// Reset form on item change
watch(() => props.item, (newItem) => {
    formData.value = {
        id: newItem.id,
        nombre: newItem.nombre,
        categoria: newItem.categoria,
        unidadMedidaEstandar: newItem.unidadMedidaEstandar,
        precioReferencia: newItem.precioReferencia
    };
    codigoBarras.value = newItem.codigoBarras ?? '';
}, { immediate: true });

onMounted(() => {
    cargarCategorias();
});
</script>

<template>
    <div class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[1100] p-4">
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-editar-catalogo-title"
            v-dialog-focus="() => emit('close')"
            class="bg-[var(--bg-card)] text-[var(--text-primary)] rounded-2xl border border-[var(--card-border)] shadow-[var(--shadow-overlay)] max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        >
            <!-- Header -->
            <div class="px-6 py-4 border-b border-[var(--card-border)] flex justify-between items-center sticky top-0 z-10 bg-[var(--bg-card)]">
                <h3 id="modal-editar-catalogo-title" class="text-xl font-semibold text-[var(--text-primary)]">Editar Item del Catálogo</h3>
                <button type="button" @click="emit('close')" class="icon-button border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]" aria-label="Cerrar">
                    <X class="w-5 h-5" />
                </button>
            </div>

            <!-- Error Message -->
            <div v-if="error" role="alert" class="message-banner message-error mx-6 mt-4">
                <p>{{ error }}</p>
            </div>

            <!-- Form -->
            <form @submit.prevent="submitForm" class="p-6 space-y-6">
                <!-- Read-only fields section -->
                <div class="rounded-[var(--radius-md)] border border-[var(--card-border)] bg-[var(--surface-muted)] p-4">
                    <h4 class="mb-3 text-sm font-semibold text-[var(--text-primary)]">Información de solo lectura</h4>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-medium text-[var(--text-muted)] mb-1" for="catalogo-stock-actual">Stock Actual</label>
                            <input 
                                id="catalogo-stock-actual"
                                type="text" 
                                :value="item.stockActual" 
                                disabled 
                                class="block w-full tabular text-right"
                            />
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-[var(--text-muted)] mb-1" for="catalogo-ppp">Precio Promedio Ponderado</label>
                            <input 
                                id="catalogo-ppp"
                                type="text" 
                                :value="'$' + item.precioPromedioPonderado.toLocaleString('es-CL')" 
                                disabled 
                                class="block w-full tabular text-right"
                            />
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-[var(--text-muted)] mb-1" for="catalogo-valor-total">Valor Total Stock</label>
                            <input 
                                id="catalogo-valor-total"
                                type="text" 
                                :value="item.valorTotalStock == null ? '—' : '$' + item.valorTotalStock.toLocaleString('es-CL')"
                                disabled 
                                class="block w-full tabular text-right"
                            />
                        </div>
                    </div>
                </div>

                <!-- Editable fields section -->
                <div class="space-y-4">
                    <h4 class="text-sm font-semibold text-[var(--text-primary)]">Campos editables</h4>
                    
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
                            placeholder="Ej: Kg, L, Unidad"
                            class="block w-full"
                        />
                    </div>

                    <!-- Precio de Referencia -->
                    <div>
                        <label class="flex items-baseline justify-between gap-2 mb-1" for="catalogo-precio">
                            <span>Precio de Referencia <span class="form-required">*</span></span>
                            <span v-if="precioReferenciaFecha" class="text-xs font-normal text-[var(--text-muted)]">al {{ precioReferenciaFecha }}</span>
                        </label>
                        <input 
                            id="catalogo-precio"
                            :value="formData.precioReferencia"
                            type="text"
                            inputmode="numeric"
                            pattern="[0-9]*"
                            required
                            class="block w-full tabular"
                            @input="formData.precioReferencia = integerFromInput($event)"
                        />
                    </div>
                </div>

                <!-- Actions -->
                <div class="flex justify-end gap-3 pt-4 border-t border-[var(--card-border)]">
                    <button 
                        type="button"
                        @click="emit('close')"
                        class="btn btn-secondary"
                    >
                        Cancelar
                    </button>
                    <button 
                        type="submit"
                        :disabled="submitting"
                        :aria-busy="submitting ? 'true' : undefined"
                        class="btn btn-primary"
                    >
                        {{ submitting ? 'Guardando...' : 'Guardar cambios' }}
                    </button>
                </div>
            </form>
        </div>
    </div>
    <EscanerCodigos v-if="showEscaner" modo="unico" titulo="Escanear código del ítem" @codigo="codigoBarras = $event" @close="showEscaner = false" />
</template>
