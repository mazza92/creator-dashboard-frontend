/**
 * Keeps recorded intro takes on this device (IndexedDB, no dependency) so a refresh or a closed tab does not
 * lose them. Every call is best effort: without IndexedDB (private mode, old browsers, tests) it does nothing.
 */

const DB = 'nc-intro';
const STORE = 'draft';
const KEY = 'current';
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, fn) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(req && req.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  }));
}

/** draft: { takes: [{ blob, mime, durationMs, posterBlob } | null] x3, redoUsed: [bool x3] } */
export async function saveIntroDraft(draft, owner) {
  // Drafts belong to one account: never keep takes we can't attribute (shared phones).
  if (owner == null) return false;
  try {
    await tx('readwrite', (store) => store.put({ ...draft, owner: String(owner), savedAt: Date.now() }, KEY));
    return true;
  } catch {
    return false;
  }
}

export async function loadIntroDraft(owner) {
  if (owner == null) return null;
  try {
    const draft = await tx('readonly', (store) => store.get(KEY));
    if (!draft || !Array.isArray(draft.takes) || Date.now() - (draft.savedAt || 0) > MAX_AGE_MS) return null;
    if (String(draft.owner) !== String(owner)) {
      // Someone else's unsaved takes on this device: drop them rather than show or upload them.
      await clearIntroDraft();
      return null;
    }
    if (!draft.takes.some(Boolean)) return null;
    return draft;
  } catch {
    return null;
  }
}

export async function clearIntroDraft() {
  try { await tx('readwrite', (store) => store.delete(KEY)); } catch { /* ignore */ }
}
