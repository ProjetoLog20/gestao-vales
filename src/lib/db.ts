import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where, orderBy,
  type QueryDocumentSnapshot, type DocumentSnapshot,
} from 'firebase/firestore'
import { db } from './firebase'
import { LoteEscrita } from './firestore-batch'
import type { Vale, Importacao, Tratativa, ValeStatus, Colaborador, Prazo, Usuario, Role } from '@/types'
import type { ParsedVale, ParsedColaborador } from './xlsx-parser'

// ── Persistência (Firestore) ────────────────────────────────────────────────
// Substitui o Dexie/IndexedDB local — os dados agora ficam no Firebase, e o
// acesso por unidade é controlado nas Regras de Segurança (ver
// firestore.rules na raiz do projeto), não só no filtro que roda aqui. Ver
// README pro contexto da migração.
//
// Esse arquivo mantém os mesmos nomes/assinaturas de função de antes (era o
// ponto de partida do design: trocar só isso e o hook useVales, sem mexer
// nas telas).

const valesCol = collection(db, 'vales')
const importacoesCol = collection(db, 'importacoes')
const tratativasCol = collection(db, 'tratativas')
const colaboradoresCol = collection(db, 'colaboradores')
const prazosCol = collection(db, 'prazos')
const usuariosCol = collection(db, 'usuarios')

function docData<T>(snap: QueryDocumentSnapshot | DocumentSnapshot): T {
  return { id: snap.id, ...snap.data() } as T
}

function chunk<T>(arr: T[], tamanho: number): T[][] {
  const partes: T[][] = []
  for (let i = 0; i < arr.length; i += tamanho) partes.push(arr.slice(i, i + tamanho))
  return partes
}

// ── Vales ────────────────────────────────────────────────────────────────

// Um mapa pode ocupar várias linhas na tabela de vales (uma por item cobrado)
// e o número do vale nelas pode até mudar entre importações — a tratativa é
// sempre feita e consultada pelo mapa.
export async function fetchMapaGroup(mapa: string): Promise<Vale[]> {
  const snap = await getDocs(query(valesCol, where('mapa', '==', mapa)))
  const linhas = snap.docs.map(d => docData<Vale>(d))
  // Firestore não tem ID autoincremento ordenável como o Dexie tinha — a
  // ordem original dos itens é preservada em itemIndex (ver importVales).
  return linhas.sort((a, b) => a.itemIndex - b.itemIndex)
}

export async function fetchTratativas(mapa: string): Promise<Tratativa[]> {
  const snap = await getDocs(query(tratativasCol, where('mapa', '==', mapa), orderBy('criadoEm', 'desc')))
  return snap.docs.map(d => docData<Tratativa>(d))
}

// Registra uma tratativa (troca de status e/ou follow-up) e propaga o novo
// status para todas as linhas do mapa, num lote só (equivalente à transação
// que isso era no Dexie).
export async function registrarTratativa(
  mapa: string,
  statusNovo: ValeStatus,
  observacao: string,
  usuarioEmail: string | null,
): Promise<void> {
  const snap = await getDocs(query(valesCol, where('mapa', '==', mapa)))
  const linhas = snap.docs.map(d => docData<Vale>(d))
  const statusAnterior = linhas[0]?.status ?? 'pendente'
  const unidade = linhas[0]?.unidade ?? ''

  const lote = new LoteEscrita(db)
  for (const d of snap.docs) {
    await lote.update(d.ref, { status: statusNovo })
  }
  await lote.set(doc(tratativasCol), {
    mapa,
    unidade,
    statusAnterior,
    statusNovo,
    observacao: observacao.trim() || null,
    usuarioEmail,
    criadoEm: new Date().toISOString(),
  })
  await lote.commit()
}

export type PessoaVeloCampo = 'motorista' | 'ajudante1' | 'ajudante2'

