<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import type { Cuenta, CuentaPayload, CuentaMovimientosResponse } from '../types';
import { apiService } from '../api/apiService';
import { Plus, Pencil } from 'lucide-vue-next';
import CompartirAcceso from '../components/CompartirAcceso.vue';
import TablaHerramientas from '../components/TablaHerramientas.vue';
import { matchesSearch } from '../utils/search';

const cuentas = ref<Cuenta[]>([]);
const loading = ref(true);
const selectedCuenta = ref<Cuenta | null>(null);
const movimientos = ref<CuentaMovimientosResponse | null>(null);
const movimientosLoading = ref(false);
const editingId = ref<number | null>(null);
const form = ref<CuentaPayload>({
    nombre: ''
});
const message = ref<{ type: 'success' | 'error'; text: string } | null>(null);

const currency = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0
});

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'short'
});

const parseApiDate = (value: string): Date | null => {
    if (!value) return null;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]) - 1;
        const day = Number(match[3]);
        return new Date(year, month, day);
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** La API omite los saldos si no pudo comprobar el acceso: son desconocidos, no cero. */
const saldosDesconocidos = computed(() => cuentas.value.some(cuenta => cuenta.saldoActual == null));
const formatSaldo = (saldo: number | null) => saldo == null ? '—' : currency.format(saldo);
const totalSaldo = computed(() =>
    saldosDesconocidos.value ? null : cuentas.value.reduce((sum, cuenta) => sum + (cuenta.saldoActual ?? 0), 0)
);

const cuentasCount = computed(() => cuentas.value.length);
const busqueda = ref('');
const tabla = ref<HTMLTableElement | null>(null);
const cuentasVisibles = computed(() => cuentas.value.filter(cuenta => matchesSearch(busqueda.value, cuenta.nombre)));

const showToast = (type: 'success' | 'error', text: string) => {
    message.value = { type, text };
    setTimeout(() => {
        if (message.value?.text === text) {
            message.value = null;
        }
    }, 4000);
};

const loadCuentas = async () => {
    loading.value = true;
    try {
        const data = await apiService.getCuentas();
        cuentas.value = data;
        if (data.length === 0) {
            selectedCuenta.value = null;
            movimientos.value = null;
            return;
        }
        if (selectedCuenta.value) {
            const stillExists = data.find(c => c.id === selectedCuenta.value?.id);
            if (stillExists) {
                await selectCuenta(stillExists);
                return;
            }
        }
        await selectCuenta(data[0]!);
    } catch (e: any) {
        showToast('error', e.message || 'No se pudieron cargar las cuentas.');
    } finally {
        loading.value = false;
    }
};

const selectCuenta = async (cuenta: Cuenta) => {
    selectedCuenta.value = cuenta;
    movimientosLoading.value = true;
    try {
        movimientos.value = await apiService.getCuentaMovimientos(cuenta.id);
    } catch (e: any) {
        movimientos.value = null;
        showToast('error', e.message || 'No se pudieron obtener los movimientos.');
    } finally {
        movimientosLoading.value = false;
    }
};

const openForm = (cuenta?: Cuenta) => {
    if (cuenta) {
        editingId.value = cuenta.id;
        form.value = {
            id: cuenta.id,
            nombre: cuenta.nombre
        };
    } else {
        editingId.value = null;
        form.value = {
            nombre: ''
        };
    }
};

const resetForm = () => {
    editingId.value = null;
    form.value = {
        nombre: ''
    };
};

const saveCuenta = async () => {
    if (!form.value.nombre.trim()) {
        showToast('error', 'El nombre de la cuenta es obligatorio.');
        return;
    }

    const payload: CuentaPayload = {
        nombre: form.value.nombre.trim()
    };

    try {
        if (editingId.value) {
            await apiService.actualizarCuenta(editingId.value, payload);
            showToast('success', 'Cuenta actualizada correctamente.');
        } else {
            await apiService.crearCuenta(payload);
            showToast('success', 'Cuenta creada correctamente.');
        }
        resetForm();
        await loadCuentas();
    } catch (e: any) {
        showToast('error', e.message || 'No se pudo guardar la cuenta.');
    }
};

const topMovimientos = computed(() => {
    if (!movimientos.value) return { ingresos: [], egresos: [] };
    return {
        ingresos: movimientos.value.ingresos.slice(0, 5),
        egresos: movimientos.value.egresos.slice(0, 5)
    };
});

