import assert from 'node:assert/strict';
import test from 'node:test';

function storage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
globalThis.window = new EventTarget();

const { settings } = await import('../js/core/config.js');
const { store } = await import('../js/core/store.js');

test('existing local account keeps its profile when the password changes', async () => {
  await store.init();
  assert.equal(store.mode, 'local');
  const user = await store.register('Deniz', 'deniz@example.test', 'current-password');
  const profile = store.profile.id;
  await store.logout();
  await assert.rejects(store.resetPassword(user.email, 'new-password', 'wrong-password'));
  await assert.rejects(store.resetPassword(user.email, 'new-password'));
  assert.equal((await store.login(user.email, 'current-password')).uid, user.uid);
  await store.resetPassword(user.email, 'new-password', 'current-password');
  await store.logout();
  await assert.rejects(store.login(user.email, 'current-password'));
  assert.equal((await store.login(user.email, 'new-password')).uid, user.uid);
  assert.equal(store.profile.id, profile);
});

test('a Firebase module failure cannot open the local account store', async () => {
  const savedSession = localStorage.getItem('catflix.local.session');
  settings.set({ firebase: { apiKey: 'test', projectId: 'test' } });
  await store.init();
  assert.equal(store.mode, 'firebase');
  assert.equal(store.user, null);
  assert.ok(store.backendError);
  await assert.rejects(store.login('deniz@example.test', 'new-password'));
  assert.equal(localStorage.getItem('catflix.local.session'), savedSession);
});
