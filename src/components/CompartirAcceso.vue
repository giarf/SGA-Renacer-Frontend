<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { Share2 } from 'lucide-vue-next';
import { apiService } from '../api/apiService';
import { esAdmin } from '../auth/accesos';
import type { Acceso, TipoAcceso } from '../types';
import { vencimientoAIso, vencimientoALocal } from '../utils/vencimiento';
import AsistenciaDialog from './AsistenciaDialog.vue';

// Botón y diálogo para compartir un evento, una campaña o una sección completa. Solo lo ven los administradores.
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ tipo: TipoAcceso; nombre: string; recursoId?: number | null }>(), { recursoId: null });

const abierto = ref(false);
const cargando = ref(false);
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
const enfocar = async (selector: string) => {
    await nextTick();
    contenido.value?.querySelector<HTMLElement>(selector)?.focus();
};

async function cargar() {
    cargando.value = true;
    error.value = '';
    try {
        [usuarios.value, lista.value] = await Promise.all([apiService.getUsuariosParaCompartir(), apiService.getAccesos(props.tipo, props.recursoId)]);
    } catch (e) {
        error.value = e instanceof Error ? e.message : 'No se pudo cargar con quién está compartido.';
    } finally {
        cargando.value = false;
    }
}

function abrir() {
    usuarioId.value = '';
    vence.value = '';
    accion.value = null;
    aviso.value = '';
    lista.value = [];
    abierto.value = true;
    void cargar();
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
        await cargar();
        void enfocar('[data-lista]');
    } catch (e) {
        error.value = e instanceof Error ? e.message : 'No se pudo guardar el cambio.';
    } finally {
        guardando.value = false;
    }
}

async function guardar(usuario: number, nombre: string, local: string) {
    const venceEn = vencimientoAIso(local);
    if (venceEn && new Date(venceEn) <= new Date()) {
        aviso.value = '';
        error.value = 'El vencimiento debe ser una fecha y hora futura.';
        return;
    }
    await ejecutar(
        () => apiService.guardarAcceso({ tipo: props.tipo, recursoId: props.recursoId, usuarioId: usuario, venceEn }),
        `${nombre} tiene acceso. ${hasta(venceEn)}`
    );
}

async function compartir() {
    const usuario = usuarios.value.find(u => u.id === usuarioId.value);
    if (!usuario) return;
    await guardar(usuario.id, usuario.nombre, vence.value);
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

                <form class="dialog-form" @submit.prevent="compartir">
                    <label>Miembro
                        <select v-model="usuarioId" :disabled="cargando || guardando">
                            <option value="" disabled>{{ cargando ? 'Cargando…' : disponibles.length ? 'Elige a una persona' : 'No quedan miembros por invitar' }}</option>
                            <option v-for="u in disponibles" :key="u.id" :value="u.id">{{ u.nombre }}</option>
                        </select>
                    </label>
                    <label>Vence (opcional)
                        <input v-model="vence" type="datetime-local" :disabled="guardando" />
                        <span class="hint">Si lo dejas vacío, tendrá acceso hasta que lo saques.</span>
                    </label>
                    <button class="btn btn-primary" :disabled="cargando || guardando || !usuarioId">{{ guardando ? 'Guardando…' : 'Compartir' }}</button>
                </form>

                <section aria-label="Personas con acceso">
                    <h3 data-lista tabindex="-1">Con acceso</h3>
                    <p v-if="cargando && !lista.length" role="status" class="hint">Cargando…</p>
                    <button v-else-if="error && !lista.length" type="button" class="btn btn-secondary" :disabled="guardando" @click="cargar">Volver a cargar</button>
                    <p v-else-if="!lista.length" class="hint">Todavía no está compartido con nadie.</p>
                    <ul v-else>
                        <li v-for="a in lista" :key="a.id">
                            <div class="share-person"><strong>{{ a.usuarioNombre }}</strong><span class="hint">{{ hasta(a.venceEn) }}</span></div>
                            <form v-if="accion?.id === a.id && accion.tipo === 'vencimiento'" class="dialog-form" @submit.prevent="guardar(a.usuarioId, a.usuarioNombre, nuevoVence)">
                                <label>Nuevo vencimiento
                                    <input v-model="nuevoVence" data-accion type="datetime-local" :disabled="guardando" />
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
