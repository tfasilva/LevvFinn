// LevvFinn - Helper Unificado de Consultas Firestore
import { db, isRootUser, ensureFirebaseReady } from './auth.js';

// Promise com timeout para consultas que travam (SDK long-polling)
function withTimeout(promise, ms = 20000, label = 'consulta') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout de ${ms}ms em ${label}`)), ms))
  ]);
}

export async function fetchCollectionScoped(collectionName, options = {}) {
  const {
    uid = localStorage.getItem('userUid'),
    empresaId = localStorage.getItem('empresaId'),
    filterFn = null,
    sortFn = null
  } = options;

  // Garante que o SDK está ativo e o usuário autenticado (sessão Firebase)
  const ready = await ensureFirebaseReady();
  if (!ready || !db) {
    throw new Error('Firebase não autenticado para consultar ' + collectionName);
  }

  let snap;
  if (isRootUser()) {
    snap = await withTimeout(db.collection(collectionName).get(), 20000, collectionName);
  } else if (empresaId) {
    snap = await withTimeout(db.collection(collectionName).where('empresaId', '==', empresaId).get(), 20000, collectionName);
    if (snap.empty && uid) {
      snap = await withTimeout(db.collection(collectionName).where('uid', '==', uid).get(), 20000, collectionName);
    }
  } else if (uid) {
    snap = await withTimeout(db.collection(collectionName).where('uid', '==', uid).get(), 20000, collectionName);
  } else {
    snap = await withTimeout(db.collection(collectionName).get(), 20000, collectionName);
  }

  let items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  if (typeof filterFn === 'function') items = items.filter(filterFn);
  if (typeof sortFn === 'function') items = items.sort(sortFn);
  return items;
}

export function isReceitaTipo(tipo) {
  return ['receita', 'receber', 'entrada', 'credito'].includes(String(tipo || '').toLowerCase().trim());
}