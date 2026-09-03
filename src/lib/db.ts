import Dexie, { type Table } from 'dexie'
import type { Vale, Importacao, Tratativa, ValeStatus, Colaborador, Prazo } from '@/types'
import type { ParsedVale, ParsedColaborador } from './xlsx-parser'

// ── Camada de persistência local (IndexedDB via Dexie) ──────────────────────
// Isso substitui o Supabase do painel_multas enquanto o backend definitivo
// não é definido (ver conversa: evitar estourar o plano gratuito do Supabase
// com um 3º projeto). Os dados ficam só no navegador deste computador.
//
// Quando um backend real entrar (Postgres gerenciado, API própria, etc.),
// a ideia é trocar só este arquivo e os hooks que o consomem
// (useVales, useImportarVales) — as telas não devem precisar mudar.

class GestaoValesDB extends Dexie {
  vales!: Table<Vale, number>
  importacoes!: Table<Importacao, number>
  tratativas!: Table<Tratativa, number>
  colaboradores!: Table<Colaborador, number>
  prazos!: Table<Prazo, number>

  constructor() {
    super('gestao_vales_db')
    this.version(1).stores({
      vales: '++id, vale, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
    })
    // v2: coluna de status da tratativa (Pendente/Em Análise/Tratado).
    // Vales já importados antes disso ganham "pendente" por padrão.
    this.version(2).stores({
      vales: '++id, vale, status, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
    }).upgrade(tx =>
      tx.table('vales').toCollection().modify(v => { if (!v.status) v.status = 'pendente' }),
    )
    // v3: histórico de tratativas (status + follow-up), sempre agrupado por
    // MAPA — o número do vale pode mudar (reprovação/reaprovação no Promax),
    // o mapa não.
    this.version(3).stores({
      vales: '++id, vale, status, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
      tratativas: '++id, mapa, criadoEm',
    })
    // v4: cadastro de colaboradores (roster do Promax) — referência pra
    // conferir/corrigir nomes que vêm errados no relatório de vales. MATR é
    // a chave (índice único) usada pra casar reimportações.
    this.version(4).stores({
      vales: '++id, vale, status, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
      tratativas: '++id, mapa, criadoEm',
      colaboradores: '++id, &matricula, nome, filial, funcao, status',
    })
    // v5: motorista/ajudante corrigidos manualmente (ver corrigirPessoaVale)
    // passam a "grudar" numa reimportação — precisa de uma flag por campo
    // pra saber se foi corrigido. Vales importados antes disso ganham false
    // (não existia correção manual ainda, então não há o que preservar).
    this.version(5).stores({
      vales: '++id, vale, status, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
      tratativas: '++id, mapa, criadoEm',
      colaboradores: '++id, &matricula, nome, filial, funcao, status',
    }).upgrade(tx =>
      tx.table('vales').toCollection().modify(v => {
        if (v.motoristaCorrigido == null) v.motoristaCorrigido = false
        if (v.ajudante1Corrigido == null) v.ajudante1Corrigido = false
        if (v.ajudante2Corrigido == null) v.ajudante2Corrigido = false
        if (v.codMotorista === undefined) v.codMotorista = null
        if (v.codAjudante1 === undefined) v.codAjudante1 = null
        if (v.codAjudante2 === undefined) v.codAjudante2 = null
      }),
    )
    // v6: unidade (UNB) e Emissão Vale (pra calcular o prazo do Promax — ver
    // Prazo em types/index.ts e lib/prazo.ts) + cadastro de prazos por
    // unidade. Vales importados antes disso ganham unidade vazia/emissão
    // nula — o marcador de prazo mostra "—" pra eles até serem reimportados.
    this.version(6).stores({
      vales: '++id, vale, status, data, mapa, placa, motorista, itemTipo, acaoTransportadora, acao1Nivel, importacaoId',
      importacoes: '++id, criadoEm',
      tratativas: '++id, mapa, criadoEm',
      colaboradores: '++id, &matricula, nome, filial, funcao, status',
      prazos: '++id, &unidade',
    }).upgrade(tx =>
      tx.table('vales').toCollection().modify(v => {
        if (v.unidade === undefined) v.unidade = ''
        if (v.emissaoVale === undefined) v.emissaoVale = null
      }),
    )
  }
}

