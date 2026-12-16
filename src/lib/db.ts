import { apiFetch } from './api'
import type {
  Vale, Importacao, Tratativa, ValeStatus, Assinatura, Colaborador, Prazo, Freteiro, Usuario,
  AbonoFuturoResumo, AbonoFuturoRecuperacao, NotaDebitoResumo, NotaDebitoDetalhe,
} from '@/types'
import type { ParsedVale, ParsedColaborador } from './xlsx-parser'

// ── Persistência (backend próprio — ver plano de migração em .claude/plans) ─
// Substituiu o Firestore. Mantém os MESMOS nomes/assinaturas de função de
// antes de propósito — nenhum componente/hook/página que já importa daqui
// precisou mudar uma linha; só o que está dentro de cada função trocou
// (chamada HTTP pro backend em vez do SDK do Firestore). O isolamento por
// unidade (antes garantido pelas Regras de Segurança do Firestore) agora é
// garantido no backend (ver server/src/middleware/auth.ts e
// lib/autorizacao.ts) — este arquivo não reforça nada disso, só repassa.

// ── Vales ────────────────────────────────────────────────────────────────

// `unidade` é obrigatória: "mapa" sozinho não é identificador único (número
// vem do Ambev/Promax e pode se repetir em unidades diferentes, ex.: Camaçari
// e Beltrão com o mesmo mapa) — ver comentário em server/src/routes/vales.ts.
export async function fetchMapaGroup(mapa: string, unidade: string): Promise<Vale[]> {
  return apiFetch<Vale[]>(`/api/vales/mapa/${encodeURIComponent(mapa)}?unidade=${encodeURIComponent(unidade)}`)
}

// Data do vale mais recente já faturado (com título) nessa unidade — ver
// comentário em server/src/routes/vales.ts. `unidade` só importa pro admin
// (obrigatório pra ele); "unidade" ignora e usa sempre a própria.
export async function fetchUltimoFaturamento(unidade?: string): Promise<{ unidade: string; data: string | null }> {
  const params = unidade ? `?unidade=${encodeURIComponent(unidade)}` : ''
  return apiFetch(`/api/vales/ultimo-faturamento${params}`)
}

// Vales crus (não agregados por mapa, TODOS os status — dateFrom sozinho já
// tira a restrição padrão de "só em aberto", ver GET /api/vales no backend)
// com Data a partir da informada, ou tudo se omitido (nunca teve
// faturamento ainda) — usado só pra montar o resumo do ciclo aberto (ver
// CicloAbertoCards.tsx).
export async function fetchValesDesde(dateFrom?: string): Promise<Vale[]> {
  const params = dateFrom ? `?dateFrom=${encodeURIComponent(dateFrom)}` : ''
  return apiFetch<Vale[]>(`/api/vales${params}`)
}

export async function fetchTratativas(mapa: string, unidade: string): Promise<Tratativa[]> {
  return apiFetch<Tratativa[]>(`/api/tratativas/${encodeURIComponent(mapa)}?unidade=${encodeURIComponent(unidade)}`)
}

export async function registrarTratativa(
  mapa: string,
  unidade: string,
  statusNovo: ValeStatus,
  observacao: string,
  usuarioEmail: string | null,
): Promise<void> {
  await apiFetch('/api/tratativas', {
    method: 'POST',
    body: JSON.stringify({ mapa, unidade, statusNovo, observacao, usuarioEmail }),
  })
}

export async function registrarAssinatura(mapa: string, unidade: string, assinatura: Assinatura): Promise<void> {
  await apiFetch(`/api/vales/mapa/${encodeURIComponent(mapa)}/assinatura`, {
    method: 'PUT',
    body: JSON.stringify({ assinatura, unidade }),
  })
}

export type PessoaVeloCampo = 'motorista' | 'ajudante1' | 'ajudante2'

export async function corrigirPessoaVale(
  mapa: string,
  unidade: string,
  campo: PessoaVeloCampo,
  colaborador: Colaborador | null,
): Promise<void> {
  const corpo = colaborador ? { nome: colaborador.nome, promax: colaborador.promax } : null
  await apiFetch(`/api/vales/mapa/${encodeURIComponent(mapa)}/pessoa/${campo}`, {
    method: 'PUT',
    body: JSON.stringify({ colaborador: corpo, unidade }),
  })
}

