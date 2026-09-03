import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'

// ── Backend real (Firebase) ─────────────────────────────────────────────────
// Substitui o Dexie/localStorage locais. As chaves vêm de variáveis de
// ambiente (ver .env.example) — são públicas por natureza (identificam o
// projeto, não são segredo); a proteção de verdade fica nas Regras de
// Segurança do Firestore (firestore.rules), não em esconder essas chaves.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

if (!firebaseConfig.projectId) {
  // eslint-disable-next-line no-console
  console.error(
    'Firebase não configurado: crie um .env.local com as chaves do seu projeto (ver .env.example). ' +
    'Sem isso o app não consegue falar com o banco/login.',
  )
}

// App "principal" — usado por toda a aplicação (Firestore, Auth do usuário
// logado). getApps()/getApp() evita reinicializar em hot-reload do Vite.
export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig)

export const db = getFirestore(app)
export const auth = getAuth(app)

// Config exposta separadamente (não só a instância) porque a tela de
// Usuários precisa inicializar uma SEGUNDA instância isolada do Firebase pra
// criar conta de outra pessoa sem derrubar a sessão de quem está logado (ver
// src/lib/criarUsuario.ts) — reaproveita a mesma config, app diferente.
export { firebaseConfig }
