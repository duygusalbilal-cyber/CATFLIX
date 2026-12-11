import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let environment;
const user = (uid) => environment.authenticatedContext(uid).firestore();

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-catflix',
    firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8') },
  });
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'admins/alice'), { since: 0 }),
      setDoc(doc(db, 'admins/disabled'), { since: 0 }),
      setDoc(doc(db, 'users/disabled'), { disabled: true }),
      setDoc(doc(db, 'users/bob'), { disabled: false }),
      setDoc(doc(db, 'users/bob/profiles/profile'), { name: 'Bob' }),
      setDoc(doc(db, 'config/legacy'), { featured: [], tmdbKey: 'test-only' }),
      setDoc(doc(db, 'config/site'), { featured: [] }),
    ]);
  });
});

after(async () => environment?.cleanup());

test('profiles are private to the owning account', async () => {
  const profile = 'users/bob/profiles/profile';
  await assertSucceeds(getDoc(doc(user('bob'), profile)));
  await assertFails(getDoc(doc(user('mallory'), profile)));
  await assertFails(getDoc(doc(user('alice'), profile)));
  await assertFails(setDoc(doc(user('mallory'), profile), { name: 'Other' }));
});

test('site configuration is public and administration is authorized by rules', async () => {
  const guest = environment.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(guest, 'config/site')));
  await assertFails(getDoc(doc(guest, 'config/legacy')));
  await assertFails(setDoc(doc(user('alice'), 'config/site'), { omdbKey: 'test-only' }));
  await assertFails(setDoc(doc(user('bob'), 'config/site'), { featured: [] }));
  await assertFails(setDoc(doc(user('disabled'), 'config/site'), { featured: [] }));
  await assertFails(setDoc(doc(user('bob'), 'admins/bob'), { since: 0 }));
  await assertSucceeds(setDoc(doc(user('alice'), 'config/site'), { featured: [] }));
});