export const db = new GestaoValesDB()

// Um mapa pode ocupar várias linhas na tabela de vales (uma por item cobrado)
// e o número do vale nelas pode até mudar entre importações — a tratativa é
// sempre feita e consultada pelo mapa.
export async function fetchMapaGroup(mapa: string): Promise<Vale[]> {
  return db.vales.where('mapa').equals(mapa).sortBy('id')
}

export async function fetchTratativas(mapa: string): Promise<Tratativa[]> {
  const rows = await db.tratativas.where('mapa').equals(mapa).sortBy('criadoEm')
  return rows.reverse() // mais recente primeiro
}

// Registra uma tratativa (troca de status e/ou follow-up) e propaga o novo
// status para todas as linhas do mapa, numa transação só.
export async function registrarTratativa(
  mapa: string,
  statusNovo: ValeStatus,
  observacao: string,
  usuarioEmail: string | null,
): Promise<void> {
  await db.transaction('rw', db.vales, db.tratativas, async () => {
    const linhas = await db.vales.where('mapa').equals(mapa).toArray()
    const statusAnterior = linhas[0]?.status ?? 'pendente'

    await db.vales.where('mapa').equals(mapa).modify({ status: statusNovo })

    await db.tratativas.add({
      mapa,
      statusAnterior,
      statusNovo,
      observacao: observacao.trim() || null,
      usuarioEmail,
      criadoEm: new Date().toISOString(),
    })
  })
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

  await db.vales.where('mapa').equals(mapa).modify(patch)
}

// Remove a proteção contra reimportação de um campo corrigido (não mexe no
// nome/código atual, só desmarca a flag) — a próxima importação dessa
// planilha volta a preencher esse campo com o que vier da Ambev.
export async function restaurarPessoaVale(mapa: string, campo: PessoaVeloCampo): Promise<void> {
  const flag = `${campo}Corrigido` as const
  await db.vales.where('mapa').equals(mapa).modify({ [flag]: false })
}

