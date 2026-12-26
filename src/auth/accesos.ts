import { computed, reactive, ref, watch } from 'vue';
import { apiService } from '../api/apiService';
import type { SeccionCompartida } from '../types';
import { authService, hasAnyGroup } from './authService';
import { ADMIN_GROUPS } from './permissions';

export const esAdmin = computed(() => hasAnyGroup(ADMIN_GROUPS));

/** Lo que un administrador compartió con el miembro actual. Solo decide qué se muestra; los permisos los aplica el backend. */
export const accesos = reactive({
    secciones: [] as SeccionCompartida[],
    eventos: [] as number[],
    campanas: [] as number[]
});

/** La última consulta falló: no se concede nada, pero tampoco se sabe si falta el permiso. */
export const accesosSinComprobar = ref(false);

export const puedeVerSeccion = (seccion: SeccionCompartida) => esAdmin.value || accesos.secciones.includes(seccion);

let pendiente: Promise<boolean> | null = null;

const limpiar = () => Object.assign(accesos, { secciones: [], eventos: [], campanas: [] });

const consultar = async () => {
    const sub = authService.state.user?.profile.sub;
    try {
        const { secciones, eventos, campanas } = await apiService.getMisAccesos();
        if (authService.state.user?.profile.sub !== sub) return false;
        Object.assign(accesos, { secciones, eventos, campanas });
        accesosSinComprobar.value = false;
        return true;
    } catch {
        // Sin respuesta no se concede ninguna sección; la operación diaria no depende de esto.
        if (authService.state.user?.profile.sub === sub) { limpiar(); accesosSinComprobar.value = true; }
        return false;
    }
};

/** Actualiza los accesos; las llamadas simultáneas comparten una consulta. Devuelve false si no se pudo consultar. */
export const cargarAccesos = (): Promise<boolean> => {
    if (!authService.state.user || esAdmin.value) return Promise.resolve(true);
    if (!pendiente) {
        const consulta = consultar().finally(() => { if (pendiente === consulta) pendiente = null; });
        pendiente = consulta;
    }
    return pendiente;
};

// Al salir o cambiar de usuario no queda nada de la sesión anterior.
watch(() => authService.state.user?.profile.sub, () => { pendiente = null; limpiar(); accesosSinComprobar.value = false; }, { flush: 'sync' });
