<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { apiService } from '../api/apiService';
import type { EgresoRecurso, IngresoDetalleResponse } from '../types';

const route = useRoute();
const ingreso = ref<IngresoDetalleResponse | null>(null);
const egreso = ref<EgresoRecurso | null>(null);
const error = ref('');
const id = computed(() => Number(route.params.id));
const moneda = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
const campos = computed(() => {
    const entrada = ingreso.value;
    const salida = egreso.value;
    return [
        ['Tipo', entrada?.ingreso.tipoTransaccion ?? salida?.tipoEgreso],
        ['Fecha', entrada?.ingreso.fecha ?? salida?.fecha],
        ['Estado', entrada?.ingreso.estado ?? salida?.estado],
        ['Monto', entrada?.ingreso.montoTotal ?? salida?.montoTotal],
        ['Entidad de origen', entrada?.ingreso.origenEntidadId],
        ['Entidad de destino', salida?.destinoEntidadId],
        ['Responsable interno', entrada?.ingreso.responsableInternoId ?? salida?.responsableInternoId],
        ['Propósito', entrada?.donacion?.propositoEspecifico ?? salida?.propositoEspecifico],
        ['Proyecto', entrada?.subvencion?.nombreProyecto],
        ['Documento', entrada?.compra?.numeroFacturaBoleta],
        ['Cuenta', entrada?.pecuniario?.cuentaDestinoId ?? entrada?.compra?.cuentaOrigenId ?? salida?.egresoPecuniario?.cuentaOrigenId],
        ['Anotaciones', entrada?.ingreso.anotaciones ?? salida?.anotaciones]
    ].filter(([, valor]) => valor != null && valor !== '');
});
const items = computed(() => ingreso.value?.detalles ?? egreso.value?.detalleEgresoRecurso ?? []);

watch(() => [route.params.tipo, id.value] as const, async ([tipo, registro], _, onCleanup) => {
    let vigente = true;
    onCleanup(() => { vigente = false; });
    ingreso.value = null;
    egreso.value = null;
    error.value = '';
    try {
        if (tipo === 'ingreso') {
            const resultado = await apiService.getIngresoById(registro);
            if (vigente) ingreso.value = resultado;
        } else {
            const resultado = await apiService.getEgresoById(registro);
            if (vigente) egreso.value = resultado;
        }
    } catch (e) {
        if (vigente) error.value = e instanceof Error ? e.message : 'No se pudo abrir el movimiento.';
    }
}, { immediate: true });
</script>

<template>
    <div class="form-page space-y-4">
        <RouterLink to="/tareas" class="btn-secondary inline-flex px-3 py-2">Volver a Tareas</RouterLink>
        <section class="surface-card space-y-4 p-5">
            <h2 class="text-xl font-semibold">{{ route.params.tipo === 'ingreso' ? 'Ingreso' : 'Egreso' }} #{{ id }}</h2>
            <p v-if="error" class="message-banner message-error" role="alert">{{ error }}</p>
            <p v-else-if="!ingreso && !egreso" role="status">Cargando movimiento…</p>
            <template v-else>
                <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div v-for="[etiqueta, valor] in campos" :key="etiqueta">
                        <dt class="text-sm text-[var(--text-muted)]">{{ etiqueta }}</dt>
                        <dd class="whitespace-pre-line break-words font-semibold">{{ etiqueta === 'Monto' ? moneda.format(Number(valor)) : valor }}</dd>
                    </div>
                </dl>
                <div v-if="items.length" class="list-scroll">
                    <table class="list-table">
                        <caption class="pb-2 text-left font-semibold">Ítems del movimiento</caption>
                        <thead><tr><th scope="col">Ítem de catálogo</th><th scope="col">Cantidad</th></tr></thead>
                        <tbody><tr v-for="(item, i) in items" :key="i"><td>#{{ item.itemCatalogoId }}</td><td>{{ item.cantidad }}</td></tr></tbody>
                    </table>
                </div>
            </template>
        </section>
    </div>
</template>
