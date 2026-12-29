const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: token => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

const messages = {
  'Invalid email or password': 'Перевірте email і пароль (від 12 до 128 символів).',
  'Invalid credentials': 'Неправильний email або пароль.',
  'Email already registered': 'Цей email уже зареєстровано.',
  'Too many login attempts': 'Забагато спроб входу. Спробуйте через 15 хвилин.',
  'Project is not empty': 'Спочатку видаліть або перенесіть завдання цього проєкту.',
  'Invalid text': 'Перевірте назву та опис.',
  'Not found': 'Запис не знайдено.',
};

// token передає синхронізація: запит виконується від імені того власника,
// з чиєю чергою вона почала працювати.
export async function api(path, method = 'GET', data, token = session.get()) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
    });
  } catch {
    throw new Error('Сервер недоступний');
  }

  // Якщо Worker зупинено, proxy повертає 500 без JSON.
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    const error = new Error(messages[result?.error] ?? result?.error ?? 'Сервер недоступний');
    error.status = response.status;
    if (response.status === 401 && !path.startsWith('/auth/login')
        && token === session.get()) {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}
