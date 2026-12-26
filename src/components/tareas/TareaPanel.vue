<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowUpRight, Play, Square, Trash2, X } from 'lucide-vue-next';
import { ApiError, apiService } from '../../api/apiService';
import type { DetalleTarea, EdicionTarea, EstadoTarea, EventoTarea, NuevoResponsable, Tarea, TiempoTarea, TipoVinculoTarea } from '../../types';
import { vDialogFocus } from '../../utils/dialogFocus';
import { formatearDuracion, formatearReloj } from '../../utils/tareas';
import { ESTADOS, etiquetaTipo, fechaHora, mensajeError, NOMBRE_ESTADO, PRIORIDADES, recibir, type EnSerie, type TareaRecibida } from './opciones';
import TareaFechaLimite from './TareaFechaLimite.vue';
import TareaPrioridad from './TareaPrioridad.vue';
import TareaResponsable from './TareaResponsable.vue';
import { useSegundos } from './useSegundos';

const props = defineProps<{ id: number; tipos: TipoVinculoTarea[]; enSerie: EnSerie }>();
const emit = defineEmits<{ cerrar: []; cambio: []; eliminada: [] }>();
const router = useRouter();

const ACCIONES: Record<EventoTarea['accion'], string> = {
    ...NOMBRE_ESTADO, creada: 'Creación', asignada: 'Reasignación', desasignada: 'Sin responsable', editada: 'Edición', lista_para_verificar: 'Marcada para verificar'
};

const detalle = ref<TareaRecibida<DetalleTarea> | null>(null);
const error = ref('');
const aviso = ref('');
const ocupado = ref(false);
const eliminando = ref(false);
const descartando = ref(false);
const guardada = ref<EdicionTarea>({ descripcion: '', prioridad: 'sin_prioridad', fechaLimite: null });
const borrador = reactive({ ...guardada.value });
const campos = ['descripcion', 'prioridad', 'fechaLimite'] as const;
const editado = computed(() => campos.some(c => (borrador[c] || null) !== (guardada.value[c] || null)));

const segundos = useSegundos(() => ({
    segundos: detalle.value?.tiempoSegundos ?? 0, activos: detalle.value?.temporizadoresActivos ?? 0, recibidaEn: detalle.value?.recibidaEn ?? 0
}));
const transcurridos = computed(() => detalle.value?.temporizadoresActivos
    ? (segundos.value - detalle.value.tiempoSegundos) / detalle.value.temporizadoresActivos : 0);
const segundosDe = (tiempo: TiempoTarea) => tiempo.segundos + (tiempo.fin ? 0 : transcurridos.value);
const tiemposPorPersona = computed(() => {
    const grupos = new Map<string, TiempoTarea[]>();
    for (const tiempo of detalle.value?.tiempos ?? []) grupos.set(tiempo.usuarioNombre, [...grupos.get(tiempo.usuarioNombre) ?? [], tiempo]);
    return [...grupos].map(([nombre, registros]) => ({ nombre, registros }));
});

async function traer() {
    const datos = recibir(await apiService.getTarea(props.id));
    // Lo que la persona ya cambió se conserva; el resto toma el valor nuevo.
    const nueva: EdicionTarea = { descripcion: datos.descripcion, prioridad: datos.prioridad, fechaLimite: datos.fechaLimite };
    const cambios = Object.fromEntries(campos.filter(c => !datos.puedeEditar || (borrador[c] || null) === (guardada.value[c] || null)).map(c => [c, nueva[c]]));
    Object.assign(borrador, cambios);
    guardada.value = nueva;
    detalle.value = datos;
}

async function cargar() {
    error.value = '';
    try { await props.enSerie(traer); }
    catch (e) { error.value = mensajeError(e); }
}
watch(() => props.id, cargar, { immediate: true });

async function modificar(accion: (tarea: Tarea) => Promise<Tarea>, texto: string) {
    if (ocupado.value || !detalle.value) return false;
    const tarea = detalle.value;
    ocupado.value = true;
    error.value = '';
    aviso.value = '';
    try {
        await props.enSerie(() => accion(tarea));
        aviso.value = texto;
        emit('cambio');
        await cargar();
        return true;
    } catch (e) {
        const mensaje = mensajeError(e);
        if (e instanceof ApiError && e.status === 409) {
            emit('cambio');
            await cargar();
        }
        error.value = mensaje;
        return false;
    } finally {
        ocupado.value = false;
    }
}

async function guardar() {
    if (!borrador.descripcion.trim() || !editado.value) return;
    const datos = { descripcion: borrador.descripcion.trim(), prioridad: borrador.prioridad, fechaLimite: borrador.fechaLimite || null };
    await modificar(async tarea => {
        const respuesta = await apiService.editarTarea(tarea, datos);
        guardada.value = datos;
        Object.assign(borrador, datos);
        return respuesta;
    }, 'Cambios guardados.');
}

const cambiarEstado = (estado: EstadoTarea) => modificar(tarea => apiService.moverTarea(tarea, estado), `Estado: ${NOMBRE_ESTADO[estado]}.`);

