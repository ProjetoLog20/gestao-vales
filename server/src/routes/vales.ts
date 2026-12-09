import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { assertUnidadeOwnership, unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { valeFromRow } from '../lib/mapeamento.js'
import type { ParsedVale, ValeStatus, Assinatura } from '../types.js'

export const valesRouter = Router()
valesRouter.use(requireAuth)

function chunk<T>(arr: T[], tamanho: number): T[][] {
  const partes: T[][] = []
  for (let i = 0; i < arr.length; i += tamanho) partes.push(arr.slice(i, i + tamanho))
  return partes
}

function toArray(v: unknown): string[] {
  if (v == null) return []
  return Array.isArray(v) ? v.map(String) : [String(v)]
}

// ── GET /api/vales ───────────────────────────────────────────────────────
// Devolve Vale[] CRUS (não agregados por mapa) — o front continua fazendo
// matchesMapa/toMapaResumo em cima disso (ver src/hooks/useVales.ts), que já
// cobre o filtro completo (vale/mapa/placa/motorista/status efetivo/
// assinatura efetiva/item/ação/data/título). Aqui só entra o que já era
// pré-filtro no Firestore, pelos MESMOS critérios de prioridade de antes:
// título > período > "só em aberto" (só quando nada do resto foi escolhido)
// > sem restrição (exceto a de unidade, que é sempre aplicada).
valesRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const titulos = toArray(req.query.titulo)
  const dateFrom = req.query.dateFrom as string | undefined
  const dateTo = req.query.dateTo as string | undefined
  const somenteAbertos = req.query.somenteAbertos === '1'
  // Sinaliza que o front já tem um filtro explícito de Status/Assinatura
  // marcado — nesse caso a otimização "só em aberto" não deve restringir a
  // consulta (ver comentário equivalente em useVales.ts original).
  const temFiltroStatusOuAssinatura = req.query.temFiltro === '1'

  let rows: unknown[]

  if (titulos.length > 0) {
    const grupos = chunk(titulos, 500) // SQLite "IN" não tem limite de 30 como o Firestore, mas evita SQL gigante
    const todas: unknown[] = []
    for (const grupo of grupos) {
      const placeholders = grupo.map(() => '?').join(',')
      const params: (string | number)[] = [...grupo]
      let sql = `SELECT * FROM vales WHERE titulo IN (${placeholders})`
      if (unidades != null) { const cond = condicaoUnidadeIn(unidades); sql += ` AND ${cond.sql}`; params.push(...cond.params) }
      todas.push(...db.prepare(sql).all(...params))
    }
    rows = todas
  } else {
    const condicoes: string[] = []
    const params: (string | number)[] = []
    if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }
    if (dateFrom) { condicoes.push('data >= ?'); params.push(dateFrom) }
    if (dateTo) { condicoes.push('data <= ?'); params.push(dateTo) }
    if (!dateFrom && !dateTo && somenteAbertos && !temFiltroStatusOuAssinatura) {
      // "abono_futuro" entra aqui também: o vale continua compondo o boleto
      // que já faturou (não some da gestão do dia a dia), só que também
      // precisa aparecer na subpágina Abono Futuro pra gerir o saldo a
      // recuperar — as duas telas mostram o mesmo mapa, por motivos
      // diferentes (ver ValesPage.tsx / AbonoFuturoPage.tsx).
      condicoes.push(`status IN ('pendente', 'em_analise', 'abono_futuro')`)
    }
    const where = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : ''
    rows = db.prepare(`SELECT * FROM vales ${where}`).all(...params)
  }

  res.json((rows as Parameters<typeof valeFromRow>[0][]).map(valeFromRow))
}))

// ── GET /api/vales/mapa/:mapa ────────────────────────────────────────────
valesRouter.get('/mapa/:mapa', rota(async (req, res) => {
  const rows = db.prepare('SELECT * FROM vales WHERE mapa = ? ORDER BY item_index')
    .all(req.params.mapa) as Parameters<typeof valeFromRow>[0][]
  if (rows.length > 0) assertUnidadeOwnership(req.caller!, rows[0].unidade)
  res.json(rows.map(valeFromRow))
}))