// Títulos de boleto distintos que já existem na base — alimenta o checklist
// do filtro por Título na tabela de vales (ver TituloFilterButton.tsx),
// igual ao autofiltro do Excel listando os valores que aparecem na coluna.
export async function fetchTitulosDistintos(): Promise<string[]> {
  const todos = await db.vales.toArray()
  const distintos = new Set<string>()
  for (const v of todos) {
    if (v.titulo) distintos.add(v.titulo)
  }
  return [...distintos].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

export interface ImportSummary {
  importacaoId: number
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
  return db.transaction('rw', db.vales, db.importacoes, async () => {
    const porMapa = new Map<string, ParsedVale[]>()
    for (const linha of linhas) {
      const grupo = porMapa.get(linha.mapa) ?? []
      grupo.push(linha)
      porMapa.set(linha.mapa, grupo)
    }

    const importacaoId = (await db.importacoes.add({
      arquivoNome,
      totalLinhas: linhas.length,
      ignoradas,
      criadoEm: new Date().toISOString(),
      usuarioEmail,
    })) as number

    let mapasNovos = 0
    let mapasAtualizados = 0

    for (const [mapa, novasLinhas] of porMapa) {
      const existentes = await db.vales.where('mapa').equals(mapa).toArray()
      const isNovo = existentes.length === 0
      const anterior = existentes[0]
      const status: ValeStatus = anterior?.status ?? 'pendente'

      // Um campo só é preservado se ele foi corrigido manualmente — do
      // contrário, o valor novo da planilha entra normalmente (é assim que
      // a correção "gruda" na primeira vez que vier certo da Ambev também).
      const motoristaCorrigido = anterior?.motoristaCorrigido ?? false
      const ajudante1Corrigido = anterior?.ajudante1Corrigido ?? false
      const ajudante2Corrigido = anterior?.ajudante2Corrigido ?? false

      if (!isNovo) {
        await db.vales.where('mapa').equals(mapa).delete()
      }
      await db.vales.bulkAdd(novasLinhas.map(l => ({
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
        criadoEm: new Date().toISOString(),
      })))

      isNovo ? mapasNovos++ : mapasAtualizados++
    }

    return { importacaoId, totalLinhas: linhas.length, mapasNovos, mapasAtualizados }
  })
}

// ── Colaboradores (cadastro/roster do Promax) ───────────────────────────────

export interface ImportColaboradoresSummary {
  totalLinhas: number
  novos: number
  atualizados: number
}

// Importa/atualiza o cadastro casando pela matrícula (MATR — chave estável).
// Uma matrícula que já existia tem os 6 campos substituídos pelo que veio
// na planilha nova (mesmo espírito do importVales); uma correção manual
// feita na tela (ex.: acertar um nome digitado errado) vale até a próxima
// vez que essa matrícula for reimportada.
export async function importColaboradores(linhas: ParsedColaborador[]): Promise<ImportColaboradoresSummary> {
  return db.transaction('rw', db.colaboradores, async () => {
    const existentes = await db.colaboradores.toArray()
    const porMatricula = new Map(existentes.map(c => [c.matricula, c]))
    const agora = new Date().toISOString()

    let novos = 0
    let atualizados = 0

    for (const linha of linhas) {
      const atual = porMatricula.get(linha.matricula)
      if (atual) {
        await db.colaboradores.update(atual.id!, { ...linha, atualizadoEm: agora })
        atualizados++
      } else {
        await db.colaboradores.add({ ...linha, criadoEm: agora, atualizadoEm: agora })
        novos++
      }
    }

    return { totalLinhas: linhas.length, novos, atualizados }
  })
}

export async function fetchColaboradores(): Promise<Colaborador[]> {
  return db.colaboradores.orderBy('nome').toArray()
}

// Edição manual (ex.: corrigir um nome que veio errado). `matricula` não é
// editável por aqui — é a chave usada pra casar as reimportações.
export async function updateColaborador(id: number, patch: Partial<Omit<Colaborador, 'id' | 'matricula'>>): Promise<void> {
  await db.colaboradores.update(id, { ...patch, atualizadoEm: new Date().toISOString() })
}

export async function deleteColaborador(id: number): Promise<void> {
  await db.colaboradores.delete(id)
}

// ── Prazos por unidade (tela dentro de Importação) ──────────────────────────
// Cadastro manual — o prazo pra tratar no Promax não vem de nenhuma
// planilha, cada unidade (UNB da Ambev — ver Vale.unidade) define o seu.

export async function fetchPrazos(): Promise<Prazo[]> {
  return db.prazos.orderBy('unidade').toArray()
}

// Unidades que já apareceram em algum vale importado — alimenta a sugestão
// (datalist) no formulário de cadastro de prazo, pra reduzir risco de
// digitar a unidade errada e o prazo nunca casar com nenhum vale.
export async function fetchUnidadesDistintas(): Promise<string[]> {
  const todos = await db.vales.toArray()
  const distintas = new Set<string>()
  for (const v of todos) {
    if (v.unidade) distintas.add(v.unidade)
  }
  return [...distintas].sort((a, b) => a.localeCompare(b))
}

// Cria ou atualiza o prazo de uma unidade (unidade é a chave — não faz
// sentido ter dois prazos pra mesma unidade).
export async function upsertPrazo(unidade: string, prazoDias: number): Promise<void> {
  const agora = new Date().toISOString()
  const existente = await db.prazos.where('unidade').equals(unidade).first()
  if (existente) {
    await db.prazos.update(existente.id!, { prazoDias, atualizadoEm: agora })
  } else {
    await db.prazos.add({ unidade, prazoDias, criadoEm: agora, atualizadoEm: agora })
  }
}

export async function deletePrazo(id: number): Promise<void> {
  await db.prazos.delete(id)
}
