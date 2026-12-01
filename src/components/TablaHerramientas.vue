<script setup lang="ts">
import { computed, ref } from 'vue';
import { ListFilter, Printer, Search } from 'lucide-vue-next';
import { imprimirTabla } from '../utils/imprimirTabla';

const busqueda = defineModel<string>('busqueda');
const props = withDefaults(defineProps<{
    tabla: HTMLTableElement | null;
    titulo: string;
    detalle?: string;
    filtrosActivos?: number;
    placeholder?: string;
}>(), { detalle: '', filtrosActivos: 0, placeholder: 'Buscar…' });
defineEmits<{ limpiar: [] }>();

const abierto = ref(false);
const textoFiltro = computed(() => props.filtrosActivos ? `${props.filtrosActivos} ${props.filtrosActivos === 1 ? 'filtro' : 'filtros'}` : 'Filtrar');

function imprimir() {
    if (!props.tabla) return;
    const fecha = new Date().toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
    const termino = busqueda.value?.trim();
    imprimirTabla(props.tabla, props.titulo, [props.detalle, termino && `Búsqueda: "${termino}"`, `Impreso el ${fecha}`].filter(Boolean).join(' · '));
}
</script>

<template>
    <div class="grid-toolbar">
        <div class="toolbar-group">
            <div v-if="$slots.filtros" class="filter-anchor" @keydown.esc="abierto = false">
                <button type="button" class="tool" :class="{ active: filtrosActivos }" :aria-expanded="abierto" @click="abierto = !abierto"><ListFilter :size="14" /> {{ textoFiltro }}</button>
                <template v-if="abierto">
                    <div class="popover-backdrop" @click="abierto = false" />
                    <div class="filter-popover" role="dialog" aria-label="Filtros">
                        <slot name="filtros" />
                        <button v-if="filtrosActivos" type="button" class="clear-filters" @click="$emit('limpiar')">Quitar todos los filtros</button>
                    </div>
                </template>
            </div>
            <slot />
            <button type="button" class="tool" :disabled="!tabla" title="Imprime solo las filas visibles" @click="imprimir"><Printer :size="14" /> Imprimir</button>
        </div>
        <label v-if="busqueda !== undefined" class="grid-search"><Search :size="14" /><input v-model="busqueda" type="search" :placeholder="placeholder" :aria-label="placeholder" /></label>
    </div>
</template>
