import { nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue';

/** Menú flotante: posición, cierre y teclado. La plantilla marca sus elementos con ref="boton" y ref="menu". */
export function useMenu(alAbrir?: () => void) {
    const boton = useTemplateRef<HTMLButtonElement>('boton');
    const menu = useTemplateRef<HTMLElement>('menu');
    const abierto = ref(false);
    const posicion = ref({});

    const opciones = () => Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);

    function ubicar() {
        if (!boton.value || !menu.value) return;
        const ancla = boton.value.getBoundingClientRect();
        const { offsetWidth, offsetHeight } = menu.value;
        const cabeAbajo = ancla.bottom + offsetHeight + 8 < window.innerHeight;
        posicion.value = {
            left: `${Math.max(8, Math.min(ancla.right - offsetWidth, window.innerWidth - offsetWidth - 8))}px`,
            top: `${cabeAbajo ? ancla.bottom + 4 : Math.max(8, ancla.top - offsetHeight - 4)}px`
        };
    }

    async function alternar() {
        if (abierto.value) return cerrar();
        abierto.value = true;
        document.addEventListener('pointerdown', cerrarFuera, true);
        window.addEventListener('scroll', alDesplazar, true);
        window.addEventListener('resize', cerrar);
        alAbrir?.();
        await nextTick();
        ubicar();
        (menu.value?.querySelector<HTMLElement>('input') ?? opciones()[0])?.focus({ preventScroll: true });
    }

    function cerrar() {
        abierto.value = false;
        document.removeEventListener('pointerdown', cerrarFuera, true);
        window.removeEventListener('scroll', alDesplazar, true);
        window.removeEventListener('resize', cerrar);
    }

    const fuera = (evento: Event) => !menu.value?.contains(evento.target as Node);
    function alDesplazar(evento: Event) { if (fuera(evento)) cerrar(); }
    function cerrarFuera(evento: Event) { if (fuera(evento) && !boton.value?.contains(evento.target as Node)) cerrar(); }

    function teclado(evento: KeyboardEvent) {
        const items = opciones();
        const actual = items.indexOf(document.activeElement as HTMLButtonElement);
        const escribiendo = document.activeElement instanceof HTMLInputElement;
        const destino = {
            ArrowDown: (actual + 1) % items.length, ArrowUp: (Math.max(actual, 0) - 1 + items.length) % items.length,
            ...(escribiendo ? {} : { Home: 0, End: items.length - 1 })
        }[evento.key];
        if (destino !== undefined) {
            evento.preventDefault();
            items[destino]?.focus();
        } else if (evento.key === 'Escape' || evento.key === 'Tab') {
            evento.preventDefault();
            cerrar();
            boton.value?.focus();
        }
    }

    function elegir(accion: () => void) {
        cerrar();
        boton.value?.focus();
        accion();
    }

    onBeforeUnmount(cerrar);
    return { abierto, posicion, alternar, ubicar, teclado, elegir };
}