// Corrige o nome (e o código) do motorista/ajudante de um mapa quando o
// relatório de vales (sistema Ambev) trouxe errado. `colaborador` vem do
// cadastro oficial (Ginfo, ver Colaborador em types/index.ts) — o PROMAX
// dele vira o Cód. Motorista/Ajudante do vale, pra bater com o Ginfo quando
// os vales tratados forem exportados de volta pra lá. `null` só é válido
// pra ajudante (motorista é sempre obrigatório).
//
// Assim como o status de tratativa, aplica em todas as linhas do mapa (não
// só uma). Diferente do resto dos campos vindos da planilha, essa correção
// fica marcada (campo "Corrigido") e uma reimportação do mesmo mapa NÃO a
// sobrescreve — ver importVales abaixo. Pra voltar a confiar no que a Ambev
// mandar na próxima importação, ver restaurarPessoaVale.
export async function corrigirPessoaVale(
  mapa: string,
  campo: PessoaVeloCampo,
  colaborador: Colaborador | null,
): Promise<void> {
  const patch = campo === 'motorista'
    ? { motorista: colaborador?.nome ?? '', codMotorista: colaborador?.promax ?? null, motoristaCorrigido: true }
    : campo === 'ajudante1'
      ? { ajudante1: colaborador?.nome ?? null, codAjudante1: colaborador?.promax ?? null, ajudante1Corrigido: true }
      : { ajudante2: colaborador?.nome ?? null, codAjudante2: colaborador?.promax ?? null, ajudante2Corrigido: true }

  const snap = await getDocs(query(valesCol, where('mapa', '==', mapa)))
  const lote = new LoteEscrita(db)
  for (const d of snap.docs) await lote.update(d.ref, patch)
  await lote.commit()
}

// Remove a proteção contra reimportação de um campo corrigido (não mexe no
// nome/código atual, só desmarca a flag) — a próxima importação dessa
// planilha volta a preencher esse campo com o que vier da Ambev.
export async function restaurarPessoaVale(mapa: string, campo: PessoaVeloCampo): Promise<void> {
  const flag = `${campo}Corrigido` as const
  const snap = await getDocs(query(valesCol, where('mapa', '==', mapa)))
  const lote = new LoteEscrita(db)
  for (const d of snap.docs) await lote.update(d.ref, { [flag]: false })
  await lote.commit()
}

