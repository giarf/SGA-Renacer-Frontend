<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { Share2 } from 'lucide-vue-next';
import { apiService } from '../api/apiService';
import { esAdmin } from '../auth/accesos';
import type { Acceso, TipoAcceso } from '../types';
import { errorVencimiento, vencimientoAIso, vencimientoALocal } from '../utils/vencimiento';
import AsistenciaDialog from './AsistenciaDialog.vue';

// Botón y diálogo para compartir un evento, una campaña o una sección completa. Solo lo ven los administradores.
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ tipo: TipoAcceso; nombre: string; recursoId?: number | null }>(), { recursoId: null });

const abierto = ref(false);
const cargandoUsuarios = ref(false);
const cargandoLista = ref(false);
const errorUsuarios = ref('');
const errorLista = ref('');
const guardando = ref(false);
const error = ref('');
const aviso = ref('');
const usuarios = ref<{ id: number; nombre: string }[]>([]);
const lista = ref<Acceso[]>([]);
const usuarioId = ref<number | ''>('');
const vence = ref('');
/** Fila con una acción abierta: cambiar el vencimiento o confirmar que se saca a la persona. */
const accion = ref<{ id: number; tipo: 'vencimiento' | 'sacar' } | null>(null);
const nuevoVence = ref('');
const contenido = ref<HTMLElement | null>(null);

const disponibles = computed(() => usuarios.value.filter(u => !lista.value.some(a => a.usuarioId === u.id)));
const hasta = (iso: string | null) => iso
    ? `Hasta el ${new Date(iso).toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' })}`
    : 'Sin vencimiento';
const opcionInicial = computed(() => cargandoUsuarios.value || cargandoLista.value ? 'Cargando…'
    : errorUsuarios.value || errorLista.value ? 'No disponible'
    : disponibles.value.length ? 'Elige a una persona' : 'No quedan miembros por invitar');
const enfocar = async (selector: string) => {
    await nextTick();
    contenido.value?.querySelector<HTMLElement>(selector)?.focus();
};

const textoError = (e: unknown, texto: string) => e instanceof Error ? e.message : texto;

// Los miembros vienen de Authentik y los accesos de la base: si falla uno, el otro se sigue pudiendo usar.
async function cargarUsuarios() {
    cargandoUsuarios.value = true;
    errorUsuarios.value = '';
    try { usuarios.value = await apiService.getUsuariosParaCompartir(); }
    catch (e) { errorUsuarios.value = textoError(e, 'Inténtalo de nuevo.'); }
    finally { cargandoUsuarios.value = false; }
}

async function cargarLista() {
    cargandoLista.value = true;
    errorLista.value = '';
    try { lista.value = await apiService.getAccesos(props.tipo, props.recursoId); }
    catch (e) { lista.value = []; errorLista.value = textoError(e, 'Inténtalo de nuevo.'); }
    finally { cargandoLista.value = false; }
}

function abrir() {
    usuarioId.value = '';
    vence.value = '';
    accion.value = null;
    error.value = '';
    aviso.value = '';
    lista.value = [];
    abierto.value = true;
    void cargarUsuarios();
    void cargarLista();
}

function abrirAccion(acceso: Acceso, tipo: 'vencimiento' | 'sacar') {
    error.value = '';
    aviso.value = '';
    nuevoVence.value = vencimientoALocal(acceso.venceEn);
    accion.value = { id: acceso.id, tipo };
    void enfocar('[data-accion]');
}

function cancelarAccion() {
    accion.value = null;
    void enfocar('[data-lista]');
}

async function ejecutar(operacion: () => Promise<unknown>, mensaje: string) {
    if (guardando.value) return;
    guardando.value = true;
    error.value = '';
    aviso.value = '';
    try {
        await operacion();
        accion.value = null;
        aviso.value = mensaje;
        await cargarLista();
        void enfocar('[data-lista]');
    } catch (e) {
        error.value = textoError(e, 'No se pudo guardar el cambio.');
    } finally {
        guardando.value = false;
    }
}

async function guardar(usuario: number, nombre: string, formulario: EventTarget | null) {
    const campo = (formulario as HTMLFormElement).querySelector('input')!;
    aviso.value = '';
    error.value = errorVencimiento(campo.value, campo.validity.badInput);
    if (error.value) return campo.focus();
    const venceEn = vencimientoAIso(campo.value);
    await ejecutar(
        () => apiService.guardarAcceso({ tipo: props.tipo, recursoId: props.recursoId, usuarioId: usuario, venceEn }),
        `${nombre} tiene acceso. ${hasta(venceEn)}`
    );
}

async function compartir(evento: Event) {
    const usuario = usuarios.value.find(u => u.id === usuarioId.value);
    if (!usuario) return;
    await guardar(usuario.id, usuario.nombre, evento.target);
    if (!error.value) { usuarioId.value = ''; vence.value = ''; }
}

const sacar = (a: Acceso) => ejecutar(() => apiService.quitarAcceso(a.id), `${a.usuarioNombre} ya no tiene acceso.`);
</script>

