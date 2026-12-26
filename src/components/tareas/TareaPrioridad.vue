<script setup lang="ts">
import { AlertTriangle, Minus, SignalHigh, SignalLow, SignalMedium } from 'lucide-vue-next';
import type { PrioridadTarea } from '../../types';
import { NOMBRE_PRIORIDAD } from './opciones';

defineProps<{ prioridad: PrioridadTarea }>();
const iconos = { urgente: AlertTriangle, alta: SignalHigh, media: SignalMedium, baja: SignalLow, sin_prioridad: Minus };
</script>

<template>
    <span class="ficha" :data-prioridad="prioridad">
        <component :is="iconos[prioridad]" :size="13" aria-hidden="true" />
        <span class="sr-only">Prioridad: </span>{{ NOMBRE_PRIORIDAD[prioridad] }}
    </span>
</template>

<style scoped src="./ficha.css"></style>
<style scoped>
.ficha[data-prioridad="urgente"] { color: var(--color-destructive); border-color: currentColor; }
.ficha[data-prioridad="alta"] svg { color: var(--color-cta); }
.ficha[data-prioridad="media"] svg { color: var(--color-warning); }
.ficha[data-prioridad="baja"] svg { color: var(--accent-color); }
</style>
