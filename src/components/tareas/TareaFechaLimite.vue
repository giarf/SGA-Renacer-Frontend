<script setup lang="ts">
import { computed } from 'vue';
import { CalendarDays } from 'lucide-vue-next';
import { formatearDia, situacionFechaLimite } from '../../utils/tareas';

const props = defineProps<{ fecha: string; cerrada: boolean }>();
const situacion = computed(() => props.cerrada ? 'proxima' : situacionFechaLimite(props.fecha));
</script>

<template>
    <span class="ficha" :data-situacion="situacion">
        <CalendarDays :size="13" aria-hidden="true" />
        <span class="sr-only">Fecha límite: </span>
        {{ situacion === 'vencida' ? `Venció ${formatearDia(fecha)}` : situacion === 'hoy' ? 'Vence hoy' : formatearDia(fecha) }}
    </span>
</template>

<style scoped src="./ficha.css"></style>
<style scoped>
.ficha[data-situacion="vencida"] {
    border-color: transparent; background: color-mix(in srgb, var(--color-destructive) 12%, transparent);
    color: var(--color-destructive); font-weight: 700;
}
.ficha[data-situacion="hoy"] { border-color: var(--color-warning); color: var(--color-warning); font-weight: 700; }
</style>
