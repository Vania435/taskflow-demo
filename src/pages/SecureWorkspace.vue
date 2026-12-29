<script setup>
import { computed, onMounted, ref } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../stores/auth.js';

const statusNames = { todo: 'Нове', in_progress: 'У процесі', done: 'Виконано' };
const priorityNames = { low: 'Низький', medium: 'Середній', high: 'Високий' };

const auth = useAuthStore();
const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const description = ref('');
const status = ref('todo');
const priority = ref('medium');
const projectId = ref(null);
const error = ref('');
const busy = ref(false);

const projectNames = computed(() =>
  Object.fromEntries(projects.value.map(p => [p.id, p.name])));

function details(row) {
  if (kind.value === 'projects') return row.description;
  return [statusNames[row.status], `пріоритет: ${priorityNames[row.priority]}`,
    projectNames.value[row.projectId] ?? 'Без проєкту'].join(' | ');
}

function reset() {
  editing.value = null; title.value = ''; description.value = '';
  status.value = 'todo'; priority.value = 'medium'; projectId.value = null;
}

async function load() {
  projects.value = await api('/projects');
  rows.value = kind.value === 'projects' ? projects.value : await api('/tasks');
}

async function run(action) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await action(); }
  catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}

function changeKind() {
  reset();
  rows.value = [];
  run(load);
}

function edit(row) {
  editing.value = row.id; title.value = row.title ?? row.name;
  description.value = row.description ?? ''; status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium'; projectId.value = row.projectId ?? null;
}

function save() {
  return run(async () => {
    const data = kind.value === 'projects'
      ? { name: title.value, description: description.value }
      : { title: title.value, description: description.value, status: status.value,
        priority: priority.value, projectId: projectId.value };
    const base = `/${kind.value}`;
    await api(editing.value === null ? base : `${base}/${editing.value}`,
      editing.value === null ? 'POST' : 'PUT', data);
    reset(); await load();
  });
}

function remove(row) {
  if (!window.confirm(`Видалити «${row.title ?? row.name}»?`)) return undefined;
  return run(async () => {
    await api(`/${kind.value}/${row.id}`, 'DELETE');
    reset(); await load();
  });
}

onMounted(() => run(load));
</script>

<template>
  <f7-block strong inset>
    <div class="account">
      <span>{{ auth.user.email }}</span>
      <f7-button :disabled="busy" @click="run(() => auth.logout())">Вийти</f7-button>
    </div>
    <p><label>Розділ
      <select v-model="kind" :disabled="busy" @change="changeKind">
        <option value="tasks">Завдання</option>
        <option value="projects">Проєкти</option>
      </select>
    </label></p>
    <form @submit.prevent="save">
      <fieldset :disabled="busy">
        <p><label>Назва <input v-model="title" required
          :maxlength="kind === 'projects' ? 100 : 150"></label></p>
        <p><label>Опис <textarea v-model="description" maxlength="2000" /></label></p>
        <template v-if="kind === 'tasks'">
          <p><label>Статус <select v-model="status">
            <option v-for="(name, value) in statusNames" :key="value" :value="value">{{ name }}</option>
          </select></label></p>
          <p><label>Пріоритет <select v-model="priority">
            <option v-for="(name, value) in priorityNames" :key="value" :value="value">{{ name }}</option>
          </select></label></p>
          <p><label>Проєкт <select v-model="projectId">
            <option :value="null">Без проєкту</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select></label></p>
        </template>
        <button class="button button-fill" type="submit">
          {{ editing === null ? 'Створити' : 'Зберегти' }}
        </button>
        <button v-if="editing !== null" class="button" type="button" @click="reset">Скасувати</button>
      </fieldset>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!busy && !error && !rows.length">Немає записів</p>
  </f7-block>
  <f7-list v-if="rows.length" strong inset dividers>
    <f7-list-item v-for="row in rows" :key="row.id"
      :title="row.title ?? row.name" :footer="details(row)">
      <template #after>
        <f7-button :disabled="busy" @click="edit(row)">Ред.</f7-button>
        <f7-button :disabled="busy" @click="remove(row)">Вид.</f7-button>
      </template>
    </f7-list-item>
  </f7-list>
</template>

<style scoped>
.account { display: flex; justify-content: space-between; align-items: center; }
fieldset { border: 0; margin: 0; padding: 0; }
input, textarea, select { display: block; width: 100%; border: 1px solid #999;
  padding: 8px; border-radius: 6px; box-sizing: border-box; margin-top: 4px; }
select { appearance: auto; }
.error { color: #b91c1c; }
</style>
