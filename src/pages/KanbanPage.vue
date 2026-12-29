<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { discard, enqueue, readBoard } from '../services/boardDb.js';
import { session } from '../services/secureApi.js';
import { syncBoard } from '../services/syncBoard.js';

const props = defineProps({ owner: { type: String, required: true } });

const columns = [
  { status: 'todo', title: 'Нові', option: 'Нове' },
  { status: 'in_progress', title: 'У роботі', option: 'У роботі' },
  { status: 'done', title: 'Виконано', option: 'Виконано' },
];
const optionName = status => columns.find(c => c.status === status)?.option;

const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const syncing = ref(false);
const loaded = ref(false);
const error = ref('');

const queued = computed(() => pending.value.filter(e => !e.issue));
const issues = computed(() => pending.value.filter(e => e.issue));

// Намір показуємо поверх підтвердженого знімка; конфлікт - зі станом сервера.
const board = computed(() => {
  const edits = new Map(pending.value.map(e => [e.taskId, e]));
  return cards.value.map(card => {
    const edit = edits.get(card.id);
    return { ...card, edit, status: edit && !edit.issue ? edit.status : card.status };
  });
});
const inColumn = status => board.value.filter(card => card.status === status);

async function refresh() {
  const state = await readBoard(props.owner);
  cards.value = state.cards;
  pending.value = state.pending;
  loaded.value = true;
}

let again = false;
async function sync() {
  if (syncing.value) { again = true; return; }
  syncing.value = true;
  try {
    do {
      again = false;
      await syncBoard(props.owner, session.get());
      error.value = '';
      await refresh();
    } while (again);
  } catch (e) {
    again = false;
    error.value = e.status
      ? e.message
      : 'Немає зв\'язку з сервером. Зміни збережено у браузері.';
    await refresh();
  } finally { syncing.value = false; }
}

async function move(card, event) {
  const status = event.target.value;
  // Показ залежить від черги, тому список повертаємо до поточного стану.
  event.target.value = card.status;
  if (status === card.status) return;
  try {
    await enqueue(props.owner, card, status);
  } catch (e) {
    error.value = e.name === 'ConstraintError'
      ? 'Попередня зміна цієї картки ще не узгоджена.'
      : 'Не вдалося зберегти зміну у браузері.';
  }
  await refresh();
  if (navigator.onLine) await sync();
}

async function accept(edit) {
  await discard(edit);
  await refresh();
  if (navigator.onLine) await sync();
}

function onOnline() { online.value = true; sync(); }
function onOffline() { online.value = false; }
function onVisible() {
  if (document.visibilityState !== 'visible') return;
  if (navigator.onLine) sync(); else refresh();
}

onMounted(async () => {
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);
  await refresh();
  if (navigator.onLine) await sync();
});
onUnmounted(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  document.removeEventListener('visibilitychange', onVisible);
});
</script>

<template>
  <f7-block strong inset>
    <div class="bar">
      <span :class="online ? 'on' : 'off'">{{ online ? 'Онлайн' : 'Офлайн' }}</span>
      <span class="queue">У черзі: {{ queued.length }}</span>
      <button class="button button-fill sync" type="button" :disabled="syncing" @click="sync">
        {{ syncing ? 'Синхронізація...' : 'Синхронізувати' }}
      </button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-for="edit in issues" :key="edit.key" class="issue" role="alert">
      <strong>{{ edit.title }}</strong>
      <span>{{ edit.issue }} Ваш вибір: {{ optionName(edit.status) }}.</span>
      <button class="button button-tonal" type="button" @click="accept(edit)">
        Прийняти стан сервера
      </button>
    </div>
  </f7-block>

  <div class="board">
    <section v-for="column in columns" :key="column.status" :data-status="column.status">
      <h3>{{ column.title }} ({{ inColumn(column.status).length }})</h3>
      <article v-for="card in inColumn(column.status)" :key="card.id" :class="{ waiting: card.edit }">
        <strong>{{ card.title }}</strong>
        <small v-if="card.edit && !card.edit.issue" class="mark">Очікує</small>
        <small v-else-if="card.edit" class="mark conflict">Потрібне рішення</small>
        <label>Статус
          <select :value="card.status" :disabled="Boolean(card.edit)" @change="move(card, $event)">
            <option v-for="c in columns" :key="c.status" :value="c.status">{{ c.option }}</option>
          </select>
        </label>
        <small>Версія статусу: {{ card.status_version }}</small>
      </article>
      <p v-if="loaded && !inColumn(column.status).length" class="empty">Немає карток</p>
    </section>
  </div>
</template>

<style scoped>
.bar { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.sync { width: auto; margin-left: auto; }
.on { color: #166534; font-weight: 600; }
.off { color: #b91c1c; font-weight: 600; }
.error { color: #b91c1c; margin-bottom: 0; }
.issue { display: flex; flex-direction: column; gap: 8px; margin-top: 12px;
  padding: 12px; border: 1px solid #b45309; border-radius: 8px; }
.board { display: grid; gap: 12px; padding: 0 16px 24px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
section { background: rgba(37, 99, 235, .07); border-radius: 12px; padding: 12px; }
h3 { margin: 0 0 8px; font-size: 16px; }
article { display: flex; flex-direction: column; gap: 8px; padding: 12px;
  margin-bottom: 8px; border-radius: 8px; background: var(--f7-page-bg-color);
  border: 1px solid transparent; overflow-wrap: anywhere; }
article.waiting { border-color: #b45309; }
.mark { color: #b45309; font-weight: 600; }
.mark.conflict { color: #b91c1c; }
.empty { opacity: .6; margin: 0; }
select { display: block; width: 100%; margin-top: 4px; padding: 8px; appearance: auto;
  border: 1px solid #999; border-radius: 6px; box-sizing: border-box; }
</style>