<template>
    <template v-if="esAdmin">
        <button type="button" v-bind="$attrs" @click="abrir"><Share2 :size="16" aria-hidden="true" /> Compartir</button>
        <AsistenciaDialog :open="abierto" :title="`Compartir ${nombre}`" :busy="guardando" @close="abierto = false">
            <div ref="contenido" class="share-body">
                <p class="hint">Quien invites podrá ver, editar y borrar aquí igual que un administrador, pero no podrá compartirlo con otras personas.</p>
                <p v-if="error" role="alert" class="message-banner message-error">{{ error }}</p>
                <p v-if="aviso" role="status" class="message-banner message-success">{{ aviso }}</p>

                <form class="dialog-form" novalidate @submit.prevent="compartir">
                    <label>Miembro
                        <select v-model="usuarioId" :disabled="cargandoUsuarios || cargandoLista || guardando">
                            <option value="" disabled>{{ opcionInicial }}</option>
                            <option v-for="u in errorLista ? [] : disponibles" :key="u.id" :value="u.id">{{ u.nombre }}</option>
                        </select>
                    </label>
                    <div v-if="errorUsuarios" role="alert" class="message-banner message-error">No se pudo cargar la lista de miembros: {{ errorUsuarios }} <button type="button" class="underline" :disabled="cargandoUsuarios" @click="cargarUsuarios">Volver a cargar</button></div>
                    <label>Vence (opcional)
                        <input v-model="vence" type="datetime-local" max="9999-12-31T23:59" :disabled="guardando" />
                        <span class="hint">Si lo dejas vacío, tendrá acceso hasta que lo saques.</span>
                    </label>
                    <button class="btn btn-primary" :disabled="cargandoLista || guardando || !usuarioId">{{ guardando ? 'Guardando…' : 'Compartir' }}</button>
                </form>

                <section aria-label="Personas con acceso">
                    <h3 data-lista tabindex="-1">Con acceso</h3>
                    <p v-if="cargandoLista && !lista.length" role="status" class="hint">Cargando…</p>
                    <div v-else-if="errorLista" role="alert" class="message-banner message-error">No se pudo cargar quién tiene acceso: {{ errorLista }} <button type="button" class="underline" @click="cargarLista">Volver a cargar</button></div>
                    <p v-else-if="!lista.length" class="hint">Todavía no está compartido con nadie.</p>
                    <ul v-else>
                        <li v-for="a in lista" :key="a.id">
                            <div class="share-person"><strong>{{ a.usuarioNombre }}</strong><span class="hint">{{ hasta(a.venceEn) }}</span></div>
                            <form v-if="accion?.id === a.id && accion.tipo === 'vencimiento'" class="dialog-form" novalidate @submit.prevent="guardar(a.usuarioId, a.usuarioNombre, $event.target)">
                                <label>Nuevo vencimiento
                                    <input v-model="nuevoVence" data-accion type="datetime-local" max="9999-12-31T23:59" :disabled="guardando" />
                                    <span class="hint">Vacío: sin vencimiento.</span>
                                </label>
                                <div class="share-actions">
                                    <button type="button" class="btn btn-secondary" :disabled="guardando" @click="cancelarAccion">Cancelar</button>
                                    <button class="btn btn-primary" :disabled="guardando">Guardar</button>
                                </div>
                            </form>
                            <div v-else-if="accion?.id === a.id" class="share-actions">
                                <span class="hint">Perderá el acceso de inmediato.</span>
                                <button type="button" data-accion class="btn btn-secondary" :disabled="guardando" @click="cancelarAccion">Cancelar</button>
                                <button type="button" class="btn btn-danger" :disabled="guardando" @click="sacar(a)">Sí, sacar</button>
                            </div>
                            <div v-else class="share-actions">
                                <button type="button" class="btn btn-secondary" :disabled="guardando" :aria-label="`Cambiar vencimiento de ${a.usuarioNombre}`" @click="abrirAccion(a, 'vencimiento')">Cambiar vencimiento</button>
                                <button type="button" class="btn btn-secondary" :disabled="guardando" :aria-label="`Sacar a ${a.usuarioNombre}`" @click="abrirAccion(a, 'sacar')">Sacar</button>
                            </div>
                        </li>
                    </ul>
                </section>
            </div>
        </AsistenciaDialog>
    </template>
</template>

<style scoped>
.share-body { display: grid; gap: 1.25rem; font-size: .875rem; white-space: normal; }
.hint { color: var(--text-muted); font-size: .8rem; font-weight: 400; }
h3 { font-weight: 700; margin-bottom: .5rem; }
li { display: grid; gap: .6rem; padding: .75rem 0; border-top: 1px solid var(--card-border); }
.share-person { display: grid; overflow-wrap: anywhere; }
.share-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
@media (max-width: 480px) { .share-actions .btn { flex: 1; } .share-body :is(input, select) { font-size: 1rem; } }
</style>
