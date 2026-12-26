import { computed, onScopeDispose, ref, watch } from 'vue';
import { segundosEnVivo } from '../../utils/tareas';

const ahora = ref(0);
let usos = 0;
let intervalo: ReturnType<typeof setInterval> | undefined;

function usar(cambio: 1 | -1) {
    usos += cambio;
    if (usos && !intervalo) {
        ahora.value = performance.now();
        intervalo = setInterval(() => { ahora.value = performance.now(); }, 1000);
    } else if (!usos) {
        clearInterval(intervalo);
        intervalo = undefined;
    }
}

/** Segundos que avanzan solos. Todos comparten un intervalo, que solo existe mientras algo corre. */
export function useSegundos(fuente: () => { segundos: number; activos: number; recibidaEn: number }) {
    const corre = computed(() => fuente().activos > 0);
    watch(corre, (valor, anterior) => {
        if (valor) usar(1);
        else if (anterior) usar(-1);
    }, { immediate: true });
    onScopeDispose(() => { if (corre.value) usar(-1); });
    return computed(() => {
        const { segundos, activos, recibidaEn } = fuente();
        return activos ? segundosEnVivo(segundos, activos, recibidaEn, ahora.value) : segundos;
    });
}