const movimientoDescripcion = (mov: { anotaciones?: string; descripcion?: string; tipoTransaccion?: string }) => {
    return mov.anotaciones || mov.descripcion || mov.tipoTransaccion || 'Movimiento';
};

const movimientoMonto = (mov: { montoTotal: number; monto?: number }) => {
    return mov.montoTotal ?? mov.monto ?? 0;
};

const movimientoFecha = (mov: { fecha: string }) => {
    const parsed = parseApiDate(mov.fecha);
    if (!parsed) return mov.fecha;
    return dateFormatter.format(parsed);
};

const route = useRoute();
onMounted(async () => {
    await loadCuentas();
    const vinculada = cuentas.value.find(c => c.id === Number(route.query.registro));
    if (vinculada) await selectCuenta(vinculada);
});
</script>

<template>
    <div class="px-4 sm:px-6 lg:px-8 py-4 space-y-4">
        <div class="page-toolbar items-end">
            <section class="flex flex-wrap gap-x-10 gap-y-3 px-1">
                <div>
                    <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Saldo total</p>
                    <p class="text-3xl font-bold text-[var(--text-primary)]">{{ formatSaldo(totalSaldo) }}</p>
                    <button v-if="saldosDesconocidos" type="button" class="text-sm underline text-[var(--accent-color)]" :disabled="loading" @click="loadCuentas">{{ loading ? 'Cargando…' : 'No se pudieron cargar los saldos. Recargar' }}</button>
                </div>
                <div>
                    <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Cuentas activas</p>
                    <p class="text-3xl font-bold text-[var(--text-primary)]">{{ cuentasCount }}</p>
                </div>
            </section>
            <div class="flex flex-wrap gap-2">
                <CompartirAcceso class="btn btn-secondary" tipo="cuentas" nombre="Cuentas" />
                <button
                    class="btn btn-secondary"
                    :disabled="!selectedCuenta"
                    @click="selectedCuenta && openForm(selectedCuenta)"
                >
                    <Pencil class="w-4 h-4" /> Editar
                </button>
                <button
                    class="btn btn-primary"
                    @click="resetForm()"
                >
                    <Plus class="w-4 h-4" /> Nueva cuenta
                </button>
            </div>
        </div>

        <div v-if="message" :class="['message-banner', message.type === 'success' ? 'message-success' : 'message-error']">
            {{ message.text }}
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <section class="xl:col-span-2 grid-shell self-start">
                <h3 class="sr-only">Cuentas configuradas</h3>
                <TablaHerramientas v-model:busqueda="busqueda" :tabla="tabla" titulo="Cuentas y fondos" :detalle="`${cuentasVisibles.length} de ${cuentas.length} cuentas`" placeholder="Buscar cuenta…">
                    <span v-if="loading" class="tool" role="status">Cargando…</span>
                </TablaHerramientas>
                <div class="list-scroll" tabindex="0" aria-label="Listado de cuentas" role="region">
                    <table ref="tabla" class="list-table list-pin-first">
                        <thead>
                            <tr>
                                <th scope="col">Nombre</th>
                                <th scope="col" class="num">Saldo actual</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="cuenta in cuentasVisibles"
                                :key="cuenta.id"
                                tabindex="0"
                                @click="selectCuenta(cuenta)"
                                @keydown.enter.prevent="selectCuenta(cuenta)"
                                class="cursor-pointer"
                                :class="{ 'is-selected': selectedCuenta?.id === cuenta.id }"
                            >
                                <td class="whitespace-nowrap">
                                    <div class="text-sm font-semibold text-[var(--text-primary)]">{{ cuenta.nombre }}</div>
                                </td>
                                <td class="num whitespace-nowrap text-sm font-bold text-[var(--text-primary)]">
                                    {{ formatSaldo(cuenta.saldoActual) }}
                                </td>
                            </tr>
                            <tr v-if="!loading && cuentasVisibles.length === 0" role="status">
                                <td colspan="2">
                                    {{ cuentas.length ? 'No hay cuentas que coincidan con la búsqueda.' : 'No hay cuentas registradas aún.' }}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <aside class="surface-card self-start overflow-hidden">
                <div class="form-section">
                    <h4 class="form-section-title">Detalle</h4>
                    <div v-if="selectedCuenta" class="space-y-3">
                        <div>
                            <p class="text-sm text-[var(--text-muted)]">Nombre</p>
                            <p class="text-lg font-semibold text-[var(--text-primary)]">{{ selectedCuenta.nombre }}</p>
                        </div>
                        <div>
                            <p class="text-sm text-[var(--text-muted)]">Saldo disponible</p>
                            <p class="text-2xl font-bold text-[var(--text-primary)]">{{ formatSaldo(selectedCuenta.saldoActual) }}</p>
                        </div>
                    </div>
                    <div v-else class="text-sm text-[var(--text-muted)]">
                        Selecciona una cuenta.
                    </div>
                </div>

                <div v-if="selectedCuenta" class="form-section">
                    <div class="flex items-center justify-between mb-3">
                        <h4 class="form-section-title !mb-0">Movimientos recientes</h4>
                        <span v-if="movimientosLoading" class="text-xs text-[var(--text-muted)]" role="status">Actualizando...</span>
                    </div>
                    <div v-if="selectedCuenta && movimientos">
                        <div class="grid grid-cols-1 gap-4">
                            <div>
                                <p class="text-xs uppercase tracking-wide text-[var(--color-success)] font-semibold mb-2">Ingresos</p>
                                <ul class="space-y-2">
                                    <li v-for="mov in topMovimientos.ingresos" :key="`ing-${mov.id}`" class="flex justify-between items-start gap-3 text-sm">
                                        <div>
                                            <p class="text-[var(--text-primary)]">{{ movimientoDescripcion(mov) }}</p>
                                            <p class="text-xs text-[var(--text-muted)]">{{ movimientoFecha(mov) }} · {{ mov.tipoTransaccion || 'Ingreso' }}</p>
                                        </div>
                                        <span class="num font-semibold text-[var(--color-success)] whitespace-nowrap">{{ currency.format(movimientoMonto(mov)) }}</span>
                                    </li>
                                    <li v-if="topMovimientos.ingresos.length === 0" class="text-[var(--text-muted)] text-sm">Sin registros</li>
                                </ul>
                            </div>
                            <div>
                                <p class="text-xs uppercase tracking-wide text-[var(--color-destructive)] font-semibold mb-2">Egresos</p>
                                <ul class="space-y-2">
                                    <li v-for="mov in topMovimientos.egresos" :key="`egr-${mov.id}`" class="flex justify-between items-start gap-3 text-sm">
                                        <div>
                                            <p class="text-[var(--text-primary)]">{{ movimientoDescripcion(mov) }}</p>
                                            <p class="text-xs text-[var(--text-muted)]">{{ movimientoFecha(mov) }} · {{ mov.tipoTransaccion || 'Egreso' }}</p>
                                        </div>
                                        <span class="num font-semibold text-[var(--color-destructive)] whitespace-nowrap">-{{ currency.format(movimientoMonto(mov)) }}</span>
                                    </li>
                                    <li v-if="topMovimientos.egresos.length === 0" class="text-[var(--text-muted)] text-sm">Sin registros</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="form-section">
                    <div class="flex items-center justify-between mb-3">
                        <h4 class="form-section-title !mb-0">
                            {{ editingId ? 'Editar cuenta' : 'Nueva cuenta' }}
                        </h4>
                        <button
                            type="button"
                            class="text-sm text-[var(--accent-color)] hover:text-[var(--accent-color-hover)]"
                            @click="resetForm"
                        >
                            {{ editingId ? 'Cancelar edición' : 'Limpiar' }}
                        </button>
                    </div>
                    <form class="space-y-4" @submit.prevent="saveCuenta">
                        <div>
                            <label for="cuenta-nombre" class="block mb-1">Nombre</label>
                            <input
                                id="cuenta-nombre"
                                v-model="form.nombre"
                                type="text"
                                required
                                placeholder="Caja chica, Banco Estado, etc."
                            />
                        </div>
                        <div class="flex justify-end">
                            <button type="submit" class="btn btn-primary">
                                {{ editingId ? 'Guardar cambios' : 'Crear cuenta' }}
                            </button>
                        </div>
                    </form>
                </div>
            </aside>
        </div>
    </div>
</template>