// ── GET /api/vales/titulos ───────────────────────────────────────────────
// `?unidade=` restringe a UMA unidade específica (usado pelo funil de Título
// na tela de Gestão de Vales — ver TituloFilterButton.tsx: o front só chama
// isso quando já tem uma "unidade em foco" escolhida, pra admin/usuário com
// 2+ unidades nunca ver títulos de todas misturados sem pedir). Sem o
// parâmetro, mantém o comportamento de sempre (tudo que o caller enxerga).
valesRouter.get('/titulos', rota(async (req, res) => {
  const unidadeParam = req.query.unidade as string | undefined
  let rows: { titulo: string }[]
  if (unidadeParam) {
    if (req.caller!.role !== 'admin' && !req.caller!.unidades.includes(unidadeParam)) {
      throw new HttpError(403, 'Essa unidade não é sua.')
    }
    rows = db.prepare('SELECT DISTINCT titulo FROM vales WHERE unidade = ? AND titulo IS NOT NULL').all(unidadeParam) as { titulo: string }[]
  } else {
    const unidades = unidadeParaFiltro(req.caller!)
    if (unidades != null) {
      const cond = condicaoUnidadeIn(unidades)
      rows = db.prepare(`SELECT DISTINCT titulo FROM vales WHERE ${cond.sql} AND titulo IS NOT NULL`).all(...cond.params) as { titulo: string }[]
    } else {
      rows = db.prepare('SELECT DISTINCT titulo FROM vales WHERE titulo IS NOT NULL').all() as { titulo: string }[]
    }
  }
  const titulos = rows.map(r => r.titulo).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  res.json(titulos)
}))

// ── GET /api/vales/unidades ───────────────────────────────────────────────
// Admin-only de verdade aqui (ver comentário no plano — antes só funcionava
// "por acidente" protegido pela rota /importacao ser adminOnly no front).
valesRouter.get('/unidades', requireAdmin, rota(async (_req, res) => {
  const rows = db.prepare('SELECT DISTINCT unidade FROM vales').all() as { unidade: string }[]
  res.json(rows.map(r => r.unidade).sort((a, b) => a.localeCompare(b)))
}))

// ── GET /api/vales/ultimo-faturamento ────────────────────────────────────
// Data do vale mais recente que já tem título (boleto) nessa unidade — a
// Ambev fatura em ciclos, e um vale abonado nunca gera título (ver
// lib/vale-abono.ts), então essa é a única forma confiável de achar onde um
// ciclo terminou e o próximo começou: tudo com Data POSTERIOR a essa é
// "ciclo aberto" (ver resumo por status na tela — ValesPage.tsx). "unidade"
// sempre usa a própria; admin precisa escolher uma (não faz sentido somar
// ciclos de faturamento de unidades diferentes).
valesRouter.get('/ultimo-faturamento', rota(async (req, res) => {
  let unidade: string
  if (req.caller!.role === 'admin' || req.caller!.unidades.length > 1) {
    unidade = String(req.query.unidade ?? '')
    if (!unidade) throw new HttpError(400, 'Selecione uma unidade.')
    if (req.caller!.role !== 'admin' && !req.caller!.unidades.includes(unidade)) {
      throw new HttpError(403, 'Essa unidade não é sua.')
    }
  } else {
    unidade = req.caller!.unidades[0] ?? ''
  }
  const row = db.prepare("SELECT MAX(data) as data FROM vales WHERE unidade = ? AND titulo IS NOT NULL")
    .get(unidade) as { data: string | null }
  res.json({ unidade, data: row.data })
}))

