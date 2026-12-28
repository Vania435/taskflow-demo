// taskflow/src/services/taskflowApi.js
// Окремий клієнт HTTP API. Pinia та IndexedDB поки не змінюємо.

const API_BASE_URL =
  import.meta.env.VITE_TASKFLOW_API_URL || 'http://localhost:8787'

// Додаткове завдання 4: час очікування відповіді (мс).
const DEFAULT_TIMEOUT = 8000

async function apiRequest(path, options = {}) {
  const { timeout = DEFAULT_TIMEOUT, ...fetchOptions } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...fetchOptions.headers,
      },
    })
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error(`Сервер не відповів за ${timeout} мс.`)
      timeoutError.status = 0
      timeoutError.timeout = true
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const error = new Error(data?.message || data?.error || 'Помилка API')
    error.status = response.status
    error.details = data
    throw error
  }

  return data
}

export function getHealth() {
  return apiRequest('/api/health')
}

export function getTasks({ status = '', search = '', priority = '', limit, offset } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (search) params.set('q', search)
  if (priority) params.set('priority', priority)
  if (limit !== undefined) params.set('limit', limit)
  if (offset !== undefined) params.set('offset', offset)
  const query = params.toString()
  return apiRequest(`/api/tasks${query ? `?${query}` : ''}`)
}

export function getTask(id) {
  return apiRequest(`/api/tasks/${encodeURIComponent(id)}`)
}

export function getStats() {
  return apiRequest('/api/stats')
}

export function validateTask(task) {
  return apiRequest('/api/tasks/validate', {
    method: 'POST',
    body: JSON.stringify(task),
  })
}
