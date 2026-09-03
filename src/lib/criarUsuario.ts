import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { firebaseConfig } from './firebase'
import { salvarPerfilUsuario } from './db'
import type { Role } from '@/types'

// Firebase Auth não deixa um cliente criar a conta de OUTRA pessoa sem logar
// automaticamente como ela — criar direto na instância principal derrubaria
// a sessão de quem está logado (o admin usando a tela de Usuários). O
// contorno: inicializa uma segunda instância do Firebase, isolada, só pra
// esse formulário; cria a conta ali; descarta a instância em seguida. A
// sessão principal (do admin) nunca é tocada. Continua 100% no plano
// gratuito (sem Cloud Functions).
export async function criarUsuario(dados: {
  nome: string
  email: string
  senha: string
  role: Role
  unidade: string | null
}): Promise<void> {
  const appSecundario = initializeApp(firebaseConfig, `criar-usuario-${Date.now()}`)
  const authSecundario = getAuth(appSecundario)

  try {
    const cred = await createUserWithEmailAndPassword(authSecundario, dados.email, dados.senha)
    // Grava o perfil pela instância PRINCIPAL (importada de db.ts/firebase.ts)
    // — é ela que está autenticada como o admin, com permissão de escrever
    // em usuarios/{uid} (ver firestore.rules). A troca de instância afeta só
    // o Auth usado pra criar a conta, não o Firestore usado pra gravar o perfil.
    await salvarPerfilUsuario(cred.user.uid, {
      nome: dados.nome,
      email: dados.email,
      role: dados.role,
      unidade: dados.unidade,
      criadoEm: new Date().toISOString(),
    })
  } finally {
    // Nunca deixa a instância secundária "viva" — encerra a sessão criada
    // nela e libera os recursos, mesmo se algo der errado no meio.
    await signOut(authSecundario).catch(() => {})
    await deleteApp(appSecundario).catch(() => {})
  }
}
