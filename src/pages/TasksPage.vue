<script setup>
import { ref, computed, nextTick } from 'vue'
import { f7 } from 'framework7-vue/bundle'
import AppTabbar from '../components/AppTabbar.vue'
import TaskCard from '../components/TaskCard.vue'
import TaskForm from '../components/TaskForm.vue'
import TaskListControls from '../components/TaskListControls.vue'
import {
  taskState,
  addTask,
  updateTask,
  deleteTask,
  setTaskStatus,
  setTaskPriority,
} from '../store/tasks'
import '../css/task-components.css'
import '../css/task-form.css'
import '../css/task-list.css'

const searchText = ref('')
const selectedStatus = ref('all')
const selectedPriority = ref('all')
const sortOrder = ref('newest')
const onlyActive = ref(false)
const showForm = ref(false)
const editingId = ref(null)
const formAnchor = ref(null)
const feedback = ref('')

const editingTask = computed(
  () => taskState.tasks.find((task) => task.id === editingId.value) ?? null,
)

const visibleTasks = computed(() => {
  const term = searchText.value.trim().toLocaleLowerCase('uk-UA')
  const priorityWeight = { high: 3, medium: 2, low: 1 }
  const statusWeight = { progress: 0, todo: 1, done: 2 }

  // filter() створює новий масив: вихідний стан не змінюється.
  const result = taskState.tasks.filter((task) => {
    const matchesText = !term ||
      `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('uk-UA').includes(term)
    const matchesStatus =
      selectedStatus.value === 'all' || task.status === selectedStatus.value
    const matchesPriority =
      selectedPriority.value === 'all' || task.priority === selectedPriority.value
    // Додаткове завдання 1: «Тільки невиконані» поєднується з іншими умовами
    const matchesActive = !onlyActive.value || task.status !== 'done'
    return matchesText && matchesStatus && matchesPriority && matchesActive
  })

  // Сортуємо лише копію, щоб не змінювати taskState.tasks.
  return result.sort((a, b) => {
    if (sortOrder.value === 'title') {
      return a.title.localeCompare(b.title, 'uk-UA') || a.id - b.id
    }
    if (sortOrder.value === 'priority') {
      return priorityWeight[b.priority] - priorityWeight[a.priority] || b.id - a.id
    }
    if (sortOrder.value === 'dueDate') {
      // Порожні дати завжди після заповнених.
      const first = a.dueDate || '9999-12-31'
      const second = b.dueDate || '9999-12-31'
      return first.localeCompare(second) || b.id - a.id
    }
    if (sortOrder.value === 'dueDateDesc') {
      // Додаткове завдання 6: зворотний порядок, порожні дати наприкінці
      if (!a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1
      return (b.dueDate || '').localeCompare(a.dueDate || '') || b.id - a.id
    }
    if (sortOrder.value === 'status') {
      // Додаткове завдання 2: «У роботі» → «Заплановано» → «Виконано»
      return statusWeight[a.status] - statusWeight[b.status] || b.id - a.id
    }
    return b.id - a.id
  })
})

// Додаткове завдання 3: частка виконаних завдань серед знайдених
const visibleDonePercent = computed(() => {
  if (!visibleTasks.value.length) return 0
  const done = visibleTasks.value.filter((task) => task.status === 'done').length
  return Math.round((done / visibleTasks.value.length) * 100)
})

function resetFilters() {
  searchText.value = ''
  selectedStatus.value = 'all'
  selectedPriority.value = 'all'
  sortOrder.value = 'newest'
  onlyActive.value = false
}

async function openForm() {
  showForm.value = true
  feedback.value = ''
  await nextTick()
  formAnchor.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function startCreate() {
  editingId.value = null
  openForm()
}

function startEdit(id) {
  editingId.value = id
  openForm()
}

function cancelForm() {
  editingId.value = null
  showForm.value = false
}

function saveTask(values) {
  const isNew = values.id === null
  const saved = isNew ? addTask(values) : updateTask(values)
  if (saved) {
    feedback.value = isNew
      ? `Завдання «${values.title}» створено.`
      : `Завдання «${values.title}» оновлено.`
    cancelForm()
  }
}

// Підтвердження видалення — діалог Framework7 (аналог window.confirm,
// але в стилі застосунку і без блокування сторінки).
function confirmDialog(text) {
  return new Promise((resolve) => {
    f7.dialog.create({
      title: 'Видалення завдання',
      text,
      buttons: [
        { text: 'Скасувати', onClick: () => resolve(false) },
        { text: 'Видалити', bold: true, color: 'red', onClick: () => resolve(true) },
      ],
    }).open()
  })
}

async function handleDelete(id) {
  const task = taskState.tasks.find((item) => item.id === id)
  if (!task) return
  const confirmed = await confirmDialog(`Видалити завдання «${task.title}»?`)
  if (!confirmed) return
  if (deleteTask(id)) {
    feedback.value = `Завдання «${task.title}» видалено.`
    if (editingId.value === id) cancelForm()
  }
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання" />

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями</h1>
        <p>Створюйте, редагуйте, знаходьте, сортуйте та видаляйте завдання.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <p v-if="feedback" class="tf4-feedback" role="status">{{ feedback }}</p>

      <section v-if="showForm" ref="formAnchor" class="tf4-form-section">
        <TaskForm
          :key="editingId ?? 'new'"
          :task="editingTask"
          @save="saveTask"
          @cancel="cancelForm"
        />
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:sort="sortOrder"
        v-model:only-active="onlyActive"
        @reset="resetFilters"
      />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf5-counters">
            <div class="tf3-counter">
              Показано: {{ visibleTasks.length }} із {{ taskState.tasks.length }}
            </div>
            <div class="tf3-counter tf5-percent">Виконано: {{ visibleDonePercent }}%</div>
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :editable="true"
            @status-change="setTaskStatus"
            @priority-change="setTaskPriority"
            @edit="startEdit"
            @delete="handleDelete"
          />
        </div>
        <!-- Додаткове завдання 5: окреме пояснення, коли видалено всі завдання -->
        <div v-else-if="!taskState.tasks.length" class="tf5-empty">
          <p>Список порожній: усі завдання видалено.</p>
          <p class="tf5-empty-hint">Створіть нове завдання кнопкою «+ Додати завдання» або оновіть сторінку, щоб повернути демонстраційні дані.</p>
          <button type="button" class="tf5-btn tf5-btn--primary" @click="startCreate">
            + Додати завдання
          </button>
        </div>
        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <AppTabbar active="tasks" />
  </f7-page>
</template>
