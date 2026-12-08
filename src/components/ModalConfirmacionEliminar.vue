<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ShieldAlert, X } from 'lucide-vue-next';
import { vDialogFocus } from '../utils/dialogFocus';

const props = defineProps<{
    isOpen: boolean;
    entidadNombre: string;
    entidadTipo?: 'PersonaNatural' | 'Institucion';
    isDeleting?: boolean;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'confirm'): void;
}>();

const confirmacionInput = ref('');
const canConfirm = computed(() => confirmacionInput.value.trim().toUpperCase() === 'ELIMINAR');
const inputRef = ref<HTMLInputElement | null>(null);

watch(
    () => props.isOpen,
    newVal => {
        if (newVal) {
            confirmacionInput.value = '';
            requestAnimationFrame(() => inputRef.value?.focus());
        }
    }
);

const closeIfIdle = () => {
    if (!props.isDeleting) emit('close');
};

const handleConfirm = () => {
    if (canConfirm.value) {
        emit('confirm');
    }
};
</script>

<template>
    <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center px-4 py-6 bg-black/50 backdrop-blur-sm">
        <div
            class="relative w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--card-border)] bg-[var(--bg-card)] p-6 text-[var(--text-primary)] shadow-[var(--shadow-overlay)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-eliminar-titulo"
            v-dialog-focus="closeIfIdle"
        >
            <button
                type="button"
                class="icon-button absolute top-3 right-3 border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Cerrar"
                @click="$emit('close')"
                :disabled="isDeleting"
            >
                <X class="h-4 w-4" aria-hidden="true" />
            </button>

            <div class="flex items-center gap-3 mb-5">
                <div class="w-12 h-12 rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-destructive)_14%,var(--bg-card))] text-[var(--color-destructive)] flex items-center justify-center">
                    <ShieldAlert class="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                    <p class="eyebrow !text-[var(--color-destructive)]">Confirmación</p>
                    <h3 id="modal-eliminar-titulo" class="text-xl font-bold text-[var(--text-primary)]">
                        Eliminar {{ props.entidadTipo === 'Institucion' ? 'institución' : 'persona' }}
                    </h3>
                </div>
            </div>

            <p id="modal-eliminar-ayuda" class="text-sm text-[var(--text-muted)] mb-4">
                Esta acción eliminará definitivamente a
                <strong class="text-[var(--text-primary)]">{{ entidadNombre || 'esta entidad' }}</strong>. Para continuar, escribe
                <span class="font-black text-[var(--color-destructive)]">ELIMINAR</span>.
            </p>

            <div class="mb-6 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-destructive)_35%,var(--card-border))] bg-[color-mix(in_srgb,var(--color-destructive)_8%,var(--bg-card))] p-4">
                <input
                    ref="inputRef"
                    type="text"
                    v-model="confirmacionInput"
                    aria-label="Escribe ELIMINAR para confirmar"
                    aria-describedby="modal-eliminar-ayuda"
                    class="w-full text-center text-lg font-bold tracking-[0.6em] uppercase"
                    placeholder="ELIMINAR"
                    :disabled="isDeleting"
                />
            </div>

            <div class="flex flex-col sm:flex-row justify-end gap-3">
                <button
                    type="button"
                    class="btn btn-secondary w-full sm:w-auto"
                    @click="$emit('close')"
                    :disabled="isDeleting"
                >
                    Cancelar
                </button>
                <button
                    type="button"
                    class="btn btn-danger w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
                    :disabled="!canConfirm || isDeleting"
                    :aria-busy="isDeleting ? 'true' : undefined"
                    @click="handleConfirm"
                >
                    <ShieldAlert class="w-4 h-4" aria-hidden="true" />
                    {{ isDeleting ? 'Eliminando...' : 'Sí, eliminar' }}
                </button>
            </div>
        </div>
    </div>
</template>
