<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { X } from 'lucide-vue-next';
import { apiService } from '../../api/apiService';
import type { DestinoTarea, NuevoResponsable, PrioridadTarea, ResponsableTarea, Tarea, TipoVinculoTarea } from '../../types';
import { vDialogFocus } from '../../utils/dialogFocus';
import { mensajeError, PRIORIDADES, responsablesPara } from './opciones';

const props = defineProps<{ tipos: TipoVinculoTarea[]; errorTipos: string; responsables: ResponsableTarea[]; errorResponsables: string }>();
const emit = defineEmits<{ creada: [tarea: Tarea] }>();
/** El componente queda montado al cerrar el diálogo, así no se pierde lo escrito. */
const abierto = defineModel<boolean>({ required: true });

const vacia = () => ({
    descripcion: '', responsable: null as NuevoResponsable, prioridad: 'sin_prioridad' as PrioridadTarea, fechaLimite: '',
    tipo: '', texto: '', destinoId: null as number | null
});
const form = reactive(vacia());
const destinos = ref<DestinoTarea[]>([]);
const buscando = ref(false);
const errorDestino = ref('');
const error = ref('');
const guardando = ref(false);
const dialogo = ref<HTMLElement | null>(null);

// El botón de envío pierde el foco al deshabilitarse, y sin él Escape y Tab dejan de funcionar aquí.
watch(guardando, () => {
    if (!dialogo.value?.contains(document.activeElement)) dialogo.value?.focus({ preventScroll: true });
}, { flush: 'post' });

watch([() => form.tipo, () => form.texto], ([tipo, texto], _, onCleanup) => {
    const abort = new AbortController();
    form.destinoId = null;
    destinos.value = [];
    errorDestino.value = '';
    buscando.value = Boolean(tipo);
    if (!tipo) return;
    const timer = setTimeout(async () => {
        try {
            const resultados = await apiService.buscarDestinosTarea(tipo, texto.trim(), abort.signal);
            if (!abort.signal.aborted) destinos.value = resultados;
        } catch (e) {
            if (!abort.signal.aborted) errorDestino.value = mensajeError(e);
        } finally {
            if (!abort.signal.aborted) buscando.value = false;
        }
    }, 250);
    onCleanup(() => { clearTimeout(timer); abort.abort(); });
});

watch(() => form.tipo, tipo => {
    form.texto = '';
    if (typeof form.responsable === 'number' && !responsablesPara(props.responsables, props.tipos, tipo).some(r => r.id === form.responsable)) form.responsable = null;
});

async function crear() {
    if (guardando.value || !form.descripcion.trim() || (form.tipo && form.destinoId === null)) return;
    guardando.value = true;
    error.value = '';
    try {
        const tarea = await apiService.crearTarea({
            descripcion: form.descripcion.trim(), responsable: form.responsable, prioridad: form.prioridad, fechaLimite: form.fechaLimite || null,
            vinculo: form.tipo && form.destinoId !== null ? { tipo: form.tipo, id: form.destinoId } : null
        });
        Object.assign(form, vacia());
        abierto.value = false;
        emit('creada', tarea);
    } catch (e) {
        error.value = mensajeError(e);
    } finally {
        guardando.value = false;
    }
}
</script>

<template>
    <Teleport to="body">
        <div v-if="abierto" class="fondo" @click.self="abierto = false">
            <section ref="dialogo" v-dialog-focus="() => { abierto = false }" class="dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-nueva-tarea">
                <header>
                    <h2 id="titulo-nueva-tarea">Nueva tarea</h2>
                    <button type="button" class="icon-button" aria-label="Cerrar" @click="abierto = false"><X :size="18" aria-hidden="true" /></button>
                </header>
                <form class="dialog-form" @submit.prevent="crear">
                    <label>Descripción
                        <textarea v-model="form.descripcion" autofocus required maxlength="2000" rows="4" placeholder="¿Qué hay que hacer?" aria-describedby="ayuda-nueva-tarea" />
                    </label>
                    <p id="ayuda-nueva-tarea" class="field-help">Describe la acción; corrige los datos personales en la ficha del registro.</p>
                    <div class="grid gap-3 sm:grid-cols-2">
                        <label>Responsable
                            <select v-model="form.responsable">
                                <option :value="null">Yo</option>
                                <option value="nadie">Sin responsable</option>
                                <option v-for="r in responsablesPara(responsables, tipos, form.tipo)" :key="r.id" :value="r.id">{{ r.nombre }}</option>
                            </select>
                        </label>
                        <label>Prioridad
                            <select v-model="form.prioridad">
                                <option v-for="p in PRIORIDADES" :key="p.id" :value="p.id">{{ p.nombre }}</option>
                            </select>
                        </label>
                        <label>Fecha límite<input v-model="form.fechaLimite" type="date" max="9999-12-31" /></label>
                        <label>Vincular a
                            <select v-model="form.tipo">
                                <option value="">Sin vínculo</option>
                                <option v-for="t in tipos" :key="t.tipo" :value="t.tipo">{{ t.etiqueta }}</option>
                            </select>
                        </label>
                        <template v-if="form.tipo">
                            <label>Buscar registro<input v-model="form.texto" type="search" maxlength="150" placeholder="Nombre o ID" /></label>
                            <label>Elige un resultado
                                <select v-model="form.destinoId" :disabled="buscando || !destinos.length">
                                    <option :value="null">{{ buscando ? 'Buscando…' : destinos.length ? 'Selecciona un registro' : 'Sin resultados' }}</option>
                                    <option v-for="d in destinos" :key="d.id" :value="d.id">#{{ d.id }} · {{ d.nombre }}</option>
                                </select>
                            </label>
                        </template>
                    </div>
                    <p v-if="errorResponsables" class="field-help">No se cargaron otros responsables: {{ errorResponsables }}</p>
                    <p v-if="errorTipos" class="field-help">No se cargaron los tipos de registro: {{ errorTipos }}</p>
                    <p v-if="errorDestino" class="message-banner message-error" role="alert">{{ errorDestino }}</p>
                    <p v-if="error" class="message-banner message-error" role="alert">{{ error }}</p>
                    <div class="flex justify-end gap-2">
                        <button type="button" class="btn-secondary" @click="abierto = false">Cancelar</button>
                        <button type="submit" class="btn-primary" :disabled="guardando || !form.descripcion.trim() || Boolean(form.tipo && form.destinoId === null)">
                            {{ guardando ? 'Creando…' : 'Crear tarea' }}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.fondo { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 1rem; background: rgba(0, 0, 0, .5); }
.dialogo {
    width: min(38rem, 100%); max-height: calc(100dvh - 2rem); overflow-y: auto; padding: 1rem 1.25rem 1.25rem;
    border: 1px solid var(--card-border); border-radius: var(--radius-lg); background: var(--bg-card); color: var(--text-primary); box-shadow: var(--shadow-overlay);
}
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: .75rem; }
h2 { font-size: 1.1rem; font-weight: 700; }
.dialogo :is(input, select, textarea) { font-weight: 400; }
.field-help { margin-top: -.6rem; }
</style>
