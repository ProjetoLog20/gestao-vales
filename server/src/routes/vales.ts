import { Router } from 'express'
import { db, transacao } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { assertUnidadeOwnership, assertPodeUsarUnidade, unidadeParaFiltro, condicaoUnidadeIn, condicaoCasosIn } from '../lib/autorizacao.js'
import { valeFromRow } from '../lib/mapeamento.js'
import type { ParsedVale, ValeStatus, Assinatura } from '../types.js'

export const valesRouter = Router()
valesRouter.use(requireAuth)

type ValeRow = Parameters<typeof valeFromRow>[0]

function chunk<T>(arr: T[], tamanho: number): T[][] {
  const partes: T[][] = []
  for (let i = 0; i < arr.length; i += tamanho) partes.push(arr.slice(i, i + tamanho))
  return partes
}

function toArray(v: unknown): string[] {
  if (v == null) return []
  return Array.isArray(v) ? v.map(String) : [String(v)]
}

const ASSINATURAS: Assinatura[] = ['ok', 'nok', 'recusou', 'na']

// Campos de pessoa editáveis num mapa — lista fechada: o nome da coluna vem
// daqui, nunca direto da URL (evita injeção de SQL).
const CAMPOS_PESSOA = {
  motorista: { nome: 'motorista', codigo: 'cod_motorista', flag: 'motorista_corrigido' },
  ajudante1: { nome: 'ajudante1', codigo: 'cod_ajudante1', flag: 'ajudante1_corrigido' },
  ajudante2: { nome: 'ajudante2', codigo: 'cod_ajudante2', flag: 'ajudante2_corrigido' },
} as const
type CampoPessoa = keyof typeof CAMPOS_PESSOA

function campoPessoa(valor: string): (typeof CAMPOS_PESSOA)[CampoPessoa] {
  if (!(valor in CAMPOS_PESSOA)) throw new HttpError(400, 'Campo inválido.')
  return CAMPOS_PESSOA[valor as CampoPessoa]
}

// "mapa" sozinho não identifica um caso — o número vem do Ambev/Promax e
// pode se repetir em unidades diferentes (ex.: Camaçari e Beltrão com o
// mesmo mapa). "unidade" vem sempre do cliente (que já tem o valor certo, via
// MapaResumo) e é conferida contra o caller ANTES de qualquer consulta.
function exigirUnidadeDoBody(unidade: unknown): string {
  if (!unidade || typeof unidade !== 'string') throw new HttpError(400, 'Informe a unidade do mapa.')
  return unidade
}

// ── GET /api/vales ───────────────────────────────────────────────────────
// Devolve Vale[] CRUS (não agregados por mapa) — o front faz
// matchesMapa/toMapaResumo em cima disso (ver src/hooks/useVales.ts).
// Prioridade do pré-filtro: título > período > "só em aberto" (só quando
// nada do resto foi escolhido) > sem restrição (exceto a de unidade, que é
// sempre aplicada).
valesRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const titulos = toArray(req.query.titulo)
  const dateFrom = req.query.dateFrom as string | undefined
  const dateTo = req.query.dateTo as string | undefined
  const somenteAbertos = req.query.somenteAbertos === '1'
  // O front já tem um filtro explícito de Status/Assinatura marcado — nesse
  // caso a otimização "só em aberto" não deve restringir a consulta.
  const temFiltroStatusOuAssinatura = req.query.temFiltro === '1'

  const condicoes: string[] = []
  const params: (string | string[])[] = []
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }

  if (titulos.length > 0) {
    condicoes.push('titulo = ANY(?)')
    params.push(titulos)
  } else {
    if (dateFrom) { condicoes.push('data >= ?'); params.push(dateFrom) }
    if (dateTo) { condicoes.push('data <= ?'); params.push(dateTo) }
    if (!dateFrom && !dateTo && somenteAbertos && !temFiltroStatusOuAssinatura) {
      // "abono_futuro" entra aqui também: o vale continua compondo o boleto
      // que já faturou, e também aparece na subpágina Abono Futuro.
      condicoes.push(`status IN ('pendente', 'em_analise', 'abono_futuro')`)
    }
  }
  const where = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : ''
  const rows = await db.all<ValeRow>(`SELECT * FROM vales ${where} ORDER BY id`, ...params)
  res.json(rows.map(valeFromRow))
}))