export async function restaurarPessoaVale(mapa: string, unidade: string, campo: PessoaVeloCampo): Promise<void> {
  await apiFetch(`/api/vales/mapa/${encodeURIComponent(mapa)}/pessoa/${campo}?unidade=${encodeURIComponent(unidade)}`, { method: 'DELETE' })
}

// "Já lançado no Ginfo" — marcado automaticamente ao exportar (ver
// lib/ginfo-export.ts), editável à mão na tratativa (TratativaPanel.tsx).
export async function marcarGinfo(mapa: string, unidade: string, lancado: boolean): Promise<void> {
  await apiFetch(`/api/vales/mapa/${encodeURIComponent(mapa)}/ginfo`, {
    method: 'PUT',
    body: JSON.stringify({ lancado, unidade }),
  })
}

// Observação manual pro export do Ginfo (ver lib/ginfo-export.ts) —
// `observacao` null/vazio volta a gerar o texto sozinho a partir da
// quantidade de cada produto (comportamento padrão).
export async function registrarObservacaoManual(mapa: string, unidade: string, observacao: string | null): Promise<void> {
  await apiFetch(`/api/vales/mapa/${encodeURIComponent(mapa)}/observacao`, {
    method: 'PUT',
    body: JSON.stringify({ observacao, unidade }),
  })
}

// `unidade` é a "unidade em foco" da tela (ver cicloUnidade em ValesPage.tsx)
// — null (admin ou usuário com 2+ unidades sem escolher nenhuma ainda) nunca
// chama o backend, só devolve lista vazia: evita misturar título de várias
// unidades sem pedir (ver TituloFilterButton.tsx).
export async function fetchTitulosDistintos(unidade: string | null): Promise<string[]> {
  if (!unidade) return []
  return apiFetch<string[]>(`/api/vales/titulos?unidade=${encodeURIComponent(unidade)}`)
}

export async function fetchUnidadesDistintas(): Promise<string[]> {
  return apiFetch<string[]>('/api/vales/unidades')
}

// ── Unidades (registro padronizado — tela Cadastro, aba Unidades) ──────────
// Fonte única de nome de unidade: Usuários, Prazos e o seletor de unidade na
// importação de vales/colaboradores usam isso, não mais texto livre (ver
// comentário em server/src/schema.ts).

export async function fetchUnidades(): Promise<string[]> {
  return apiFetch<string[]>('/api/unidades')
}

export async function addUnidade(nome: string): Promise<void> {
  await apiFetch('/api/unidades', { method: 'POST', body: JSON.stringify({ nome }) })
}

export async function removeUnidade(nome: string): Promise<void> {
  await apiFetch(`/api/unidades/${encodeURIComponent(nome)}`, { method: 'DELETE' })
}

export interface ApagarDadosUnidadeResumo {
  vales: number
  tratativas: number
  abonosFuturos: number
  notasDebito: number
  colaboradores: number
  freteiros: number
}

// Apaga vales/tratativas/abonos futuros/ND/colaboradores/freteiros dessa
// unidade (pra reimportar do zero) — não mexe na unidade em si nem no prazo
// cadastrado pra ela. Sem volta.
export async function apagarDadosUnidade(nome: string): Promise<ApagarDadosUnidadeResumo> {
  return apiFetch<ApagarDadosUnidadeResumo>(`/api/unidades/${encodeURIComponent(nome)}/dados`, { method: 'DELETE' })
}

export interface ApagarValesPeriodoResumo {
  vales: number
  tratativas: number
  abonosFuturos: number
  notasDebito: number
}

// Apaga vales por período (coluna Data) — pra reimportar do zero sem
// duplicar. `unidade` vazia/omitida apaga o período em todas as unidades.
// `incluirSemData` também apaga vale importado sem Data preenchida (sem
// isso, nunca bate no filtro De/Até — comparação com NULL não dá certo nem
// errado em SQL). Arrasta tratativas/abonos futuros/ND dos vales apagados.
// Sem volta.
export async function apagarValesPeriodo(dateFrom: string, dateTo: string, unidade?: string, incluirSemData?: boolean): Promise<ApagarValesPeriodoResumo> {
  return apiFetch<ApagarValesPeriodoResumo>('/api/vales', {
    method: 'DELETE',
    body: JSON.stringify({ dateFrom, dateTo, unidade: unidade || undefined, incluirSemData }),
  })
}

