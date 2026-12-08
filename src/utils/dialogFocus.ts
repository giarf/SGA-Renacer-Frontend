import type { Directive } from 'vue';

type DialogFocusState = {
    previous: HTMLElement | null;
    onKeydown: (event: KeyboardEvent) => void;
    onEscape?: () => void;
};

const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

const states = new WeakMap<HTMLElement, DialogFocusState>();

const focusables = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(node => node.offsetParent !== null || node === document.activeElement);

/**
 * Modal focus management: moves focus into the dialog, keeps Tab inside it,
 * closes on Escape (when a handler is given) and restores focus on unmount.
 * Usage: <div role="dialog" aria-modal="true" v-dialog-focus="() => emit('close')">
 */
export const vDialogFocus: Directive<HTMLElement, (() => void) | undefined> = {
    mounted(el, binding) {
        const state: DialogFocusState = {
            previous: document.activeElement instanceof HTMLElement ? document.activeElement : null,
            onEscape: binding.value,
            onKeydown: event => {
                if (event.key === 'Escape' && state.onEscape) {
                    event.stopPropagation();
                    state.onEscape();
                    return;
                }
                if (event.key !== 'Tab') return;
                const items = focusables(el);
                if (!items.length) {
                    event.preventDefault();
                    el.focus();
                    return;
                }
                const first = items[0]!;
                const last = items[items.length - 1]!;
                if (event.shiftKey && (document.activeElement === first || document.activeElement === el)) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        states.set(el, state);
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.addEventListener('keydown', state.onKeydown);
        requestAnimationFrame(() => {
            if (el.contains(document.activeElement)) return;
            const preferred = el.querySelector<HTMLElement>('[autofocus]') ?? focusables(el).find(node => !node.matches('[aria-label^="Cerrar"]'));
            (preferred ?? el).focus();
        });
    },
    updated(el, binding) {
        const state = states.get(el);
        if (state) state.onEscape = binding.value;
    },
    unmounted(el) {
        const state = states.get(el);
        if (!state) return;
        el.removeEventListener('keydown', state.onKeydown);
        states.delete(el);
        if (state.previous?.isConnected) state.previous.focus();
    }
};
