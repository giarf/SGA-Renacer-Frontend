<script setup lang="ts">
import { Printer } from 'lucide-vue-next';
import { imprimirTabla } from '../utils/imprimirTabla';

const props = withDefaults(defineProps<{
    tabla: HTMLTableElement | null;
    titulo: string;
    detalle?: string;
}>(), { detalle: '' });

function imprimir() {
    if (!props.tabla) return;
    const fecha = new Date().toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
    imprimirTabla(props.tabla, props.titulo, [props.detalle, `Impreso el ${fecha}`].filter(Boolean).join(' · '));
}
</script>

<template>
    <button type="button" class="tool" :disabled="!tabla" title="Imprimir esta tabla" @click="imprimir"><Printer :size="14" /> Imprimir</button>
</template>