// Apaga só os mapas marcados no checkbox da tabela (mesma seleção usada pra
// exportar pro Ginfo — ver ValesPage.tsx). Arrasta tratativas/abonos
// futuros/ND dos vales apagados. Sem volta.
export async function apagarValesSelecionados(casos: { mapa: string; unidade: string }[]): Promise<ApagarValesPeriodoResumo> {
  return apiFetch<ApagarValesPeriodoResumo>('/api/vales', {
    method: 'DELETE',
    body: JSON.stringify({ casosSelecionados: casos }),
  })
}

export interface ImportSummary {
  importacaoId: string
  totalLinhas: number
  mapasNovos: number
  mapasAtualizados: number
}

export async function importVales(
  linhas: ParsedVale[],
  arquivoNome: string,
  ignoradas: number,
  usuarioEmail: string | null,
  unidade: string,
): Promise<ImportSummary> {
  return apiFetch<ImportSummary>('/api/vales/import', {
    method: 'POST',
    body: JSON.stringify({ linhas, arquivoNome, ignoradas, usuarioEmail, unidade }),
  })
}

// ── Colaboradores (cadastro/roster do Promax) ───────────────────────────────

export interface ImportColaboradoresSummary {
  totalLinhas: number
  novos: number
  atualizados: number
}

export async function importColaboradores(linhas: ParsedColaborador[], unidade: string): Promise<ImportColaboradoresSummary> {
  return apiFetch<ImportColaboradoresSummary>('/api/colaboradores/import', {
    method: 'POST',
    body: JSON.stringify({ linhas, unidade }),
  })
}

export async function fetchColaboradores(): Promise<Colaborador[]> {
  return apiFetch<Colaborador[]>('/api/colaboradores')
}

