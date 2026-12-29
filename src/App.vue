<script setup>
// Попередній інтерфейс (маршрути, локальний Kanban) - у AppBeforeAuth.vue.
import { onMounted, onUnmounted, ref } from 'vue';
import { useAuthStore } from './stores/auth.js';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';

const auth = useAuthStore();
const error = ref('');
const checking = ref(false);
const view = ref('board');
const unauthorized = () => auth.expire();

// Приватні дані відкриваються лише після перевірки сесії сервером.
async function restore() {
  checking.value = true;
  error.value = '';
  try { await auth.restore(); }
  catch (e) { error.value = e.message; }
  finally { checking.value = false; }
}

async function logout() {
  error.value = '';
  try { await auth.logout(); view.value = 'board'; }
  catch (e) { window.alert(`Вийти не вдалося: ${e.message}`); }
}

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  restore();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="checking || !auth.ready">Перевірка сесії...</f7-block>
        <f7-block v-else-if="error" strong inset>
          <p>{{ error }}. Після відновлення мережі повторіть перевірку сесії.</p>
          <f7-button fill @click="restore">Повторити</f7-button>
        </f7-block>
        <template v-else-if="auth.authenticated">
          <f7-block class="account">
            <span>{{ auth.user.email }}</span>
            <f7-button @click="logout">Вийти</f7-button>
          </f7-block>
          <f7-block>
            <f7-segmented strong tag="p">
              <f7-button :active="view === 'board'" @click="view = 'board'">Дошка</f7-button>
              <f7-button :active="view === 'records'" @click="view = 'records'">Завдання і проєкти</f7-button>
            </f7-segmented>
          </f7-block>
          <KanbanPage v-if="view === 'board'" :key="auth.user.id" :owner="auth.user.id" />
          <SecureWorkspace v-else :key="auth.user.id" />
        </template>
        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>

<style scoped>
.account { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0; }
</style>