// ── PUT /api/vales/mapa/:mapa/assinatura ─────────────────────────────────
valesRouter.put('/mapa/:mapa/assinatura', rota(async (req, res) => {
  const { assinatura } = req.body as { assinatura: Assinatura }
  const existente = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(req.params.mapa) as { unidade: string } | undefined
  if (existente) assertUnidadeOwnership(req.caller!, existente.unidade)
  db.prepare('UPDATE vales SET assinatura = ? WHERE mapa = ?').run(assinatura, req.params.mapa)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/pessoa/:campo ──────────────────────────────
// `colaborador` vem do corpo (null = limpar, só válido pra ajudante) — o
// nome chega já em caixa alta (ver xlsx-parser/ValesTable originais), mas
// força de novo aqui pra não depender do front mandar certo.
valesRouter.put('/mapa/:mapa/pessoa/:campo', rota(async (req, res) => {
  const campo = req.params.campo as 'motorista' | 'ajudante1' | 'ajudante2'
  const colaborador = req.body.colaborador as { nome: string; promax: string } | null

  const existente = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(req.params.mapa) as { unidade: string } | undefined
  if (existente) assertUnidadeOwnership(req.caller!, existente.unidade)

  const nome = colaborador?.nome.toUpperCase() ?? null
  const codigo = colaborador?.promax ?? null
  const patch = campo === 'motorista'
    ? { motorista: nome ?? '', cod_motorista: codigo, motorista_corrigido: 1 }
    : campo === 'ajudante1'
      ? { ajudante1: nome, cod_ajudante1: codigo, ajudante1_corrigido: 1 }
      : { ajudante2: nome, cod_ajudante2: codigo, ajudante2_corrigido: 1 }

  const colunas = Object.keys(patch)
  const sql = `UPDATE vales SET ${colunas.map(c => `${c} = ?`).join(', ')} WHERE mapa = ?`
  db.prepare(sql).run(...Object.values(patch), req.params.mapa)
  res.json({ ok: true })
}))

// ── DELETE /api/vales/mapa/:mapa/pessoa/:campo ───────────────────────────
valesRouter.delete('/mapa/:mapa/pessoa/:campo', rota(async (req, res) => {
  const campo = req.params.campo as 'motorista' | 'ajudante1' | 'ajudante2'
  const existente = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(req.params.mapa) as { unidade: string } | undefined
  if (existente) assertUnidadeOwnership(req.caller!, existente.unidade)
  const flag = `${campo}_corrigido`
  db.prepare(`UPDATE vales SET ${flag} = 0 WHERE mapa = ?`).run(req.params.mapa)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/ginfo ──────────────────────────────────────
// Marca/desmarca "já lançado no Ginfo" — automático ao exportar (ver
// src/lib/ginfo-export.ts no front), mas também editável à mão (ex.: marcar
// manualmente um caso lançado antes de existir essa tela, ou desmarcar um
// engano) — mesmo padrão de edição manual de Assinatura/pessoa.
valesRouter.put('/mapa/:mapa/ginfo', rota(async (req, res) => {
  const { lancado } = req.body as { lancado: boolean }
  const existente = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(req.params.mapa) as { unidade: string } | undefined
  if (existente) assertUnidadeOwnership(req.caller!, existente.unidade)
  db.prepare('UPDATE vales SET lancado_ginfo = ?, lancado_ginfo_em = ? WHERE mapa = ?')
    .run(lancado ? 1 : 0, lancado ? new Date().toISOString() : null, req.params.mapa)
  res.json({ ok: true })
}))

// ── PUT /api/vales/mapa/:mapa/observacao ─────────────────────────────────
// Observação manual pro export do Ginfo (ver schema.ts e lib/ginfo-export.ts
// no front) — `observacao: null` (ou string vazia) volta a gerar sozinho a
// partir da quantidade de cada produto, igual o padrão de hoje.
valesRouter.put('/mapa/:mapa/observacao', rota(async (req, res) => {
  const { observacao } = req.body as { observacao: string | null }
  const existente = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(req.params.mapa) as { unidade: string } | undefined
  if (existente) assertUnidadeOwnership(req.caller!, existente.unidade)
  db.prepare('UPDATE vales SET observacao_manual = ? WHERE mapa = ?')
    .run(observacao?.trim() || null, req.params.mapa)
  res.json({ ok: true })
}))

// ── POST /api/vales/import ───────────────────────────────────────────────
// Mesma lógica do importVales original (src/lib/db.ts): agrupa por mapa,
// preserva status/assinatura/campos corrigidos manualmente num mapa que já
// existia, substitui o resto pelo que veio na planilha nova.
// Liberado pra qualquer usuário logado (não só admin) — cada unidade importa
// a própria planilha. A unidade é escolhida manualmente no front (ver
// ImportacaoPage.tsx), não lida da planilha — o nome que vem do Ginfo não
// bate com o do relatório do Promax, então confiar na coluna UNB duplicava
// unidade por grafia diferente. Toda linha da planilha é gravada com a
// unidade escolhida, sobrescrevendo o que veio no arquivo; "unidade" só pode
// escolher a própria, admin escolhe qualquer uma cadastrada.
valesRouter.post('/import', rota(async (req, res) => {
  const { linhas, arquivoNome, ignoradas, usuarioEmail, unidade } = req.body as {
    linhas: ParsedVale[]; arquivoNome: string; ignoradas: number; usuarioEmail: string | null; unidade: string
  }

  if (!unidade || !(db.prepare('SELECT 1 FROM unidades WHERE nome = ?').get(unidade))) {
    throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  }
  if (req.caller!.role !== 'admin' && !req.caller!.unidades.includes(unidade)) {
    throw new HttpError(403, 'Você só pode importar pra uma das suas unidades.')
  }
  for (const l of linhas) l.unidade = unidade

  const porMapa = new Map<string, ParsedVale[]>()
  for (const linha of linhas) {
    const grupo = porMapa.get(linha.mapa) ?? []
    grupo.push(linha)
    porMapa.set(linha.mapa, grupo)
  }

  const agora = new Date().toISOString()
  let mapasNovos = 0
  let mapasAtualizados = 0

  // node:sqlite não tem helper `.transaction()` (diferente do better-sqlite3)
  // — BEGIN/COMMIT/ROLLBACK manual. Importante aqui: uma planilha grande
  // mexe em muitos mapas, e se der erro no meio não quero deixar a base
  // com metade importada.
  db.exec('BEGIN')
  let importacaoId: number
  try {
    const importacaoInfo = db.prepare(
      'INSERT INTO importacoes (arquivo_nome, total_linhas, ignoradas, criado_em, usuario_email) VALUES (?, ?, ?, ?, ?)',
    ).run(arquivoNome, linhas.length, ignoradas, agora, usuarioEmail)
    importacaoId = Number(importacaoInfo.lastInsertRowid)

    for (const [mapa, novasLinhas] of porMapa) {
      const existentes = db.prepare('SELECT * FROM vales WHERE mapa = ?').all(mapa) as Parameters<typeof valeFromRow>[0][]
      const anterior = existentes[0]
      const isNovo = !anterior

      const status: ValeStatus = (anterior?.status as ValeStatus) ?? 'pendente'
      const assinatura: Assinatura = (anterior?.assinatura as Assinatura) ?? 'nok'
      const motoristaCorrigido = anterior?.motorista_corrigido ?? 0
      const ajudante1Corrigido = anterior?.ajudante1_corrigido ?? 0
      const ajudante2Corrigido = anterior?.ajudante2_corrigido ?? 0
      // "Lançado no Ginfo" também se preserva na reimportação — reimportar a
      // planilha não deveria fazer um mapa já exportado voltar a aparecer
      // como pendente de lançar de novo.
      const lancadoGinfo = anterior?.lancado_ginfo ?? 0
      const lancadoGinfoEm = anterior?.lancado_ginfo_em ?? null
      // Observação manual do Ginfo (ver schema.ts) também se preserva na
      // reimportação, mesmo padrão de status/assinatura/pessoa corrigida.
      const observacaoManual = anterior?.observacao_manual ?? null

      db.prepare('DELETE FROM vales WHERE mapa = ?').run(mapa)

      const insert = db.prepare(`
        INSERT INTO vales (
          vale, unidade, status, assinatura, data, emissao_vale, mapa, placa,
          motorista, cod_motorista, ajudante1, cod_ajudante1, ajudante2, cod_ajudante2,
          motorista_corrigido, ajudante1_corrigido, ajudante2_corrigido,
          valor, item_tipo, qtde_saida, qtde_retorno, item,
          acao_transportadora, acao1_nivel, justificativa_tp, justificativa_ambev,
          titulo, data_vencimento, importacao_id, item_index, criado_em,
          lancado_ginfo, lancado_ginfo_em, observacao_manual
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `)

      novasLinhas.forEach((l, itemIndex) => {
        insert.run(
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
        )
      })

      isNovo ? mapasNovos++ : mapasAtualizados++
    }

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  res.json({ importacaoId: String(importacaoId), totalLinhas: linhas.length, mapasNovos, mapasAtualizados })
}))

// ── DELETE /api/vales ─────────────────────────────────────────────────────
// Apaga vales — por período (coluna "Data", mesma usada no filtro De/Até da
// tela) OU pela lista explícita de mapas marcados no checkbox da tabela
// (`mapasSelecionados`, mesma seleção usada pra exportar pro Ginfo — ver
// ValesTable.tsx/ValesPage.tsx). Pra reimportar do zero depois de corrigir
// algo na planilha/no sistema sem duplicar o que já tinha entrado, ou pra
// limpar casos pontuais direto da tela. Admin only; unidade é opcional no
// modo período (sem ela, apaga o período em TODAS as unidades). Arrasta
// junto tratativas/abonos futuros (pelo mapa) e notas de débito (pelo
// título) dos vales apagados, senão ficam órfãos. Prazos/Usuários/Unidades
// não são afetados.
valesRouter.delete('/', requireAdmin, rota(async (req, res) => {
  const { dateFrom, dateTo, unidade, incluirSemData, mapasSelecionados } = req.body as {
    dateFrom?: string; dateTo?: string; unidade?: string; incluirSemData?: boolean; mapasSelecionados?: string[]
  }

  let where: string
  let params: string[]
  if (mapasSelecionados && mapasSelecionados.length > 0) {
    const ph = mapasSelecionados.map(() => '?').join(',')
    where = `WHERE mapa IN (${ph})`
    params = mapasSelecionados
  } else {
    if (!dateFrom || !dateTo) throw new HttpError(400, 'Informe o período (de/até) ou selecione os vales na tabela.')
    // "data >= ? AND data <= ?" nunca bate com NULL (comparação com NULL em
    // SQL não é nem verdadeira nem falsa) — vale importado sem Data
    // (planilha antiga/linha incompleta) ficava impossível de apagar por
    // período sem essa opção.
    const condicaoData = incluirSemData
      ? "((data >= ? AND data <= ?) OR data IS NULL OR data = '')"
      : '(data >= ? AND data <= ?)'
    const condicoes = [condicaoData]
    params = [dateFrom, dateTo]
    if (unidade) { condicoes.push('unidade = ?'); params.push(unidade) }
    where = `WHERE ${condicoes.join(' AND ')}`
  }

  db.exec('BEGIN')
  try {
    const totalVales = (db.prepare(`SELECT COUNT(*) as n FROM vales ${where}`).get(...params) as { n: number }).n
    const mapas = (db.prepare(`SELECT DISTINCT mapa FROM vales ${where}`).all(...params) as { mapa: string }[]).map(r => r.mapa)
    const titulos = (db.prepare(`SELECT DISTINCT titulo FROM vales ${where} AND titulo IS NOT NULL`).all(...params) as { titulo: string }[]).map(r => r.titulo)

    db.prepare(`DELETE FROM vales ${where}`).run(...params)

    let tratativas = 0
    let abonosFuturos = 0
    if (mapas.length > 0) {
      const ph = mapas.map(() => '?').join(',')
      tratativas = db.prepare(`DELETE FROM tratativas WHERE mapa IN (${ph})`).run(...mapas).changes as number
      abonosFuturos = db.prepare(`DELETE FROM abonos_futuros WHERE mapa IN (${ph})`).run(...mapas).changes as number
    }
    let notasDebito = 0
    if (titulos.length > 0) {
      const ph = titulos.map(() => '?').join(',')
      notasDebito = db.prepare(`DELETE FROM notas_debito WHERE titulo IN (${ph})`).run(...titulos).changes as number
    }

    db.exec('COMMIT')
    res.json({ vales: totalVales, tratativas, abonosFuturos, notasDebito })
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}))