export async function updateColaborador(id: string, patch: Partial<Omit<Colaborador, 'id' | 'matricula'>>): Promise<void> {
  await apiFetch(`/api/colaboradores/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
}

export async function deleteColaborador(id: string): Promise<void> {
  await apiFetch(`/api/colaboradores/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// ── Prazos por unidade (tela dentro de Importação) ──────────────────────────

export async function fetchPrazos(): Promise<Prazo[]> {
  return apiFetch<Prazo[]>('/api/prazos')
}

export async function upsertPrazo(unidade: string, prazoDias: number): Promise<void> {
  await apiFetch(`/api/prazos/${encodeURIComponent(unidade)}`, { method: 'PUT', body: JSON.stringify({ prazoDias }) })
}

export async function deletePrazo(id: string): Promise<void> {
  await apiFetch(`/api/prazos/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// ── Freteiros (cadastro manual, pela placa — tela Cadastro) ────────────────

export async function fetchFreteiros(): Promise<Freteiro[]> {
  return apiFetch<Freteiro[]>('/api/freteiros')
}

export async function addFreteiro(placa: string, unidade: string): Promise<void> {
  await apiFetch('/api/freteiros', { method: 'POST', body: JSON.stringify({ placa, unidade }) })
}

export async function removeFreteiro(placa: string): Promise<void> {
  await apiFetch(`/api/freteiros/${encodeURIComponent(placa)}`, { method: 'DELETE' })
}

// ── Usuários (login — perfil de role/unidade) ───────────────────────────────
// Criação/senha ficam em lib/criarUsuario.ts e na tela de Usuários (reset) —
// aqui só o CRUD de listagem/edição/remoção.

export async function fetchUsuarios(): Promise<Usuario[]> {
  return apiFetch<Usuario[]>('/api/usuarios')
}

export async function updateUsuario(uid: string, patch: Partial<Pick<Usuario, 'nome' | 'role' | 'unidades'>>): Promise<void> {
  await apiFetch(`/api/usuarios/${encodeURIComponent(uid)}`, { method: 'PATCH', body: JSON.stringify(patch) })
}

// Remove login e perfil por completo (diferente do Firebase antigo, que só
// apagava o perfil e deixava a conta de login órfã — ver UsuariosPage.tsx).
export async function deleteUsuarioPerfil(uid: string): Promise<void> {
  await apiFetch(`/api/usuarios/${encodeURIComponent(uid)}`, { method: 'DELETE' })
}

// Reset de senha (admin-only, sem "esqueci minha senha" self-service — ver
// plano) — usado pela tela de Usuários.
export async function resetarSenhaUsuario(uid: string, novaSenha: string): Promise<void> {
  await apiFetch(`/api/usuarios/${encodeURIComponent(uid)}/senha`, { method: 'POST', body: JSON.stringify({ senha: novaSenha }) })
}

// ── Abono futuro (vale faturado indevidamente — ver subpágina Abono Futuro
// e types/index.ts) ──────────────────────────────────────────────────────

export async function fetchAbonosFuturos(status: 'aberto' | 'todos' = 'aberto'): Promise<AbonoFuturoResumo[]> {
  return apiFetch<AbonoFuturoResumo[]>(`/api/abonos-futuros?status=${status}`)
}

export interface AbonoFuturoDetalhe {
  abono: AbonoFuturoResumo
  recuperacoes: AbonoFuturoRecuperacao[]
}

export async function fetchAbonoFuturoDetalhe(mapa: string, unidade: string): Promise<AbonoFuturoDetalhe | null> {
  return apiFetch<AbonoFuturoDetalhe | null>(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}?unidade=${encodeURIComponent(unidade)}`)
}

// Idempotente no backend: se já existe um aberto pro mapa, devolve esse em
// vez de duplicar — disparado ao escolher "Abono Futuro" na tratativa.
export async function criarAbonoFuturo(
  mapa: string,
  unidade: string,
  valorIndevido: number,
  observacao: string | null,
  usuarioEmail: string | null,
): Promise<AbonoFuturoResumo> {
  return apiFetch<AbonoFuturoResumo>('/api/abonos-futuros', {
    method: 'POST',
    body: JSON.stringify({ mapa, unidade, valorIndevido, observacao, usuarioEmail }),
  })
}

export async function registrarRecuperacaoAbonoFuturo(
  mapa: string,
  unidade: string,
  valor: number,
  data: string,
  descricao: string | null,
  usuarioEmail: string | null,
): Promise<void> {
  await apiFetch(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}/recuperacoes`, {
    method: 'POST',
    body: JSON.stringify({ valor, data, descricao, usuarioEmail, unidade }),
  })
}

export async function removerRecuperacaoAbonoFuturo(mapa: string, unidade: string, recuperacaoId: string): Promise<void> {
  await apiFetch(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}/recuperacoes/${encodeURIComponent(recuperacaoId)}?unidade=${encodeURIComponent(unidade)}`, { method: 'DELETE' })
}

export async function encerrarAbonoFuturo(mapa: string, unidade: string): Promise<void> {
  await apiFetch(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}/encerrar`, { method: 'PUT', body: JSON.stringify({ unidade }) })
}

export async function reabrirAbonoFuturo(mapa: string, unidade: string): Promise<void> {
  await apiFetch(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}/reabrir`, { method: 'PUT', body: JSON.stringify({ unidade }) })
}

// Apaga o registro de abono futuro por completo (não o vale) — pra corrigir
// quando o mapa foi classificado como "Abono Futuro" por engano na
// tratativa. Sem volta.
export async function removerAbonoFuturo(mapa: string, unidade: string): Promise<void> {
  await apiFetch(`/api/abonos-futuros/mapa/${encodeURIComponent(mapa)}?unidade=${encodeURIComponent(unidade)}`, { method: 'DELETE' })
}

// ── Nota de Débito (fechamento por título/boleto — ver subpágina Nota de
// Débito e types/index.ts) ──────────────────────────────────────────────

export async function fetchNotasDebito(): Promise<NotaDebitoResumo[]> {
  return apiFetch<NotaDebitoResumo[]>('/api/notas-debito')
}

export async function fetchNotaDebitoDetalhe(titulo: string): Promise<NotaDebitoDetalhe | null> {
  return apiFetch<NotaDebitoDetalhe | null>(`/api/notas-debito/${encodeURIComponent(titulo)}`)
}

export async function fecharNotaDebito(titulo: string, usuarioEmail: string | null): Promise<void> {
  await apiFetch(`/api/notas-debito/${encodeURIComponent(titulo)}/fechar`, {
    method: 'PUT',
    body: JSON.stringify({ usuarioEmail }),
  })
}

export async function reabrirNotaDebito(titulo: string, usuarioEmail: string | null): Promise<void> {
  await apiFetch(`/api/notas-debito/${encodeURIComponent(titulo)}/reabrir`, {
    method: 'PUT',
    body: JSON.stringify({ usuarioEmail }),
  })
}