const asignar = (responsable: NuevoResponsable) => modificar(tarea => apiService.asignarTarea(tarea, responsable), 'Responsable actualizado.');

async function eliminar() {
    if (ocupado.value) return;
    ocupado.value = true;
    error.value = '';
    try {
        await props.enSerie(() => apiService.eliminarTarea(props.id));
        emit('eliminada');
    } catch (e) {
        error.value = mensajeError(e);
        eliminando.value = false;
    } finally {
        ocupado.value = false;
    }
}

const alternarTemporizador = () => detalle.value?.miTemporizadorActivo
    ? modificar(tarea => apiService.detenerTemporizadorTarea(tarea.id), 'Temporizador detenido.')
    : modificar(tarea => apiService.iniciarTemporizadorTarea(tarea.id), 'Temporizador iniciado.');

let alDescartar = () => {};
function salir(accion: () => void) {
    if (!editado.value) return accion();
    alDescartar = accion;
    descartando.value = true;
}

// Un botón que se deshabilita o desaparece pierde el foco, y sin él Escape y Tab dejan de funcionar aquí.
const panel = ref<HTMLElement | null>(null);
watch([ocupado, descartando, eliminando], () => {
    if (!panel.value?.contains(document.activeElement)) panel.value?.focus({ preventScroll: true });
}, { flush: 'post' });

const cerrar = () => salir(() => emit('cerrar'));

const abrirRegistro = () => salir(async () => {
    error.value = '';
    try { await router.push((await apiService.getDestinoTarea(props.id)).ruta); }
    catch (e) { error.value = mensajeError(e); }
});
</script>

