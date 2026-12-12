<script setup lang="ts">
import { computed, ref } from 'vue';
import { whatsappUrl } from '../utils/whatsapp';
import type { GuardarValorCampana, MensajeCampana, ValorCampana } from '../types';

export interface DestinatarioMensaje { id: number; nombre: string; telefono?: string | null }

const props = defineProps<{
    dato?: ValorCampana; label: string; telefono?: string | null; readonly?: boolean;
    mensaje: string; columnaVersion: number;
    variables: Record<string, string>;
    /** Con más de un destinatario (varios padrinos), cada uno recibe su propio mensaje con su nombre. */
    destinatarios?: DestinatarioMensaje[];
    /** Muestra solo el mensaje de este destinatario (cuando cada padrino tiene su propia fila). */
    soloDestinatario?: number;
    saveValue: (dato: GuardarValorCampana) => Promise<ValorCampana>;
}>();
const current = computed<MensajeCampana>(() => typeof props.dato?.valor === 'object' && props.dato.valor !== null ? props.dato.valor : { texto: '', enviado: false });
const saving = ref(false);
const error = ref('');
const renderPara = (nombre: string | undefined) => props.mensaje.replace(/\{(nombre|beneficiario|campana|gustos)\}/g, (token, key: string) => {
    const valor = key === 'nombre' ? nombre : props.variables[key];
    if (valor === undefined) return token;
    return key === 'nombre' ? valor.trim().split(/\s+/, 1)[0] ?? '' : valor;
});
const rendered = computed(() => renderPara(props.variables.nombre));
const url = computed(() => whatsappUrl(props.telefono, rendered.value));

const varios = computed(() => (props.destinatarios?.length ?? 0) > 1);
/** A quién ya se le envió. Un mensaje marcado antes de sumar padrinos cuenta como enviado al principal. */
const enviadoA = computed(() => current.value.enviadoA ?? (current.value.enviado && props.destinatarios?.[0] ? [props.destinatarios[0].id] : []));
const mensajes = computed(() => (props.destinatarios ?? []).filter(d => props.soloDestinatario === undefined || d.id === props.soloDestinatario).map(d => {
    const texto = renderPara(d.nombre);
    return { ...d, texto, url: whatsappUrl(d.telefono, texto), enviado: enviadoA.value.includes(d.id) };
}));

async function guardar(valor: MensajeCampana) {
    if (saving.value || props.readonly) return false;
    saving.value = true; error.value = '';
    try {
        await props.saveValue({ valor, version: props.dato?.version ?? 0, columnaVersion: props.columnaVersion });
        return true;
    } catch (e) { error.value = e instanceof Error ? e.message : 'No se pudo guardar.'; return false; }
    finally { saving.value = false; }
}
function valorPara(destinatarioId: number | null, enviado: boolean): MensajeCampana {
    if (!varios.value || destinatarioId === null) return { texto: props.mensaje, enviado };
    const ids = props.destinatarios!.map(d => d.id);
    const lista = enviado ? [...new Set([...enviadoA.value, destinatarioId])] : enviadoA.value.filter(id => id !== destinatarioId);
    const vigentes = lista.filter(id => ids.includes(id));
    return { texto: props.mensaje, enviado: ids.every(id => vigentes.includes(id)), enviadoA: vigentes };
}
const save = (enviado: boolean, destinatarioId: number | null = null) => guardar(valorPara(destinatarioId, enviado));
async function share(destino: string, texto: string, destinatarioId: number | null = null) {
    if (!destino || !texto.trim() || saving.value || props.readonly) return;
    const popup = window.open('about:blank', '_blank');
    if (!popup) { error.value = 'Permite abrir ventanas para compartir por WhatsApp.'; return; }
    popup.opener = null;
    if (await save(true, destinatarioId)) popup.location.href = destino;
    else popup.close();
}
</script>

<template>
    <div class="message-cell">
        <template v-if="varios">
            <div v-for="m in mensajes" :key="m.id" class="recipient">
                <p v-if="soloDestinatario === undefined" class="recipient-name">Para {{ m.nombre }}</p>
                <p class="preview" :aria-label="`${label} · ${m.nombre}`">{{ m.texto || '—' }}</p>
                <div class="controls">
                    <button type="button" class="btn btn-primary" :disabled="readonly || saving || !m.url || !m.texto.trim()" @click="share(m.url, m.texto, m.id)">Compartir</button>
                    <label><input type="checkbox" :checked="m.enviado" :disabled="readonly || saving || (!m.enviado && (!mensaje.trim() || !m.url))" @change="save(($event.target as HTMLInputElement).checked, m.id)" /> Enviado</label>
                    <span v-if="!m.url" class="muted">Sin WhatsApp</span>
                </div>
            </div>
        </template>
        <template v-else>
            <p class="preview" :aria-label="label">{{ rendered || '—' }}</p>
            <div class="controls">
                <button type="button" class="btn btn-primary" :disabled="readonly || saving || !url || !rendered.trim()" @click="share(url, rendered)">Compartir</button>
                <label><input type="checkbox" :checked="current.enviado" :disabled="readonly || saving || (!current.enviado && (!mensaje.trim() || !url))" @change="save(($event.target as HTMLInputElement).checked)" /> Enviado</label>
            </div>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
    </div>
</template>

<style scoped>
.message-cell { min-width: 310px; max-width: 380px; display: grid; gap: .5rem; }
textarea { width: 100%; resize: vertical; min-height: 90px; }
.preview { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 160px; overflow-y: auto; font-weight: normal; }
.recipient { display: grid; gap: .35rem; }
.recipient + .recipient { border-top: 1px dashed var(--card-border); padding-top: .5rem; }
.recipient-name { font-weight: 600; color: var(--text-primary); }
.muted { color: var(--text-muted); font-size: .7rem; }
small { font-size: .68rem; color: var(--text-muted); }
.controls { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.controls button { font-size: .75rem; padding: .4rem .6rem; }
label { display: flex; align-items: center; gap: .35rem; font-size: .75rem; }
input[type=checkbox] { width: 16px; height: 16px; accent-color: var(--accent-color); }
p { font-size: .75rem; } .discard { text-decoration: underline; }
button:disabled { opacity: .5; }
</style>