// ── GET /api/vales/mapa/:mapa ────────────────────────────────────────────
// `?unidade=` é obrigatório: "mapa" sozinho pode coincidir entre unidades
// diferentes (ver exigirUnidadeDoBody acima).
valesRouter.get('/mapa/:mapa', rota(async (req, res) => {
  const unidade = exigirUnidadeDoBody(req.query.unidade)
  assertUnidadeOwnership(req.caller!, unidade)
  const rows = await db.all<ValeRow>('SELECT * FROM vales WHERE mapa = ? AND unidade = ? ORDER BY item_index', req.params.mapa, unidade)
  res.json(rows.map(valeFromRow))
}))

// ── GET /api/vales/titulos ───────────────────────────────────────────────
// `?unidade=` restringe a UMA unidade específica (funil de Título na Gestão
// de Vales — ver TituloFilterButton.tsx). Sem o parâmetro, tudo que o caller
// enxerga.
valesRouter.get('/titulos', rota(async (req, res) => {
  const unidadeParam = req.query.unidade as string | undefined
  let rows: { titulo: string }[]
  if (unidadeParam) {
    assertPodeUsarUnidade(req.caller!, unidadeParam)
    rows = await db.all('SELECT DISTINCT titulo FROM vales WHERE unidade = ? AND titulo IS NOT NULL', unidadeParam)
  } else {
    const unidades = unidadeParaFiltro(req.caller!)
    if (unidades != null) {
      const cond = condicaoUnidadeIn(unidades)
      rows = await db.all(`SELECT DISTINCT titulo FROM vales WHERE ${cond.sql} AND titulo IS NOT NULL`, ...cond.params)
    } else {
      rows = await db.all('SELECT DISTINCT titulo FROM vales WHERE titulo IS NOT NULL')
    }
  }
  const titulos = rows.map(r => r.titulo).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  res.json(titulos)
}))

// ── GET /api/vales/unidades ───────────────────────────────────────────────
valesRouter.get('/unidades', requireAdmin, rota(async (_req, res) => {
  const rows = await db.all<{ unidade: string }>('SELECT DISTINCT unidade FROM vales')
  res.json(rows.map(r => r.unidade).sort((a, b) => a.localeCompare(b)))
}))

// ── GET /api/vales/ultimo-faturamento ────────────────────────────────────
// Data do vale mais recente que já tem título (boleto) nessa unidade — tudo
// com Data POSTERIOR a essa é "ciclo aberto". "unidade" com uma só unidade
// usa a própria; admin ou 2+ unidades precisam escolher.
valesRouter.get('/ultimo-faturamento', rota(async (req, res) => {
  let unidade: string
  if (req.caller!.role === 'admin' || req.caller!.unidades.length > 1) {
    unidade = String(req.query.unidade ?? '')
    if (!unidade) throw new HttpError(400, 'Selecione uma unidade.')
    assertPodeUsarUnidade(req.caller!, unidade)
  } else {
    unidade = req.caller!.unidades[0] ?? ''
  }
  const row = await db.get<{ data: string | null }>('SELECT MAX(data) as data FROM vales WHERE unidade = ? AND titulo IS NOT NULL', unidade)
  res.json({ unidade, data: row?.data ?? null })
}))

