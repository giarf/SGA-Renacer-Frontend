<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { authService } from '../auth/authService';

const groups = computed(() => authService.groups.join(', ') || 'Sin grupos informados');
const route = useRoute();
const router = useRouter();
/** Sección que no se pudo abrir porque falló la consulta de accesos, no por falta de permiso. */
const reintentar = computed(() => typeof route.query.reintentar === 'string' ? route.query.reintentar : '');
const comprobando = ref(false);

async function volverAComprobar() {
    comprobando.value = true;
    try { await router.push(reintentar.value); }
    finally { comprobando.value = false; }
}
</script>

<template>
    <main class="min-h-screen grid place-items-center bg-[var(--bg-base)] px-4 text-[var(--text-primary)]">
        <section v-if="reintentar" class="surface-card w-full max-w-lg p-8 text-center">
            <h1 class="text-3xl font-bold">No pudimos comprobar tu acceso</h1>
            <p class="mt-3 text-sm text-[var(--text-muted)]" role="status">{{ comprobando ? 'Comprobando…' : 'Hubo un problema al consultar lo que tienes compartido. Revisa tu conexión y vuelve a intentar.' }}</p>
            <div class="mt-7 flex flex-wrap justify-center gap-3">
                <RouterLink to="/donaciones" class="btn-secondary">Ir a operación diaria</RouterLink>
                <button type="button" class="btn-primary" :disabled="comprobando" @click="volverAComprobar">Volver a intentar</button>
            </div>
        </section>
        <section v-else class="surface-card w-full max-w-lg p-8 text-center">
            <p class="text-xs uppercase tracking-[0.35em] text-[var(--text-muted)]">Acceso restringido</p>
            <h1 class="mt-3 text-3xl font-bold">No tienes permisos para esta sección</h1>
            <p class="mt-3 text-sm text-[var(--text-muted)]">Tus grupos actuales: {{ groups }}</p>
            <p class="mt-3 text-sm text-[var(--text-muted)]">Entidades, Familias, Catálogo y Cuentas requieren que un administrador las comparta contigo. Si ya tenías acceso, puede haber vencido.</p>
            <RouterLink to="/donaciones" class="btn-primary mt-7 justify-center">Ir a operación diaria</RouterLink>
        </section>
    </main>
</template>
