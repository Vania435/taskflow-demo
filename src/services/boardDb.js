import { openDB } from 'idb';

// snapshots: останній підтверджений сервером список карток власника.
// outbox: наміри користувача, які сервер ще не підтвердив.
let connection;
function database() {
  connection ??= openDB('taskflow-board-v12', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots', { keyPath: 'owner' });
      db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
    },
    terminated() { connection = undefined; },
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

const ownerRange = owner => IDBKeyRange.bound([owner], [owner, []]);

export async function readBoard(owner) {
  const tx = (await database()).transaction(['snapshots', 'outbox']);
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').getAll(ownerRange(owner)),
  ]);
  await tx.done;
  return { cards: snapshot?.cards ?? [], pending };
}

// add() відхиляє другу незавершену зміну для тієї самої картки.
export async function enqueue(owner, card, status) {
  await (await database()).add('outbox', {
    owner,
    taskId: card.id,
    title: card.title,
    status,
    version: card.status_version,
    key: crypto.randomUUID(),
    issue: null,
  });
}

// Знімок і рішення щодо черги записуються однією транзакцією.
export async function settle(owner, decisions, cards) {
  const tx = (await database()).transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  for (const { edit, issue } of decisions) {
    const current = await outbox.get([owner, edit.taskId]);
    // Ключ захищає новішу зміну тієї самої картки від видалення.
    if (current?.key !== edit.key) continue;
    if (issue) await outbox.put({ ...current, issue });
    else await outbox.delete([owner, edit.taskId]);
  }
  await tx.objectStore('snapshots').put({ owner, cards });
  await tx.done;
}

export async function discard(edit) {
  const tx = (await database()).transaction('outbox', 'readwrite');
  const current = await tx.store.get([edit.owner, edit.taskId]);
  if (current?.key === edit.key) await tx.store.delete([edit.owner, edit.taskId]);
  await tx.done;
}