<template>
    <Teleport to="body">
        <div class="fondo" @click.self="cerrar">
            <section ref="panel" v-dialog-focus="cerrar" class="panel" role="dialog" aria-modal="true" :aria-label="`Tarea #${id}`" :aria-busy="ocupado">
                <header>
                    <h2>Tarea <span class="mono-data">#{{ id }}</span></h2>
                    <span v-if="detalle" class="pill">{{ NOMBRE_ESTADO[detalle.estado] }}</span>
                    <button type="button" class="icon-button ml-auto" aria-label="Cerrar" @click="cerrar"><X :size="18" aria-hidden="true" /></button>
                </header>

                <div v-if="descartando" class="message-banner message-error mx-4 mt-3" role="alert">
                    <p>Tienes cambios sin guardar.</p>
                    <div class="mt-2 flex flex-wrap gap-2">
                        <button type="button" class="btn-secondary btn-sm" @click="descartando = false">Seguir editando</button>
                        <button type="button" class="btn-danger btn btn-sm" @click="descartando = false; alDescartar()">Descartar cambios</button>
                    </div>
                </div>
                <p v-if="error" class="message-banner message-error mx-4 mt-3" role="alert">{{ error }}</p>
                <p v-if="aviso" class="message-banner message-success mx-4 mt-3" role="status">{{ aviso }}</p>

                <div v-if="!detalle" class="p-4">
                    <p v-if="!error" role="status">Cargando detalle…</p>
                    <button v-else type="button" class="btn-secondary" @click="cargar">Reintentar</button>
                </div>
                <div v-else class="cuerpo">
                    <form v-if="detalle.puedeEditar" class="dialog-form" @submit.prevent="guardar">
                        <label>Descripción<textarea v-model="borrador.descripcion" required maxlength="2000" rows="5" /></label>
                        <div class="grid grid-cols-2 gap-3">
                            <label>Prioridad
                                <select v-model="borrador.prioridad">
                                    <option v-for="p in PRIORIDADES" :key="p.id" :value="p.id">{{ p.nombre }}</option>
                                </select>
                            </label>
                            <label>Fecha límite<input v-model="borrador.fechaLimite" type="date" max="9999-12-31" /></label>
                        </div>
                        <button v-if="editado" type="submit" class="btn-primary justify-self-start" :disabled="ocupado || !borrador.descripcion.trim()">Guardar cambios</button>
                    </form>
                    <div v-else class="space-y-2">
                        <p class="whitespace-pre-line break-words">{{ detalle.descripcion }}</p>
                        <div class="flex flex-wrap gap-1.5">
                            <TareaPrioridad :prioridad="detalle.prioridad" />
                            <TareaFechaLimite v-if="detalle.fechaLimite" :fecha="detalle.fechaLimite" :cerrada="detalle.estado === 'cerrada'" />
                        </div>
                    </div>

                    <section v-if="detalle.estadosDisponibles.length">
                        <h3>Mover a</h3>
                        <div class="flex flex-wrap gap-2">
                            <template v-for="e in ESTADOS" :key="e.id">
                                <button v-if="detalle.estadosDisponibles.includes(e.id)" type="button" class="btn-secondary btn-sm" :disabled="ocupado" @click="cambiarEstado(e.id)">
                                    <component :is="e.icono" :size="15" aria-hidden="true" /> {{ e.nombre }}
                                </button>
                            </template>
                        </div>
                    </section>

                    <section>
                        <h3>Responsable</h3>
                        <TareaResponsable :tarea="detalle" :tipos="tipos" :ocupada="ocupado" con-nombre @asignar="asignar" />
                    </section>

                    <section v-if="detalle.vinculo">
                        <h3>Registro vinculado</h3>
                        <button type="button" class="btn-secondary btn-sm" @click="abrirRegistro">
                            <ArrowUpRight :size="15" aria-hidden="true" /> Abrir {{ etiquetaTipo(tipos, detalle.vinculo.tipo) }} #{{ detalle.vinculo.id }}
                        </button>
                    </section>

                    <section>
                        <h3>Tiempo</h3>
                        <div class="flex flex-wrap items-center gap-3">
                            <span class="reloj" :class="{ corre: detalle.temporizadoresActivos }" role="timer" aria-label="Tiempo total">{{ formatearReloj(segundos) }}</span>
                            <button v-if="detalle.puedeTemporizar" type="button" class="btn-sm" :class="detalle.miTemporizadorActivo ? 'btn-secondary' : 'btn-primary'"
                                :disabled="ocupado" @click="alternarTemporizador">
                                <component :is="detalle.miTemporizadorActivo ? Square : Play" :size="14" aria-hidden="true" />
                                {{ detalle.miTemporizadorActivo ? 'Detener' : 'Iniciar' }}
                            </button>
                        </div>
                        <ul v-if="tiemposPorPersona.length" class="tiempos">
                            <li v-for="persona in tiemposPorPersona" :key="persona.nombre">
                                <p class="linea font-semibold"><span>{{ persona.nombre }}</span><span class="tabular">{{ formatearDuracion(persona.registros.reduce((total, r) => total + segundosDe(r), 0)) }}</span></p>
                                <ul>
                                    <li v-for="(r, i) in persona.registros" :key="i" class="linea">
                                        <span>{{ fechaHora(r.inicio) }}</span>
                                        <span class="tabular" :class="{ corre: !r.fin }">{{ r.fin ? formatearDuracion(r.segundos) : `${formatearReloj(segundosDe(r))} · en marcha` }}</span>
                                    </li>
                                </ul>
                            </li>
                        </ul>
                        <p v-else class="field-help">Todavía no hay tiempo registrado.</p>
                    </section>

                    <section>
                        <h3>Historial</h3>
                        <ol class="historial">
                            <li v-for="(evento, i) in detalle.historial" :key="i"><strong>{{ ACCIONES[evento.accion] ?? evento.accion }}</strong> · {{ evento.actorNombre }} · {{ fechaHora(evento.fecha) }}</li>
                        </ol>
                    </section>

                    <section v-if="detalle.puedeEliminar">
                        <button v-if="!eliminando" type="button" class="btn-ghost btn-sm eliminar" :disabled="ocupado" @click="eliminando = true"><Trash2 :size="15" aria-hidden="true" /> Eliminar tarea</button>
                        <div v-else class="message-banner message-error" role="alert">
                            <p>¿Eliminar esta tarea para siempre? También se borran su historial y su tiempo registrado.</p>
                            <div class="mt-2 flex flex-wrap gap-2">
                                <button type="button" class="btn-secondary btn-sm" :disabled="ocupado" @click="eliminando = false">Cancelar</button>
                                <button type="button" class="btn-danger btn btn-sm" :disabled="ocupado" @click="eliminar">Sí, eliminar</button>
                            </div>
                        </div>
                    </section>
                </div>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.fondo { position: fixed; inset: 0; z-index: 1000; display: flex; justify-content: flex-end; background: rgba(0, 0, 0, .4); }
.panel {
    width: min(30rem, 100%); height: 100%; overflow-y: auto; overscroll-behavior: contain; border-left: 1px solid var(--card-border);
    background: var(--bg-card); color: var(--text-primary); box-shadow: var(--shadow-overlay); animation: entrar var(--motion-base) ease-out;
}
@keyframes entrar { from { transform: translateX(1.5rem); opacity: 0; } }
@media (max-width: 640px) { .panel { width: 100%; border: 0; } }
header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: .6rem; padding: .7rem 1rem; border-bottom: 1px solid var(--card-border); background: var(--bg-card); }
h2 { font-size: 1.05rem; font-weight: 700; }
h3 { margin-bottom: .45rem; color: var(--text-muted); font-size: .8rem; font-weight: 600; }
.cuerpo { display: grid; gap: 1.1rem; padding: 1rem; font-size: .875rem; }
.cuerpo :is(input, select, textarea) { font-weight: 400; }
.cuerpo > section { min-width: 0; padding-top: 1rem; border-top: 1px solid var(--card-border); }
.reloj { font-family: var(--font-data); font-size: 1.5rem; font-variant-numeric: tabular-nums; }
.corre { color: var(--color-success); }
.tiempos { display: grid; gap: .7rem; margin-top: .75rem; }
.tiempos ul { color: var(--text-muted); font-size: .8rem; }
.linea { display: flex; justify-content: space-between; gap: .75rem; }
.eliminar { color: var(--color-destructive); }
.historial { display: grid; gap: .3rem; color: var(--text-muted); font-size: .8rem; }
</style>
