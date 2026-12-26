<script setup lang="ts">
import { matchesSearch } from '../utils/search';
import { ref, onMounted, computed } from 'vue';
import { useRoute } from 'vue-router';
import type { CatalogoItem } from '../types';
import { apiService } from '../api/apiService';
import ModalEditarCatalogo from '../components/ModalEditarCatalogo.vue';
import ModalRegistroCatalogo from '../components/ModalRegistroCatalogo.vue';
import CompartirAcceso from '../components/CompartirAcceso.vue';
import TablaHerramientas from '../components/TablaHerramientas.vue';
import { Plus, Pencil, Search, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-vue-next';

const items = ref<CatalogoItem[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const searchQuery = ref('');
const categoriaFiltro = ref('');
const tabla = ref<HTMLTableElement | null>(null);
const categorias = computed(() => [...new Set(items.value.map(item => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
const detalleImpresion = computed(() => [`${filteredItems.value.length} de ${items.value.length} ítems`, categoriaFiltro.value && `Categoría: ${categoriaFiltro.value}`].filter(Boolean).join(' · '));

type SortColumn = 'nombre' | 'categoria' | 'stockActual' | 'precioReferencia' | 'precioPromedioPonderado' | 'valorTotalStock';
type SortOrder = 'asc' | 'desc' | null;

const sortColumn = ref<SortColumn | null>(null);
const sortOrder = ref<SortOrder>(null);

const showEditModal = ref(false);
const showRegistroModal = ref(false);
const selectedItem = ref<CatalogoItem | null>(null);

const cargarItems = async () => {
    loading.value = true;
    error.value = null;
    try {
        items.value = await apiService.getCatalogoItems();
    } catch (e: any) {
        error.value = e.message || 'Error al cargar items del catálogo';
    } finally {
        loading.value = false;
    }
};

const toggleSort = (column: SortColumn) => {
    if (sortColumn.value === column) {
        if (sortOrder.value === 'asc') sortOrder.value = 'desc';
        else if (sortOrder.value === 'desc') {
            sortColumn.value = null;
            sortOrder.value = null;
        }
    } else {
        sortColumn.value = column;
        sortOrder.value = 'asc';
    }
};

const filteredItems = computed(() => {
    let result = items.value;
    
    // Filter
    if (searchQuery.value) {
        result = result.filter(item => 
            matchesSearch(searchQuery.value, item.nombre, item.categoria, item.codigoBarras)
        );
    }
    if (categoriaFiltro.value) result = result.filter(item => item.categoria === categoriaFiltro.value);
    
    // Sort
    if (sortColumn.value && sortOrder.value) {
        result = [...result].sort((a, b) => {
            const valA = a[sortColumn.value as keyof CatalogoItem];
            const valB = b[sortColumn.value as keyof CatalogoItem];
            
            let comparison = 0;
            if (typeof valA === 'string' && typeof valB === 'string') {
                comparison = valA.localeCompare(valB);
            } else if (typeof valA === 'number' && typeof valB === 'number') {
                comparison = valA - valB;
            }
            
            return sortOrder.value === 'asc' ? comparison : -comparison;
        });
    }
    
    return result;
});

const formatFecha = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return y && m && d ? `${d}-${m}-${y}` : iso;
};

const abrirModalEditar = (item: CatalogoItem) => {
    selectedItem.value = item;
    showEditModal.value = true;
};

const abrirModalRegistro = () => {
    showRegistroModal.value = true;
};

const cerrarModalEditar = () => {
    showEditModal.value = false;
    selectedItem.value = null;
};

const cerrarModalRegistro = () => {
    showRegistroModal.value = false;
};

const onItemActualizado = () => {
    cargarItems();
    cerrarModalEditar();
};

const onItemCreado = () => {
    cargarItems();
    cerrarModalRegistro();
};

const route = useRoute();
onMounted(async () => {
    await cargarItems();
    const vinculado = items.value.find(i => i.id === Number(route.query.registro));
    if (vinculado) abrirModalEditar(vinculado);
});
</script>

<template>
    <div class="px-4 py-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <!-- Error Message -->
        <div v-if="error" role="alert" class="message-banner message-error mb-6">
            <p>{{ error }}</p>
            <button type="button" @click="cargarItems" class="mt-2 text-sm font-medium underline-offset-2 hover:underline">Reintentar</button>
        </div>

        <!-- Main Card Container -->
        <div class="grid-shell">
            <TablaHerramientas
                v-model:busqueda="searchQuery"
                :tabla="tabla"
                titulo="Catálogo"
                :detalle="detalleImpresion"
                :filtros-activos="categoriaFiltro ? 1 : 0"
                placeholder="Buscar nombre, categoría o código…"
                @limpiar="categoriaFiltro = ''"
            >
                <template #filtros>
                    <div class="filter-fields">
                        <label>Categoría
                            <select v-model="categoriaFiltro">
                                <option value="">Todas</option>
                                <option v-for="categoria in categorias" :key="categoria" :value="categoria">{{ categoria }}</option>
                            </select>
                        </label>
                    </div>
                </template>
                <CompartirAcceso class="tool" tipo="catalogo" nombre="Catálogo" />
                <button type="button" class="tool primary" @click="abrirModalRegistro"><Plus :size="14" /> Nuevo ítem</button>
            </TablaHerramientas>

            <!-- Loading State -->
            <div v-if="loading" role="status" class="state-loading py-16">
                <div class="h-8 w-8 animate-spin rounded-full border-4 border-[var(--card-border)] border-t-[var(--accent-color)] mb-4"></div>
                <p class="text-sm font-medium text-[var(--text-muted)]">Cargando catálogo...</p>
            </div>

            <!-- Table -->
            <div v-else-if="filteredItems.length > 0" class="list-scroll" tabindex="0" aria-label="Listado del catálogo" role="region">
                <table ref="tabla" class="list-table list-pin-first">
                    <thead>
                        <tr>
                            <th class="cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('nombre')">
                                <div class="flex items-center gap-1.5">
                                    Nombre
                                    <ArrowUp v-if="sortColumn === 'nombre' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'nombre' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th class="cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('categoria')">
                                <div class="flex items-center gap-1.5">
                                    Categoría
                                    <ArrowUp v-if="sortColumn === 'categoria' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'categoria' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th>
                                Unidad
                            </th>
                            <th class="num cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('stockActual')">
                                <div class="flex items-center gap-1.5 justify-end">
                                    Stock
                                    <ArrowUp v-if="sortColumn === 'stockActual' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'stockActual' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th class="num cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('precioReferencia')">
                                <div class="flex items-center gap-1.5 justify-end">
                                    Precio Ref.
                                    <ArrowUp v-if="sortColumn === 'precioReferencia' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'precioReferencia' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th class="num cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('precioPromedioPonderado')">
                                <div class="flex items-center gap-1.5 justify-end">
                                    PPM
                                    <ArrowUp v-if="sortColumn === 'precioPromedioPonderado' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'precioPromedioPonderado' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th class="num cursor-pointer hover:text-[var(--text-primary)] transition-colors group select-none" @click="toggleSort('valorTotalStock')">
                                <div class="flex items-center gap-1.5 justify-end">
                                    Valor Total
                                    <ArrowUp v-if="sortColumn === 'valorTotalStock' && sortOrder === 'asc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowDown v-else-if="sortColumn === 'valorTotalStock' && sortOrder === 'desc'" class="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                    <ArrowUpDown v-else class="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
                                </div>
                            </th>
                            <th class="text-center no-print">
                                Acciones
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in filteredItems" :key="item.id">
                            <td>
                                <div class="font-medium text-[var(--text-primary)]">{{ item.nombre }}</div>
                                <div v-if="item.codigoBarras" class="font-mono text-xs text-[var(--text-muted)]">{{ item.codigoBarras }}</div>
                            </td>
                            <td>
                                <span class="px-2.5 py-1 inline-flex text-xs font-semibold rounded-full bg-[var(--accent-color-muted)] text-[var(--accent-color)]">
                                    {{ item.categoria }}
                                </span>
                            </td>
                            <td class="text-[var(--text-muted)]">
                                {{ item.unidadMedidaEstandar }}
                            </td>
                            <td class="num">
                                <span class="font-medium" :class="item.stockActual > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'">
                                    {{ item.stockActual }}
                                </span>
                            </td>
                            <td class="num text-[var(--text-primary)]">
                                ${{ item.precioReferencia.toLocaleString('es-CL') }}
                                <div v-if="item.precioReferenciaFecha" class="text-xs text-[var(--text-muted)]">{{ formatFecha(item.precioReferenciaFecha) }}</div>
                            </td>
                            <td class="num text-[var(--text-muted)]">
                                ${{ item.precioPromedioPonderado.toLocaleString('es-CL') }}
                            </td>
                            <td class="num font-semibold text-[var(--text-primary)]">
                                {{ item.valorTotalStock == null ? '—' : `$${item.valorTotalStock.toLocaleString('es-CL')}` }}
                            </td>
                            <td class="text-center no-print">
                                <button 
                                    @click="abrirModalEditar(item)"
                                    type="button"
                                    class="p-2 text-[var(--text-muted)] hover:text-[var(--accent-color)] hover:bg-[var(--accent-color-muted)] rounded-lg transition-colors inline-flex items-center justify-center"
                                    title="Editar"
                                    :aria-label="`Editar ${item.nombre}`"
                                >
                                    <Pencil class="w-4 h-4" />
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- Empty State -->
            <div v-else role="status" class="state-empty py-16">
                <div class="h-12 w-12 rounded-2xl bg-[var(--surface-muted)] flex items-center justify-center mb-4 border border-[var(--card-border)]">
                    <Search class="h-6 w-6 text-[var(--text-muted)]" />
                </div>
                <h3>No hay resultados</h3>
                <p class="text-sm text-[var(--text-muted)] max-w-sm">No se encontraron ítems en el catálogo que coincidan con tu búsqueda.</p>
            </div>
            
            <footer class="grid-footer">{{ filteredItems.length }} de {{ items.length }} ítems</footer>
        </div>

        <!-- Modals -->
        <ModalEditarCatalogo 
            v-if="showEditModal && selectedItem"
            :item="selectedItem"
            @close="cerrarModalEditar"
            @updated="onItemActualizado"
        />
        
        <ModalRegistroCatalogo 
            v-if="showRegistroModal"
            @close="cerrarModalRegistro"
            @created="onItemCreado"
        />
    </div>
</template>