// ── PUT /api/vales/mapa/:mapa/assinatura ─────────────────────────────────
valesRouter.put('/mapa/:mapa/assinatura', rota(async (req, res) => {
  const { assinatura, unidade } = req.body as { assinatura: Assinatura; unidade: string }
  if (!ASSINATURAS.includes(assinatura)) throw new HttpError(400, 'Assinatura inválida.')
  assertUnidadeOwnership(req.caller!, exigirUnidadeDoBody(unidade))
  await db.run('UPDATE vales SET assinatura = ? WHERE mapa = ? AND unidade = ?', assinatura, req.params.mapa, unidade)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/pessoa/:campo ──────────────────────────────
// `colaborador` vem do corpo (null = limpar, só válido pra ajudante).
valesRouter.put('/mapa/:mapa/pessoa/:campo', rota(async (req, res) => {
  const campo = campoPessoa(req.params.campo)
  const colaborador = req.body.colaborador as { nome: string; promax: string } | null
  const unidade = exigirUnidadeDoBody(req.body.unidade)
  assertUnidadeOwnership(req.caller!, unidade)

  const nome = colaborador?.nome.toUpperCase() ?? null
  const codigo = colaborador?.promax ?? null
  // motorista é NOT NULL: "limpar" vira texto vazio.
  const nomeGravado = campo.nome === 'motorista' ? (nome ?? '') : nome
  await db.run(`UPDATE vales SET ${campo.nome} = ?, ${campo.codigo} = ?, ${campo.flag} = 1 WHERE mapa = ? AND unidade = ?`,
    nomeGravado, codigo, req.params.mapa, unidade)
  res.json({ ok: true })
}))

// ── DELETE /api/vales/mapa/:mapa/pessoa/:campo ───────────────────────────
valesRouter.delete('/mapa/:mapa/pessoa/:campo', rota(async (req, res) => {
  const campo = campoPessoa(req.params.campo)
  const unidade = exigirUnidadeDoBody(req.query.unidade)
  assertUnidadeOwnership(req.caller!, unidade)
  await db.run(`UPDATE vales SET ${campo.flag} = 0 WHERE mapa = ? AND unidade = ?`, req.params.mapa, unidade)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/ginfo ──────────────────────────────────────
// Marca/desmarca "já lançado no Ginfo" — automático ao exportar, mas também
// editável à mão.
valesRouter.put('/mapa/:mapa/ginfo', rota(async (req, res) => {
  const { lancado, unidade } = req.body as { lancado: boolean; unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidadeDoBody(unidade))
  await db.run('UPDATE vales SET lancado_ginfo = ?, lancado_ginfo_em = ? WHERE mapa = ? AND unidade = ?',
    lancado ? 1 : 0, lancado ? new Date().toISOString() : null, req.params.mapa, unidade)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/observacao ─────────────────────────────────
// Observação manual pro export do Ginfo — null/vazio volta ao automático.
valesRouter.put('/mapa/:mapa/observacao', rota(async (req, res) => {
  const { observacao, unidade } = req.body as { observacao: string | null; unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidadeDoBody(unidade))
  await db.run('UPDATE vales SET observacao_manual = ? WHERE mapa = ? AND unidade = ?', observacao?.trim() || null, req.params.mapa, unidade)
  res.json({ ok: true })
}))

// ── POST /api/vales/import ───────────────────────────────────────────────
// Agrupa por mapa, preserva status/assinatura/campos corrigidos manualmente
// num mapa que já existia, substitui o resto pelo que veio na planilha nova.
// Liberado pra qualquer usuário logado — cada unidade importa a própria
// planilha. A unidade é escolhida no front (ImportacaoPage.tsx), não lida da
// planilha, e vale para todas as linhas do arquivo.
//
// O número do mapa vem do Ambev/Promax e PODE se repetir em unidades
// diferentes (ex.: o mesmo mapa em Camaçari e em Beltrão) — não é um
// impeditivo nem um erro: são casos distintos. Por isso o "mapa que já
// existia" considerado aqui é sempre o par (mapa, unidade) — nunca o mapa
// isolado — senão reimportar um mapa que coincide com o de outra unidade
// apagaria e roubaria as linhas dela.
const COLUNAS_INSERT = [
  'vale', 'unidade', 'status', 'assinatura', 'data', 'emissao_vale', 'mapa', 'placa',
  'motorista', 'cod_motorista', 'ajudante1', 'cod_ajudante1', 'ajudante2', 'cod_ajudante2',
  'motorista_corrigido', 'ajudante1_corrigido', 'ajudante2_corrigido',
  'valor', 'item_tipo', 'qtde_saida', 'qtde_retorno', 'item',
  'acao_transportadora', 'acao1_nivel', 'justificativa_tp', 'justificativa_ambev',
  'titulo', 'data_vencimento', 'importacao_id', 'item_index', 'criado_em',
  'lancado_ginfo', 'lancado_ginfo_em', 'observacao_manual',
] as const
// PostgreSQL aceita até 65535 parâmetros por comando: 34 colunas × 500 linhas.
const LINHAS_POR_INSERT = 500

valesRouter.post('/import', rota(async (req, res) => {
  const { linhas, arquivoNome, ignoradas, unidade } = req.body as {
    linhas: ParsedVale[]; arquivoNome: string; ignoradas: number; unidade: string
  }

  if (!Array.isArray(linhas)) throw new HttpError(400, 'Planilha sem linhas.')
  if (!unidade || !(await db.get('SELECT 1 FROM unidades WHERE nome = ?', unidade))) {
    throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  }
  assertPodeUsarUnidade(req.caller!, unidade, 'Você só pode importar pra uma das suas unidades.')

  const porMapa = new Map<string, ParsedVale[]>()
  for (const linha of linhas) {
    linha.unidade = unidade
    const grupo = porMapa.get(linha.mapa) ?? []
    grupo.push(linha)
    porMapa.set(linha.mapa, grupo)
  }
  const mapas = [...porMapa.keys()]
  const agora = new Date().toISOString()

  const resultado = await transacao(async t => {
    // Estado anterior de cada mapa que já existe NESTA unidade (1ª linha
    // basta: status, assinatura e flags são iguais em todas as linhas do
    // mapa). Escopado por unidade de propósito — um mapa com o mesmo número
    // em outra unidade é um caso totalmente à parte, nunca tratado aqui.
    const anteriores = await t.all<ValeRow>(
      'SELECT DISTINCT ON (mapa) * FROM vales WHERE mapa = ANY(?) AND unidade = ? ORDER BY mapa, item_index', mapas, unidade)
    const anteriorPorMapa = new Map(anteriores.map(a => [a.mapa, a]))

    const importacao = await t.get<{ id: number }>(
      'INSERT INTO importacoes (arquivo_nome, total_linhas, ignoradas, criado_em, usuario_email) VALUES (?, ?, ?, ?, ?) RETURNING id',
      arquivoNome, linhas.length, ignoradas, agora, req.caller!.email)
    const importacaoId = importacao!.id

    // Só apaga as linhas dessa MESMA unidade — um mapa igual em outra
    // unidade não é tocado (ver comentário acima).
    await t.run('DELETE FROM vales WHERE mapa = ANY(?) AND unidade = ?', mapas, unidade)

    const registros: (string | number | null)[][] = []
    for (const [mapa, novasLinhas] of porMapa) {
      const anterior = anteriorPorMapa.get(mapa)
      const status: ValeStatus = (anterior?.status as ValeStatus) ?? 'pendente'
      const assinatura: Assinatura = (anterior?.assinatura as Assinatura) ?? 'nok'
      const motoristaCorrigido = anterior?.motorista_corrigido ?? 0
      const ajudante1Corrigido = anterior?.ajudante1_corrigido ?? 0
      const ajudante2Corrigido = anterior?.ajudante2_corrigido ?? 0
      // "Lançado no Ginfo" e a observação manual também se preservam.
      const lancadoGinfo = anterior?.lancado_ginfo ?? 0
      const lancadoGinfoEm = anterior?.lancado_ginfo_em ?? null
      const observacaoManual = anterior?.observacao_manual ?? null

      novasLinhas.forEach((l, itemIndex) => {
        registros.push([
          l.vale, l.unidade, status, assinatura, l.data, l.emissaoVale, l.mapa, l.placa,
          motoristaCorrigido ? anterior!.motorista : l.motorista,
          motoristaCorrigido ? anterior!.cod_motorista : l.codMotorista,
          ajudante1Corrigido ? anterior!.ajudante1 : l.ajudante1,
          ajudante1Corrigido ? anterior!.cod_ajudante1 : l.codAjudante1,
          ajudante2Corrigido ? anterior!.ajudante2 : l.ajudante2,
          ajudante2Corrigido ? anterior!.cod_ajudante2 : l.codAjudante2,
          motoristaCorrigido, ajudante1Corrigido, ajudante2Corrigido,
          l.valor, l.itemTipo, l.qtdeSaida, l.qtdeRetorno, l.item,
          l.acaoTransportadora, l.acao1Nivel, l.justificativaTp, l.justificativaAmbev,
          l.titulo, l.dataVencimento, importacaoId, itemIndex, agora,
          lancadoGinfo, lancadoGinfoEm, observacaoManual,
        ])
      })
    }

    const linhaPlaceholders = `(${COLUNAS_INSERT.map(() => '?').join(',')})`
    for (const parte of chunk(registros, LINHAS_POR_INSERT)) {
      await t.run(
        `INSERT INTO vales (${COLUNAS_INSERT.join(', ')}) VALUES ${parte.map(() => linhaPlaceholders).join(',')}`,
        ...parte.flat())
    }

    const mapasAtualizados = anteriores.length
    return { importacaoId: String(importacaoId), totalLinhas: linhas.length, mapasNovos: mapas.length - mapasAtualizados, mapasAtualizados }
  })

  res.json(resultado)
}))

// ── DELETE /api/vales ─────────────────────────────────────────────────────
// Apaga vales — por período (coluna "Data") OU pela lista de casos marcados
// na tabela (`casosSelecionados`, pares mapa+unidade — ver condicaoCasosIn:
// "mapa" sozinho pode coincidir entre unidades diferentes). Admin only;
// unidade é opcional no modo período (sem ela, apaga o período em TODAS as
// unidades). Arrasta junto tratativas/abonos futuros (pelo par mapa+unidade)
// e notas de débito (pelo título).
valesRouter.delete('/', requireAdmin, rota(async (req, res) => {
  const { dateFrom, dateTo, unidade, incluirSemData, casosSelecionados } = req.body as {
    dateFrom?: string; dateTo?: string; unidade?: string; incluirSemData?: boolean
    casosSelecionados?: { mapa: string; unidade: string }[]
  }

  let where: string
  let params: string[]
  if (casosSelecionados && casosSelecionados.length > 0) {
    const cond = condicaoCasosIn(casosSelecionados)
    where = `WHERE ${cond.sql}`
    params = cond.params
  } else {
    if (!dateFrom || !dateTo) throw new HttpError(400, 'Informe o período (de/até) ou selecione os vales na tabela.')
    // "data >= ? AND data <= ?" nunca bate com NULL — vale sem Data só é
    // apagado por período com essa opção.
    const condicaoData = incluirSemData
      ? "((data >= ? AND data <= ?) OR data IS NULL OR data = '')"
      : '(data >= ? AND data <= ?)'
    const condicoes = [condicaoData]
    params = [dateFrom, dateTo]
    if (unidade) { condicoes.push('unidade = ?'); params.push(unidade) }
    where = `WHERE ${condicoes.join(' AND ')}`
  }

  const resultado = await transacao(async t => {
    const casos = await t.all<{ mapa: string; unidade: string }>(`SELECT DISTINCT mapa, unidade FROM vales ${where}`, ...params)
    const titulos = (await t.all<{ titulo: string }>(`SELECT DISTINCT titulo FROM vales ${where} AND titulo IS NOT NULL`, ...params)).map(r => r.titulo)

    const vales = await t.run(`DELETE FROM vales ${where}`, ...params)
    // Só apaga o que ficou sem nenhum vale: um título (boleto) tem vários
    // mapas, e apagar alguns deles não pode desfazer o fechamento da Nota
    // de Débito do título inteiro. Escopado por (mapa, unidade): um mapa que
    // coincide em outra unidade (fora do escopo deste delete) não pode ter
    // o histórico dela apagado por engano.
    let tratativas = 0
    let abonosFuturos = 0
    if (casos.length > 0) {
      const cond = condicaoCasosIn(casos)
      tratativas = await t.run(
        `DELETE FROM tratativas x WHERE (${cond.sql}) AND NOT EXISTS (SELECT 1 FROM vales v WHERE v.mapa = x.mapa AND v.unidade = x.unidade)`,
        ...cond.params)
      abonosFuturos = await t.run(
        `DELETE FROM abonos_futuros x WHERE (${cond.sql}) AND NOT EXISTS (SELECT 1 FROM vales v WHERE v.mapa = x.mapa AND v.unidade = x.unidade)`,
        ...cond.params)
    }
    const notasDebito = titulos.length > 0 ? await t.run(
      'DELETE FROM notas_debito x WHERE x.titulo = ANY(?) AND NOT EXISTS (SELECT 1 FROM vales v WHERE v.titulo = x.titulo)', titulos) : 0
    return { vales, tratativas, abonosFuturos, notasDebito }
  })

  res.json(resultado)
}))
