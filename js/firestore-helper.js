// LevvFinn - Helper Unificado de Consultas Firestore
import { db, isRootUser } from './auth.js';

export async function fetchCollectionScoped(collectionName, options = {}) {
  const {
    uid = localStorage.getItem('userUid'),
    empresaId = localStorage.getItem('empresaId'),
    filterFn = null,
    sortFn = null
  } = options;

  let snap;
  if (isRootUser()) {
    snap = await db.collection(collectionName).get();
  } else if (empresaId) {
    snap = await db.collection(collectionName).where('empresaId', '==', empresaId).get();
    if (snap.empty && uid) {
      snap = await db.collection(collectionName).where('uid', '==', uid).get();
    }
  } else if (uid) {
    snap = await db.collection(collectionName).where('uid', '==', uid).get();
  } else {
    snap = await db.collection(collectionName).get();
  }

  let items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  if (typeof filterFn === 'function') items = items.filter(filterFn);
  if (typeof sortFn === 'function') items = items.sort(sortFn);
  return items;
}

export function isReceitaTipo(tipo) {
  return ['receita', 'receber', 'entrada', 'credito'].includes(String(tipo || '').toLowerCase().trim());
}