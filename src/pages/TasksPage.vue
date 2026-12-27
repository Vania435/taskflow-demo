<script setup>
import { ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { f7 } from 'framework7-vue/bundle'
import AppTabbar from '../components/AppTabbar.vue'
import TaskCard from '../components/TaskCard.vue'
import TaskForm from '../components/TaskForm.vue'
import TaskListControls from '../components/TaskListControls.vue'
import { useTasksStore } from '../store/tasks'
import { useProjectsStore } from '../store/projects'
import { persistenceState, retrySave } from '../services/persistence'
import '../css/task-components.css'
import '../css/task-list.css'
import '../css/persistence.css'

const taskStore = useTasksStore()
const projectStore = useProjectsStore()

// Для деструктуризації реактивного стану й getters використовуємо storeToRefs().
const {
  tasks,
  visibleTasks,
  searchText,
  selectedStatus,
  selectedPriority,
  selectedProject,
  sortOrder,
  onlyWithoutDue,
} = storeToRefs(taskStore)
// Додаткові завдання 1 і 3: статистика проєктів тепер береться з getter сховища.
const { projects, projectStats } = storeToRefs(projectStore)

// Стан відкриття форми локальний: іншим сторінкам він не потрібен.
const showForm = ref(false)
const editingId = ref(null)
const newProjectTitle = ref('')
const newProjectError = ref('')
const feedback = ref('')

const saveMessage = computed(() => {
  if (persistenceState.status === 'loading') return 'Завантаження локальних даних...'
  if (persistenceState.status === 'saving') return 'Збереження змін у IndexedDB...'
  if (persistenceState.status === 'saved') return 'Усі зміни збережено в цьому браузері.'
  return persistenceState.error || 'Помилка локального збереження.'
})

// Додаткове завдання 4: дата й час останнього успішного збереження.
const savedAtText = computed(() => persistenceState.lastSavedAt
  ? new Intl.DateTimeFormat('uk-UA', { dateStyle: 'short', timeStyle: 'medium' })
    .format(persistenceState.lastSavedAt)
  : '')

const editingTask = computed(() =>
  tasks.value.find((task) => task.id === editingId.value) ?? null,
)

function startCreate() {
  editingId.value = null
  showForm.value = true
}

function startEdit(id) {
  editingId.value = id
  showForm.value = true
}

function cancelForm() {
  editingId.value = null
  showForm.value = false
}

function saveTask(values) {
  const saved = values.id === null
    ? taskStore.addTask(values)
    : taskStore.updateTask(values)
  if (saved) cancelForm()
}

// Підтвердження через діалог Framework7 (замість window.confirm) - як у КП 2/8.
function confirmDialog(title, text, okText, onOk) {
  f7.dialog.create({
    title,
    text,
    buttons: [
      { text: 'Скасувати' },
      { text: okText, bold: true, color: 'red', onClick: onOk },
    ],
  }).open()
}

function handleDelete(id) {
  const task = tasks.value.find((item) => item.id === Number(id))
  if (!task) return
  confirmDialog('Видалення завдання', `Видалити завдання «${task.title}»?`, 'Видалити', () => {
    if (taskStore.deleteTask(id)) {
      feedback.value = `Завдання «${task.title}» видалено.`
      if (editingId.value === id) cancelForm()
    }
  })
}

function createProject() {
  const project = projectStore.addProject(newProjectTitle.value)
  if (!project) {
    newProjectError.value = 'Назва: 3-40 символів. Не повторюйте назви проєктів.'
    return
  }
  newProjectTitle.value = ''
  newProjectError.value = ''
  selectedProject.value = project.id
}

// Додаткове завдання 4: групове переведення завдань поточного проєкту «У роботу».
function startCurrentProject() {
  const id = selectedProject.value
  if (id === 'all') return
  const title = projectStore.projectTitle(id)
  confirmDialog(
    'Групова зміна статусу',
    `Перевести всі завдання проєкту «${title}» у статус «У роботі»?`,
    'Перевести',
    () => {
      const changed = taskStore.startProjectTasks(id)
      feedback.value = `Проєкт «${title}»: змінено завдань - ${changed}.`
    },
  )
}

// Додаткове завдання 1: експорт завдань і проєктів у JSON-файл.
function exportJson() {
  const data = {
    app: 'TaskFlow',
    exportedAt: new Date().toISOString(),
    tasks: JSON.parse(JSON.stringify(tasks.value)),
    projects: JSON.parse(JSON.stringify(projects.value)),
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `taskflow-${data.exportedAt.slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
  feedback.value = `Експортовано: завдань - ${data.tasks.length}, проєктів - ${data.projects.length}.`
}

// Додаткове завдання 2: імпорт JSON з перевіркою структури.
const fileInput = ref(null)

function validateImport(data) {
  if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.projects)) {
    return 'Файл повинен містити масиви tasks і projects.'
  }
  const projectIds = new Set()
  for (const project of data.projects) {
    if (typeof project.id !== 'string' || typeof project.title !== 'string') {
      return 'Кожен проєкт повинен мати рядкові id і title.'
    }
    if (projectIds.has(project.id)) return `Повторюється id проєкту: ${project.id}.`
    projectIds.add(project.id)
  }
  const taskIds = new Set()
  for (const task of data.tasks) {
    if (!Number.isInteger(task.id) || typeof task.title !== 'string') {
      return 'Кожне завдання повинно мати числовий id і рядкову назву.'
    }
    if (taskIds.has(task.id)) return `Повторюється id завдання: ${task.id}.`
    if (!['todo', 'progress', 'done'].includes(task.status) ||
      !['low', 'medium', 'high'].includes(task.priority)) {
      return `Некоректний статус або пріоритет у завданні ${task.id}.`
    }
    if (!projectIds.has(task.projectId)) return `Завдання ${task.id} має невідомий projectId.`
    taskIds.add(task.id)
  }
  return ''
}

async function importJson(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  let data
  try {
    data = JSON.parse(await file.text())
  } catch {
    feedback.value = 'Помилка імпорту: файл не є коректним JSON.'
    return
  }
  const problem = validateImport(data)
  if (problem) {
    feedback.value = `Помилка імпорту: ${problem}`
    return
  }
  confirmDialog(
    'Імпорт даних',
    `Замінити поточні дані? Завдань у файлі: ${data.tasks.length}, проєктів: ${data.projects.length}.`,
    'Імпортувати',
    () => {
      const maxProject = Math.max(0, ...data.projects.map((item) =>
        Number(/^project-(\d+)$/.exec(item.id)?.[1] ?? 0)))
      projectStore.$patch({ projects: data.projects, nextProjectId: maxProject + 1 })
      taskStore.$patch({ tasks: data.tasks })
      feedback.value = `Імпортовано: завдань - ${data.tasks.length}, проєктів - ${data.projects.length}.`
    },
  )
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання" />

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями і проєктами</h1>
        <p>Pinia керує станом, IndexedDB зберігає завдання та проєкти локально.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <section
        class="tf7-persistence"
        :class="`tf7-persistence--${persistenceState.status}`"
        role="status"
        aria-live="polite"
      >
        <strong>Локальне збереження</strong>
        <span>{{ saveMessage }}</span>
        <button
          v-if="persistenceState.canRetry"
          type="button"
          class="tf5-btn"
          @click="retrySave"
        >
          Повторити збереження
        </button>
        <em v-if="savedAtText" class="tf7-saved-at">Останнє збереження: {{ savedAtText }}</em>
      </section>

      <section class="tf5-panel tf6-project-panel" aria-label="Проєкти">
        <h2>Мої проєкти</h2>
        <div class="tf6-project-list">
          <span v-for="project in projectStats" :key="project.id" class="tf6-project-pill">
            {{ project.title }} <strong>{{ project.taskCount }}</strong>
            <em class="tf6-percent">{{ project.percent }}%</em>
          </span>
        </div>

        <form class="tf6-project-form" @submit.prevent="createProject">
          <label>
            Назва нового проєкту
            <input
              v-model="newProjectTitle"
              type="text"
              maxlength="40"
              placeholder="Наприклад: Лабораторні"
              @input="newProjectError = ''"
            />
          </label>
          <button type="submit" class="tf5-btn tf5-btn--primary">Створити проєкт</button>
        </form>
        <p v-if="newProjectError" class="tf5-error" role="alert">{{ newProjectError }}</p>

        <div class="tf7-data-actions">
          <button type="button" class="tf5-btn" @click="exportJson">Експорт JSON</button>
          <button type="button" class="tf5-btn" @click="fileInput?.click()">Імпорт JSON</button>
          <input ref="fileInput" class="tf7-file" type="file" accept="application/json,.json" @change="importJson" />
        </div>

        <div v-if="selectedProject !== 'all'" class="tf6-group-action">
          <button type="button" class="tf5-btn" @click="startCurrentProject">
            Усі завдання проєкту «{{ projectStore.projectTitle(selectedProject) }}» - у роботу
          </button>
        </div>
      </section>

      <p v-if="feedback" class="tf6-feedback" role="status">{{ feedback }}</p>

      <TaskForm
        v-if="showForm"
        :key="editingId ?? 'new'"
        :task="editingTask"
        :projects="projects"
        @save="saveTask"
        @cancel="cancelForm"
      />

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:project="selectedProject"
        v-model:sort="sortOrder"
        v-model:noDue="onlyWithoutDue"
        :projects="projects"
        @reset="taskStore.resetFilters"
      />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter">
            Показано: {{ visibleTasks.length }} із {{ tasks.length }}
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @edit="startEdit"
            @delete="handleDelete"
          />
        </div>
        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="taskStore.resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <AppTabbar active="tasks" />
  </f7-page>
</template>