// Títulos de boleto distintos que já existem na base — alimenta o checklist
// do filtro por Título na tabela de vales (ver TituloFilterButton.tsx),
// igual ao autofiltro do Excel listando os valores que aparecem na coluna.
// Escopado pela unidade de quem chama — um login "unidade" só precisa (e só
// pode, pelas Regras de Segurança) ver os títulos dos próprios vales, e isso
// evita escanear a coleção inteira (leitura tem custo no Firestore — ver
// README, seção de escala).
export async function fetchTitulosDistintos(caller: { role: Role; unidade: string | null }): Promise<string[]> {
  const alvo = caller.role === 'admin' ? valesCol : query(valesCol, where('unidade', '==', caller.unidade ?? ''))
  const snap = await getDocs(alvo)
  const distintos = new Set<string>()
  snap.forEach(d => {
    const titulo = d.data().titulo
    if (titulo) distintos.add(titulo)
  })
  return [...distintos].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

// Unidades que já apareceram em algum vale importado — alimenta a sugestão
// (datalist) no cadastro de Prazo e na tela de Usuários, pra reduzir risco
// de digitar a unidade errada e nunca casar com nenhum vale.
export async function fetchUnidadesDistintas(): Promise<string[]> {
  const snap = await getDocs(valesCol)
  const distintas = new Set<string>()
  snap.forEach(d => {
    const unidade = d.data().unidade
    if (unidade) distintas.add(unidade)
  })
  return [...distintas].sort((a, b) => a.localeCompare(b))
}

export interface ImportSummary {
  importacaoId: string
  totalLinhas: number
  mapasNovos: number
  mapasAtualizados: number
}

// Importa/atualiza vales agrupando por MAPA (referência estável — o número
// do vale pode mudar entre importações, ver types/index.ts). Para um mapa
// que já existia: todas as colunas são substituídas pelo que veio na nova
// planilha (Ação TP, Ação Ambev, Título, nº do vale, valor, tudo), mas o
// status/tratativa (Pendente/Em Análise/Tratado) é sempre preservado — quem
// decide isso é gente, a importação não mexe. Motorista/ajudante que tenham
// sido corrigidos manualmente (ver corrigirPessoaVale) também são
// preservados — só entra o valor novo da planilha nos campos que NÃO foram
// corrigidos.
//
// "Abonado Ambev" (Ação TP=Reprovado + Ação Ambev=Aprovado) NÃO é gravado
// aqui: é calculado por linha, na hora de exibir — ver lib/vale-abono.ts.
// Isso porque cada item de um mapa pode ter um desfecho diferente (alguns
// abonados, outros cobrados), então não faz sentido "travar" isso num campo
// só do mapa inteiro.
export async function importVales(
  linhas: ParsedVale[],
  arquivoNome: string,
  ignoradas: number,
  usuarioEmail: string | null,
): Promise<ImportSummary> {
  const porMapa = new Map<string, ParsedVale[]>()
  for (const linha of linhas) {
    const grupo = porMapa.get(linha.mapa) ?? []
    grupo.push(linha)
    porMapa.set(linha.mapa, grupo)
  }

  const importacaoRef = await addDoc(importacoesCol, {
    arquivoNome,
    totalLinhas: linhas.length,
    ignoradas,
    criadoEm: new Date().toISOString(),
    usuarioEmail,
  })
  const importacaoId = importacaoRef.id

  // Busca os mapas já existentes em lotes de até 30 (limite do operador
  // "in" do Firestore) — evita 1 consulta por mapa numa importação grande.
  const mapasAlvo = [...porMapa.keys()]
  const existentesPorMapa = new Map<string, Vale[]>()
  for (const grupoDeMapas of chunk(mapasAlvo, 30)) {
    const snap = await getDocs(query(valesCol, where('mapa', 'in', grupoDeMapas)))
    for (const d of snap.docs) {
      const linha = docData<Vale>(d)
      const grupo = existentesPorMapa.get(linha.mapa) ?? []
      grupo.push(linha)
      existentesPorMapa.set(linha.mapa, grupo)
    }
  }

  const lote = new LoteEscrita(db)
  let mapasNovos = 0
  let mapasAtualizados = 0
  const agora = new Date().toISOString()

  for (const [mapa, novasLinhas] of porMapa) {
    const existentes = existentesPorMapa.get(mapa) ?? []
    const isNovo = existentes.length === 0
    const anterior = existentes[0]
    const status: ValeStatus = anterior?.status ?? 'pendente'

    // Um campo só é preservado se ele foi corrigido manualmente — do
    // contrário, o valor novo da planilha entra normalmente (é assim que
    // a correção "gruda" na primeira vez que vier certo da Ambev também).
    const motoristaCorrigido = anterior?.motoristaCorrigido ?? false
    const ajudante1Corrigido = anterior?.ajudante1Corrigido ?? false
    const ajudante2Corrigido = anterior?.ajudante2Corrigido ?? false

    for (const l of existentes) {
      await lote.delete(doc(valesCol, l.id!))
    }

    for (let itemIndex = 0; itemIndex < novasLinhas.length; itemIndex++) {
      const l = novasLinhas[itemIndex]
      await lote.set(doc(valesCol), {
        ...l,
        motorista:    motoristaCorrigido ? anterior!.motorista    : l.motorista,
        codMotorista: motoristaCorrigido ? anterior!.codMotorista : l.codMotorista,
        ajudante1:    ajudante1Corrigido ? anterior!.ajudante1    : l.ajudante1,
        codAjudante1: ajudante1Corrigido ? anterior!.codAjudante1 : l.codAjudante1,
        ajudante2:    ajudante2Corrigido ? anterior!.ajudante2    : l.ajudante2,
        codAjudante2: ajudante2Corrigido ? anterior!.codAjudante2 : l.codAjudante2,
        motoristaCorrigido,
        ajudante1Corrigido,
        ajudante2Corrigido,
        status,
        importacaoId,
        itemIndex,
        criadoEm: agora,
      })
    }

    isNovo ? mapasNovos++ : mapasAtualizados++
  }

  await lote.commit()

  return { importacaoId, totalLinhas: linhas.length, mapasNovos, mapasAtualizados }
}

// ── Colaboradores (cadastro/roster do Promax) ───────────────────────────────

export interface ImportColaboradoresSummary {
  totalLinhas: number
  novos: number
  atualizados: number
}

// Importa/atualiza o cadastro casando pela matrícula (MATR — chave estável,
// e agora também o próprio ID do documento no Firestore). Uma matrícula que
// já existia tem os 6 campos substituídos pelo que veio na planilha nova
// (mesmo espírito do importVales); uma correção manual feita na tela (ex.:
// acertar um nome digitado errado) vale até a próxima vez que essa
// matrícula for reimportada.
export async function importColaboradores(linhas: ParsedColaborador[]): Promise<ImportColaboradoresSummary> {
  const snap = await getDocs(colaboradoresCol)
  const matriculasExistentes = new Set(snap.docs.map(d => d.id))
  const agora = new Date().toISOString()

  const lote = new LoteEscrita(db)
  let novos = 0
  let atualizados = 0

  for (const linha of linhas) {
    const ref = doc(colaboradoresCol, linha.matricula)
    if (matriculasExistentes.has(linha.matricula)) {
      // merge:true (sem criadoEm) preserva a data de criação original.
      await lote.set(ref, { ...linha, atualizadoEm: agora }, { merge: true })
      atualizados++
    } else {
      await lote.set(ref, { ...linha, criadoEm: agora, atualizadoEm: agora })
      novos++
    }
  }

  await lote.commit()
  return { totalLinhas: linhas.length, novos, atualizados }
}

export async function fetchColaboradores(): Promise<Colaborador[]> {
  const snap = await getDocs(query(colaboradoresCol, orderBy('nome')))
  return snap.docs.map(d => docData<Colaborador>(d))
}

// Edição manual (ex.: corrigir um nome que veio errado). `matricula` não é
// editável por aqui — é a chave (e o ID do documento) usada pra casar as
// reimportações.
export async function updateColaborador(id: string, patch: Partial<Omit<Colaborador, 'id' | 'matricula'>>): Promise<void> {
  await updateDoc(doc(colaboradoresCol, id), { ...patch, atualizadoEm: new Date().toISOString() })
}

export async function deleteColaborador(id: string): Promise<void> {
  await deleteDoc(doc(colaboradoresCol, id))
}

// ── Prazos por unidade (tela dentro de Importação) ──────────────────────────
// Cadastro manual — o prazo pra tratar no Promax não vem de nenhuma
// planilha, cada unidade (UNB da Ambev — ver Vale.unidade) define o seu.

export async function fetchPrazos(): Promise<Prazo[]> {
  const snap = await getDocs(query(prazosCol, orderBy('unidade')))
  return snap.docs.map(d => docData<Prazo>(d))
}

// Cria ou atualiza o prazo de uma unidade (unidade é a chave, e agora
// também o ID do documento — não faz sentido ter dois prazos pra mesma
// unidade).
export async function upsertPrazo(unidade: string, prazoDias: number): Promise<void> {
  const agora = new Date().toISOString()
  const ref = doc(prazosCol, unidade)
  const existente = await getDoc(ref)
  await setDoc(ref, {
    unidade,
    prazoDias,
    atualizadoEm: agora,
    criadoEm: existente.exists() ? existente.data().criadoEm : agora,
  })
}

export async function deletePrazo(id: string): Promise<void> {
  await deleteDoc(doc(prazosCol, id))
}

// ── Usuários (login — perfil de role/unidade) ───────────────────────────────
// A CRIAÇÃO da conta em si (Firebase Auth) fica em lib/criarUsuario.ts, que
// usa uma instância secundária do Firebase pra não derrubar a sessão de
// quem está logado — aqui é só o documento de perfil (usuarios/{uid}).

export async function fetchUsuarios(): Promise<Usuario[]> {
  const snap = await getDocs(query(usuariosCol, orderBy('nome')))
  return snap.docs.map(d => docData<Usuario>(d))
}

export async function fetchUsuarioPorId(uid: string): Promise<Usuario | null> {
  const snap = await getDoc(doc(usuariosCol, uid))
  return snap.exists() ? docData<Usuario>(snap) : null
}

export async function salvarPerfilUsuario(uid: string, dados: Omit<Usuario, 'id'>): Promise<void> {
  await setDoc(doc(usuariosCol, uid), dados)
}

export async function updateUsuario(uid: string, patch: Partial<Pick<Usuario, 'nome' | 'role' | 'unidade'>>): Promise<void> {
  await updateDoc(doc(usuariosCol, uid), patch)
}

// Remove só o acesso ao app (apaga o perfil) — não apaga a conta de login
// no Firebase Auth em si (isso precisa do painel do Firebase; ver tela de
// Usuários pra detalhe dessa limitação).
export async function deleteUsuarioPerfil(uid: string): Promise<void> {
  await deleteDoc(doc(usuariosCol, uid))
}
