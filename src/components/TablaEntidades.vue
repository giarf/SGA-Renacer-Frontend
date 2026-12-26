<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { EntidadResumen } from '../types';
import { apiService } from '../api/apiService';
import ModalEditar from './ModalEditar.vue';

const entidades = ref<EntidadResumen[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const filtroTipo = ref<string>(''); // '' | 'PERSONA' | 'INSTITUCION'
const selectedEntidad = ref<EntidadResumen | null>(null);
const isModalOpen = ref(false);

const fetchEntidades = async () => {
    loading.value = true;
    error.value = null;
    try {
        entidades.value = await apiService.getEntidades(filtroTipo.value || undefined);
    } catch (e: any) {
        error.value = 'Error al cargar las entidades';
    } finally {
        loading.value = false;
    }
};

let edicion = 0;
// El listado trae solo la identificación: se edita sobre la ficha completa, porque guardar la reemplaza.
const handleEdit = async (entidad: EntidadResumen) => {
    const actual = ++edicion;
    try {
        const ficha = await (entidad.tipoEntidad === 'Institucion' ? apiService.getInstitucion(entidad.id) : apiService.getPersona(entidad.id));
        if (actual !== edicion) return;
        selectedEntidad.value = ficha;
        isModalOpen.value = true;
    } catch (e: any) {
        if (actual === edicion) alert('No se pudo abrir la ficha: ' + (e.message || 'inténtalo de nuevo.'));
    }
};

const handleSave = async (updatedData: any) => {
    try {
        await apiService.actualizarEntidad(updatedData.id, updatedData);
        // Refresh the list to get updated data from server
        await fetchEntidades();
        isModalOpen.value = false;
    } catch (e: any) {
        alert('Error al guardar cambios: ' + (e.message || 'Error desconocido'));
    }
};

onMounted(() => {
    fetchEntidades();
});

const filtrar = (tipo: string) => {
    filtroTipo.value = tipo;
    fetchEntidades();
}
</script>

<template>
  <div class="flex flex-col">
    <!-- Filters -->
    <div class="mb-4 flex space-x-2">
        <button @click="filtrar('')" :class="filtroTipo === '' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'">Todos</button>
        <button @click="filtrar('PERSONA')" :class="filtroTipo === 'PERSONA' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'">Personas</button>
        <button @click="filtrar('INSTITUCION')" :class="filtroTipo === 'INSTITUCION' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'">Instituciones</button>
    </div>

    <div v-if="loading" class="state-loading" role="status" aria-live="polite">
        Cargando datos…
    </div>

    <div v-else-if="error" class="message-banner message-error" role="alert">
        {{ error }}
    </div>

    <div v-else class="-my-2 overflow-x-auto sm:-mx-6 lg:-mx-8">
      <div class="py-2 align-middle inline-block min-w-full sm:px-6 lg:px-8">
        <div class="list-scroll border-b border-[var(--card-border)] sm:rounded-lg" tabindex="0" role="region" aria-label="Listado de entidades">
          <table class="list-table list-pin-first">
            <thead>
              <tr>
                <th scope="col">
                  Tipo
                </th>
                <th scope="col">
                  Identificador
                </th>
                <th scope="col">
                  Nombre
                </th>
                <th scope="col">
                  Email
                </th>
                <th scope="col">
                  <span class="sr-only">Editar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!entidades.length">
                <td colspan="5" role="status">No hay entidades para este filtro.</td>
              </tr>
              <tr v-for="entidad in entidades" :key="entidad.id">
                <td class="whitespace-nowrap">
                   <span :class="entidad.tipo === 'PERSONA' ? 'status-tag' : 'pill'">
                     {{ entidad.tipo }}
                   </span>
                </td>
                <td class="whitespace-nowrap text-[var(--text-muted)]">
                  {{ entidad.identificador }}
                </td>
                <td class="whitespace-nowrap font-medium text-[var(--text-primary)]">
                  {{ entidad.nombreCompleto }}
                </td>
                <td class="whitespace-nowrap text-[var(--text-muted)]">
                  {{ entidad.email }}
                </td>
                <td class="whitespace-nowrap text-right font-medium">
                  <a href="#" class="font-semibold text-accent hover:underline" @click.prevent="handleEdit(entidad)">Editar</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <ModalEditar :isOpen="isModalOpen" :entidad="selectedEntidad" @close="isModalOpen = false" @save="handleSave" />
  </div>
</template>
