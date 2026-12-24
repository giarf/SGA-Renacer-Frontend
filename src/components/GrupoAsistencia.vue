<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AsistenciaDialog from './AsistenciaDialog.vue';
import { apiService } from '../api/apiService';
import { cargarGrupoAsistencia, type PersonaGrupo } from '../utils/grupoAsistencia';
import type { FamiliaDePersona } from '../types';
const props = withDefaults(defineProps<{
    persona: { id: number; nombreCompleto: string }; presentes: Set<number>; busy: boolean; saveError?: string;
    titulo?: string; descripcion?: string; etiquetaPresente?: string;
}>(), {
    titulo: '¿Quiénes vinieron?',
    descripcion: 'Selecciona a quienes llegaron. Cada persona tendrá su propia asistencia.',
    etiquetaPresente: 'Ya presente'
});
const emit = defineEmits<{ close: []; agregar: [personas: PersonaGrupo[]] }>();
interface Seccion { id: string; titulo: string; personas: PersonaGrupo[] }
const grupo = ref<PersonaGrupo[]>([]);
const familias = ref<FamiliaDePersona[]>([]);
const seleccion = ref<number[]>([]);
const loading = ref(false);
const loadingFamilias = ref(false);
const error = ref('');
const errorFamilias = ref('');
let sequence = 0;
let familiasSequence = 0;
const seccionesFamilia = computed<Seccion[]>(() => familias.value.map(f => ({
    id: `familia-${f.id}`, titulo: f.nombreFamilia || 'Familia sin nombre',
    personas: f.integrantes.map(i => ({
        id: i.personaId, nombreCompleto: i.nombreCompleto, porConfirmar: false,
        motivos: [...(i.personaId === props.persona.id ? ['Persona buscada'] : []), ...(i.rolFamiliar ? [i.rolFamiliar] : [])]
    }))
})));
const columnas = computed(() => [
    { id: 'apoderados', titulo: 'Apoderados y niños', loading: loading.value, error: error.value, reintentar: cargar, vacio: '',
        secciones: grupo.value.length ? [{ id: 'grupo', titulo: '', personas: grupo.value }] : [] as Seccion[] },
    { id: 'familias', titulo: 'Familia', loading: loadingFamilias.value, error: errorFamilias.value, reintentar: cargarFamilias,
        vacio: 'Todavía no pertenece a ninguna familia.', secciones: seccionesFamilia.value }
]);
/** Una misma persona puede estar en ambas columnas: se marca en las dos y se agrega una sola vez. */
const elegidos = computed(() => {
    const personas = new Map<number, PersonaGrupo>();
    for (const p of [...grupo.value, ...seccionesFamilia.value.flatMap(s => s.personas)])
        if (seleccion.value.includes(p.id) && !props.presentes.has(p.id) && !personas.has(p.id)) personas.set(p.id, p);
    return [...personas.values()];
});
const disponibles = (s: Seccion) => s.personas.filter(p => !props.presentes.has(p.id)).map(p => p.id);
const todosMarcados = (s: Seccion) => disponibles(s).every(id => seleccion.value.includes(id));
function alternarTodos(s: Seccion) {
    const ids = disponibles(s);
    seleccion.value = todosMarcados(s) ? seleccion.value.filter(id => !ids.includes(id)) : [...new Set([...seleccion.value, ...ids])];
}
async function cargar() {
    const version = ++sequence;
    loading.value = true; error.value = ''; grupo.value = [];
    try {
        const data = await cargarGrupoAsistencia(props.persona.id, props.persona.nombreCompleto, apiService);
        if (version === sequence) grupo.value = data;
    } catch (e) { if (version === sequence) error.value = e instanceof Error ? e.message : 'No se pudo cargar el grupo.'; }
    finally { if (version === sequence) loading.value = false; }
}
async function cargarFamilias() {
    const version = ++familiasSequence;
    loadingFamilias.value = true; errorFamilias.value = ''; familias.value = [];
    try {
        const data = await apiService.getFamiliasDePersona(props.persona.id);
        if (version === familiasSequence) familias.value = data;
    } catch (e) { if (version === familiasSequence) errorFamilias.value = e instanceof Error ? e.message : 'No se pudieron cargar las familias.'; }
    finally { if (version === familiasSequence) loadingFamilias.value = false; }
}
watch(() => props.persona.id, id => {
    seleccion.value = props.presentes.has(id) ? [] : [id];
    void cargar(); void cargarFamilias();
}, { immediate: true });
onBeforeUnmount(() => { sequence++; familiasSequence++; });
</script>
<template>
    <AsistenciaDialog :open="true" :title="titulo" :busy="busy" wide @close="emit('close')">
        <div class="space-y-4">
            <p class="text-sm text-[var(--text-muted)]">{{ descripcion }}</p>
            <p v-if="saveError" role="alert" class="field-error">{{ saveError }}</p>
            <div class="grid gap-5 md:grid-cols-2 max-h-[55vh] overflow-y-auto">
                <section v-for="columna in columnas" :key="columna.id" class="min-w-0 space-y-2" :aria-labelledby="`grupo-${columna.id}`">
                    <h3 :id="`grupo-${columna.id}`" class="font-bold">{{ columna.titulo }}</h3>
                    <p v-if="columna.loading" role="status" class="text-sm text-[var(--text-muted)]">Cargando…</p>
                    <div v-else-if="columna.error" role="alert" class="message-banner message-error space-y-2"><p>{{ columna.error }}</p><button type="button" class="btn btn-secondary" @click="columna.reintentar">Reintentar</button></div>
                    <p v-else-if="!columna.secciones.length" class="text-sm text-[var(--text-muted)]">{{ columna.vacio }}</p>
                    <div v-for="s in columna.secciones" :key="s.id" class="space-y-2">
                        <div class="flex items-baseline justify-between gap-3 text-sm">
                            <span class="text-[var(--text-muted)]">{{ s.titulo }}</span>
                            <button v-if="disponibles(s).length > 1" type="button" class="shrink-0 underline text-[var(--accent-color)]" :disabled="busy" @click="alternarTodos(s)">{{ todosMarcados(s) ? 'Quitar todos' : 'Marcar todos' }}</button>
                        </div>
                        <label v-for="p in s.personas" :key="p.id" class="flex items-start gap-3 rounded-xl border border-[var(--card-border)] p-3">
                            <input v-model="seleccion" type="checkbox" :value="p.id" :disabled="busy || presentes.has(p.id)" class="mt-1" />
                            <span class="min-w-0"><strong class="block">{{ p.nombreCompleto }}</strong><span v-for="motivo in p.motivos" :key="motivo" class="block text-sm text-[var(--text-muted)]">{{ motivo }}</span><span v-if="p.porConfirmar" class="block text-sm text-[var(--color-warning)]">Vínculo por confirmar</span><span v-if="presentes.has(p.id)" class="block text-sm font-medium">{{ etiquetaPresente }}</span></span>
                        </label>
                    </div>
                </section>
            </div>
            <div class="flex justify-end gap-3 flex-wrap"><button type="button" class="btn btn-secondary" :disabled="busy" @click="emit('close')">Cerrar</button><button type="button" class="btn btn-primary" :disabled="busy || !elegidos.length" @click="emit('agregar', elegidos)">{{ busy ? 'Registrando…' : `Agregar ${elegidos.length} seleccionados` }}</button></div>
        </div>
    </AsistenciaDialog>
</template>
