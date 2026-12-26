<script setup lang="ts">
import { Timer } from 'lucide-vue-next';
import { formatearDuracion, formatearReloj } from '../../utils/tareas';
import type { TareaRecibida } from './opciones';
import { useSegundos } from './useSegundos';

const props = defineProps<{ tarea: TareaRecibida }>();
const segundos = useSegundos(() => ({
    segundos: props.tarea.tiempoSegundos, activos: props.tarea.temporizadoresActivos, recibidaEn: props.tarea.recibidaEn
}));
</script>

<template>
    <span v-if="tarea.temporizadoresActivos || tarea.tiempoSegundos" class="ficha tabular" :class="{ corre: tarea.temporizadoresActivos }"
        :title="tarea.miTemporizadorActivo ? 'Tu temporizador está corriendo' : tarea.temporizadoresActivos ? 'Hay un temporizador corriendo' : 'Tiempo acumulado'">
        <span v-if="tarea.temporizadoresActivos" class="punto" aria-hidden="true" />
        <Timer v-else :size="13" aria-hidden="true" />
        <span class="sr-only">{{ tarea.temporizadoresActivos ? 'Temporizador corriendo: ' : 'Tiempo acumulado: ' }}</span>
        {{ tarea.temporizadoresActivos ? formatearReloj(segundos) : formatearDuracion(segundos) }}
    </span>
</template>

<style scoped src="./ficha.css"></style>
<style scoped>
.ficha.corre { border-color: var(--color-success); color: var(--color-success); font-weight: 700; }
.punto { width: .5rem; height: .5rem; border-radius: 999px; background: currentColor; animation: latido 1.6s ease-in-out infinite; }
@keyframes latido { 50% { opacity: .35; } }
</style>
