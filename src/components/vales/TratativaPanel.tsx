import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Pencil, RotateCcw, ArrowUpRight, MessageCircle } from 'lucide-react'
import {
  fetchMapaGroup, fetchTratativas, registrarTratativa, registrarAssinatura, fetchColaboradores, fetchFreteiros,
  corrigirPessoaVale, restaurarPessoaVale, fetchAbonoFuturoDetalhe, criarAbonoFuturo, marcarGinfo, registrarObservacaoManual, type PessoaVeloCampo,
} from '@/lib/db'
import { VALE_STATUS_OPTIONS, ASSINATURA_OPTIONS } from '@/lib/constants'
import { colaboradoresMotoristas, colaboradoresAjudantes } from '@/lib/colaborador-filter'
import { montarMensagensColaborador } from '@/lib/mensagem-colaborador'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/use-toast'
import { StatusBadge } from './StatusBadge'
import { AssinaturaBadge } from './AssinaturaBadge'
import { GinfoBadge } from './GinfoBadge'
import { MensagemColaboradorDialog } from './MensagemColaboradorDialog'
import { TratativaHistory } from './TratativaHistory'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MirroredScrollbar } from '@/components/ui/mirrored-scrollbar'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { linhaAbonada, abonoAgregado, assinaturaEhForcadaNA, assinaturaEfetiva } from '@/lib/vale-abono'
import { useMirroredScroll } from '@/hooks/useMirroredScroll'
import type { Vale, ValeStatus, Assinatura, Tratativa, Colaborador, AbonoFuturoResumo } from '@/types'

const LIMPAR = '__limpar__'

// Mesmo padding compacto usado em ValesTable.tsx.
const ITENS_HEAD_CLS = 'h-7 py-1'
const ITENS_CELL_CLS = 'py-1'

// Campo nome+código do motorista/ajudante, com um seletor pra corrigir
// contra o cadastro oficial (Ginfo) quando o relatório da Ambev vier errado.
interface PessoaFieldProps {
  label: string
  nome: string | null
  codigo: string | null
  corrigido: boolean
  options: Colaborador[]
  permiteLimpar: boolean
  editando: boolean
  salvando: boolean
  onEditar: () => void
  onCancelar: () => void
  onSalvar: (valor: string) => void
  onRestaurar: () => void
}

function PessoaField({ label, nome, codigo, corrigido, options, permiteLimpar, editando, salvando, onEditar, onCancelar, onSalvar, onRestaurar }: PessoaFieldProps) {
  return (
    <div>
      <dt className="text-muted-foreground flex items-center gap-1">
        {label}
        {!editando && (
          <button type="button" onClick={onEditar} title={`Corrigir ${label.toLowerCase()}`} className="text-muted-foreground/60 hover:text-foreground">
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </dt>
      <dd>
        {editando
          ? (
            <div className="flex items-center gap-1">
              <Combobox
                disabled={salvando}
                value=""
                onSelect={onSalvar}
                placeholder="Selecionar..."
                searchPlaceholder="Digite o nome..."
                emptyText="Nenhum colaborador encontrado."
                options={[
                  ...(permiteLimpar ? [{ value: LIMPAR, label: '— Nenhum —' } satisfies ComboboxOption] : []),
                  ...options.map(c => ({ value: c.matricula, label: c.nome })),
                ]}
              />
              <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={salvando} onClick={onCancelar}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          )
          : (
            <>
              {nome ?? '—'}
              {nome && <span className="ml-1 text-xs text-muted-foreground font-mono">({codigo || 's/ código'})</span>}
              {corrigido && (
                <span className="ml-1 inline-flex items-center gap-0.5 text-xs text-blue-600 dark:text-blue-400" title="Corrigido manualmente — não é sobrescrito ao reimportar a planilha">
                  (editado
                  <button type="button" onClick={onRestaurar} title="Restaurar: voltar a preencher pelo valor da planilha na próxima importação" className="hover:text-foreground">
                    <RotateCcw className="h-2.5 w-2.5" />
                  </button>
                  )
                </span>
              )}
            </>
          )}
      </dd>
    </div>
  )
}

interface TratativaPanelProps {
  mapa: string
  unidade: string
  onClose: () => void
  onUpdated?: () => void
}

export function TratativaPanel({ mapa, unidade, onClose, onUpdated }: TratativaPanelProps) {
  const { user } = useAuth()
  const { toast } = useToast()

  const [linhas, setLinhas] = useState<Vale[]>([])
  const [historico, setHistorico] = useState<Tratativa[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingHist, setLoadingHist] = useState(true)
  const [novoStatus, setNovoStatus] = useState<ValeStatus | ''>('')
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Correção de motorista/ajudante — nome (e código) vindos errados do
  // relatório da Ambev, corrigidos contra o cadastro oficial (Ginfo/Promax).
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [editandoCampo, setEditandoCampo] = useState<PessoaVeloCampo | null>(null)
  const [salvandoPessoa, setSalvandoPessoa] = useState(false)
  const motoristasOptions = useMemo(() => colaboradoresMotoristas(colaboradores), [colaboradores])
  const ajudantesOptions = useMemo(() => colaboradoresAjudantes(colaboradores), [colaboradores])

  // Edição da Assinatura (autorização de desconto) — ver Assinatura em
  // types/index.ts. Mesmo padrão de edição do PessoaField (pencil → Select
  // → salva ao escolher). `placasFreteiro` entra na conta do que força "N/A"
  // (ver lib/vale-abono.ts) — freteiro não tem desconto em folha.
  const [editandoAssinatura, setEditandoAssinatura] = useState(false)
  const [salvandoAssinatura, setSalvandoAssinatura] = useState(false)
  const [placasFreteiro, setPlacasFreteiro] = useState<Set<string>>(new Set())

  // "Lançado no Ginfo" — normalmente marcado sozinho ao exportar (ver
  // lib/ginfo-export.ts), mas editável à mão aqui pros casos excepcionais
  // (corrigir um lançamento feito antes dessa tela existir, ou desfazer um
  // engano).
  const [salvandoGinfo, setSalvandoGinfo] = useState(false)

  // Observação do export Ginfo — por padrão gerada sozinha a partir da
  // quantidade de cada produto (ver computeObservacaoAutomatica abaixo);
  // editável à mão aqui pra sobrescrever esse texto só nesse mapa (ver
  // lib/ginfo-export.ts, que usa Vale.observacaoManual quando preenchido).
  const [editandoObservacao, setEditandoObservacao] = useState(false)
  const [observacaoEdit, setObservacaoEdit] = useState('')
  const [salvandoObservacao, setSalvandoObservacao] = useState(false)

  // Resumo do abono futuro desse mapa (se já foi classificado assim alguma
  // vez — ver lib/vale-abono.ts/types/index.ts). A gestão de saldo/recuperação
  // em si acontece na subpágina Abono Futuro (ver link abaixo); aqui só o
  // resumo compacto, pra não duplicar aquela UI.
  const [abonoFuturo, setAbonoFuturo] = useState<AbonoFuturoResumo | null>(null)

  // Mensagem padrão pra avisar cada envolvido no mapa (ver
  // lib/mensagem-colaborador.ts) — só copia/cola no WhatsApp, não manda
  // nada sozinho (cadastro de colaborador não guarda telefone).
  const [mensagemAberta, setMensagemAberta] = useState(false)
  const mensagensColaborador = useMemo(() => montarMensagensColaborador(linhas), [linhas])

  const itensScroll = useMirroredScroll()

  async function loadAbonoFuturo() {
    const res = await fetchAbonoFuturoDetalhe(mapa, unidade)
    setAbonoFuturo(res?.abono ?? null)
  }

  async function loadLinhas() {
    setLoading(true)
    const rows = await fetchMapaGroup(mapa, unidade)
    setLinhas(rows)
    setNovoStatus(rows[0]?.status ?? '')
    setLoading(false)
  }

  async function loadHistorico() {
    setLoadingHist(true)
    setHistorico(await fetchTratativas(mapa, unidade))
    setLoadingHist(false)
  }

  useEffect(() => { loadLinhas(); loadHistorico(); loadAbonoFuturo() }, [mapa, unidade])

  // Cadastro de colaboradores e de freteiros só precisa ser carregado uma
  // vez (não muda com o mapa selecionado).
  useEffect(() => { fetchColaboradores().then(setColaboradores) }, [])
  useEffect(() => { fetchFreteiros().then(fs => setPlacasFreteiro(new Set(fs.map(f => f.placa)))) }, [])

  async function handleCorrigirPessoa(campo: PessoaVeloCampo, valor: string) {
    const colaborador = valor === LIMPAR ? null : colaboradores.find(c => c.matricula === valor) ?? null
    setSalvandoPessoa(true)
    try {
      await corrigirPessoaVale(mapa, unidade, campo, colaborador)
      setEditandoCampo(null)
      await loadLinhas()
      onUpdated?.()
      toast({ title: 'Atualizado', description: 'Essa correção fica protegida: reimportar a planilha não vai sobrescrevê-la.' })
    } finally {
      setSalvandoPessoa(false)
    }
  }

  async function handleRestaurarPessoa(campo: PessoaVeloCampo) {
    await restaurarPessoaVale(mapa, unidade, campo)
    await loadLinhas()
    onUpdated?.()
    toast({ title: 'Proteção removida', description: 'Na próxima importação dessa planilha, esse campo volta a ser preenchido pelo valor da Ambev.' })
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const principal = linhas[0]
  const totalGerado = linhas.reduce((sum, l) => sum + l.valor, 0)
  const totalACobrar = linhas.reduce((sum, l) => sum + (linhaAbonada(l) ? 0 : l.valor), 0)
  const temAbono = totalACobrar !== totalGerado

  // Mesma conta de lib/ginfo-export.ts (construirLinhaExportacao) — só pra
  // mostrar aqui o texto que SAIRIA na exportação caso a Observação não seja
  // sobrescrita manualmente (ver PUT /mapa/:mapa/observacao).
  const observacaoAutomatica = linhas
    .filter(l => !linhaAbonada(l))
    .map(l => `${l.qtdeSaida - l.qtdeRetorno} ${l.item}`)
    .join(' / ')
  const observacaoEfetiva = principal?.observacaoManual || observacaoAutomatica
  const statusAtual = principal?.status
  // Mesmo cálculo do badge da tabela principal (ver ValesTable.tsx) — pra
  // abrir um mapa marcado "Parcial/Abonado Ambev" e ver o mesmo status aqui.
  const abono = abonoAgregado(linhas)
  const statusExibido = abono === 'total' ? 'abonado_ambev' : abono === 'parcial' ? 'parcial_ambev' : statusAtual

  // Assinatura EFETIVA (ver lib/vale-abono.ts) — mesma conta do filtro/badge
  // na tabela principal (useVales.ts/ValesTable.tsx): Abonado Ambev,
  // Absorvido ou placa de freteiro cadastrado nunca precisam de assinatura.
  // Nesses casos não dá pra editar — é sempre "N/A", calculado.
  const assinaturaForcadaNA = Boolean(principal) && assinaturaEhForcadaNA({
    abono, status: statusAtual ?? 'pendente', placa: principal?.placa ?? '', placasFreteiro,
  })
  const assinaturaAtual: Assinatura = principal
    ? assinaturaEfetiva({ abono, status: statusAtual ?? 'pendente', assinatura: principal.assinatura ?? 'nok', placa: principal.placa, placasFreteiro })
    : 'nok'
  // Freteiro não é descontado em folha (RPA) — ver StatusBadge.tsx.
  const isFreteiro = Boolean(principal) && placasFreteiro.has(principal!.placa)

  async function handleSalvarAssinatura(valor: string) {
    setSalvandoAssinatura(true)
    try {
      await registrarAssinatura(mapa, unidade, valor as Assinatura)
      setEditandoAssinatura(false)
      await loadLinhas()
      onUpdated?.()
      toast({ title: 'Assinatura atualizada' })
    } finally {
      setSalvandoAssinatura(false)
    }
  }

  async function handleToggleGinfo() {
    if (!principal) return
    setSalvandoGinfo(true)
    try {
      await marcarGinfo(mapa, unidade, !principal.lancadoGinfo)
      await loadLinhas()
      onUpdated?.()
      toast({ title: principal.lancadoGinfo ? 'Desmarcado como lançado no Ginfo' : 'Marcado como lançado no Ginfo' })
    } finally {
      setSalvandoGinfo(false)
    }
  }

  function handleEditarObservacao() {
    setObservacaoEdit(observacaoEfetiva)
    setEditandoObservacao(true)
  }

  async function handleSalvarObservacao() {
    setSalvandoObservacao(true)
    try {
      await registrarObservacaoManual(mapa, unidade, observacaoEdit.trim() || null)
      setEditandoObservacao(false)
      await loadLinhas()
      onUpdated?.()
      toast({ title: 'Observação atualizada', description: 'Esse texto substitui o gerado automaticamente na exportação pro Ginfo.' })
    } finally {
      setSalvandoObservacao(false)
    }
  }

  async function handleRestaurarObservacao() {
    setSalvandoObservacao(true)
    try {
      await registrarObservacaoManual(mapa, unidade, null)
      setEditandoObservacao(false)
      await loadLinhas()
      onUpdated?.()
      toast({ title: 'Observação volta a ser gerada automaticamente' })
    } finally {
      setSalvandoObservacao(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!novoStatus) return
    if (novoStatus === statusAtual && !observacao.trim()) {
      toast({ title: 'Nenhuma alteração', description: 'Mude o status ou escreva um follow-up.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    await registrarTratativa(mapa, unidade, novoStatus, observacao, user?.email ?? null)
    // "Abono Futuro" dispara o controle de saldo a recuperar (ver subpágina
    // Abono Futuro) — valor indevido parte do total a cobrar deste mapa
    // agora (editável depois, lá, se só parte for indevida). Idempotente no
    // backend: reclassificar um mapa que já tem um aberto não duplica.
    if (novoStatus === 'abono_futuro') {
      await criarAbonoFuturo(mapa, unidade, totalACobrar, observacao.trim() || null, user?.email ?? null)
    }
    setSalvando(false)
    setObservacao('')
    await Promise.all([loadLinhas(), loadHistorico(), loadAbonoFuturo()])
    onUpdated?.()
    toast({ title: 'Tratativa registrada' })
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-mono">
              {loading ? <Skeleton className="h-5 w-24" /> : `Mapa ${mapa}`}
            </CardTitle>
            <div className="flex items-center gap-2">
              {statusExibido && <StatusBadge status={statusExibido} isFreteiro={isFreteiro} />}
              {!loading && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5"
                  onClick={() => setMensagemAberta(true)}
                  title="Monta a mensagem padrão de pendência pra copiar e mandar no WhatsApp"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar msg
                </Button>
              )}
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading
            ? <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
            : principal && (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Vale (atual)</dt>
                  <dd className="font-mono font-medium">{principal.vale}</dd>
                </div>
                <div><dt className="text-muted-foreground">Data</dt><dd>{formatDate(principal.data)}</dd></div>
                <div><dt className="text-muted-foreground">Placa</dt><dd className="font-mono">{principal.placa}</dd></div>
                <div>
                  <dt className="text-muted-foreground flex items-center gap-1">
                    Assinatura
                    {!assinaturaForcadaNA && !editandoAssinatura && (
                      <button type="button" onClick={() => setEditandoAssinatura(true)} title="Mudar assinatura" className="text-muted-foreground/60 hover:text-foreground">
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </dt>
                  <dd>
                    {assinaturaForcadaNA
                      ? <AssinaturaBadge assinatura="na" className="mt-0.5" />
                      : editandoAssinatura
                        ? (
                          <div className="flex items-center gap-1">
                            <Select disabled={salvandoAssinatura} defaultValue={assinaturaAtual} onValueChange={handleSalvarAssinatura}>
                              <SelectTrigger className="h-8 w-full min-w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {/* "N/A" nunca é escolha manual — é sempre
                                    calculado (ver assinaturaForcadaNA
                                    acima), por isso fica fora desse
                                    seletor. */}
                                {ASSINATURA_OPTIONS.filter(o => o.value !== 'na').map(o => (
                                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={salvandoAssinatura} onClick={() => setEditandoAssinatura(false)}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )
                        : <AssinaturaBadge assinatura={assinaturaAtual} className="mt-0.5" />
                    }
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground flex items-center gap-1">
                    Ginfo
                    <button
                      type="button"
                      onClick={handleToggleGinfo}
                      disabled={salvandoGinfo}
                      title={principal.lancadoGinfo ? 'Desmarcar como lançado no Ginfo' : 'Marcar como lançado no Ginfo'}
                      className="text-muted-foreground/60 hover:text-foreground disabled:opacity-50"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </dt>
                  <dd><GinfoBadge lancado={principal.lancadoGinfo} abonadoAmbev={abono === 'total'} className="mt-0.5" /></dd>
                </div>
                <PessoaField
                  label="Motorista"
                  nome={principal.motorista}
                  codigo={principal.codMotorista}
                  corrigido={principal.motoristaCorrigido}
                  options={motoristasOptions}
                  permiteLimpar={false}
                  editando={editandoCampo === 'motorista'}
                  salvando={salvandoPessoa}
                  onEditar={() => setEditandoCampo('motorista')}
                  onCancelar={() => setEditandoCampo(null)}
                  onSalvar={v => handleCorrigirPessoa('motorista', v)}
                  onRestaurar={() => handleRestaurarPessoa('motorista')}
                />
                <PessoaField
                  label="Ajudante"
                  nome={principal.ajudante1}
                  codigo={principal.codAjudante1}
                  corrigido={principal.ajudante1Corrigido}
                  options={ajudantesOptions}
                  permiteLimpar
                  editando={editandoCampo === 'ajudante1'}
                  salvando={salvandoPessoa}
                  onEditar={() => setEditandoCampo('ajudante1')}
                  onCancelar={() => setEditandoCampo(null)}
                  onSalvar={v => handleCorrigirPessoa('ajudante1', v)}
                  onRestaurar={() => handleRestaurarPessoa('ajudante1')}
                />
                <PessoaField
                  label="Ajudante"
                  nome={principal.ajudante2}
                  codigo={principal.codAjudante2}
                  corrigido={principal.ajudante2Corrigido}
                  options={ajudantesOptions}
                  permiteLimpar
                  editando={editandoCampo === 'ajudante2'}
                  salvando={salvandoPessoa}
                  onEditar={() => setEditandoCampo('ajudante2')}
                  onCancelar={() => setEditandoCampo(null)}
                  onSalvar={v => handleCorrigirPessoa('ajudante2', v)}
                  onRestaurar={() => handleRestaurarPessoa('ajudante2')}
                />
                <div className="col-span-2">
                  <dt className="text-muted-foreground flex items-center gap-1">
                    Observação (Ginfo)
                    {!editandoObservacao && (
                      <button type="button" onClick={handleEditarObservacao} title="Editar observação do export Ginfo" className="text-muted-foreground/60 hover:text-foreground">
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </dt>
                  <dd>
                    {editandoObservacao
                      ? (
                        <div className="flex items-start gap-1 mt-1">
                          <Textarea
                            value={observacaoEdit}
                            onChange={e => setObservacaoEdit(e.target.value)}
                            rows={2}
                            disabled={salvandoObservacao}
                            className="text-sm"
                          />
                          <div className="flex flex-col gap-1 shrink-0">
                            <Button size="sm" disabled={salvandoObservacao} onClick={handleSalvarObservacao}>Salvar</Button>
                            <Button size="sm" variant="ghost" disabled={salvandoObservacao} onClick={() => setEditandoObservacao(false)}>Cancelar</Button>
                          </div>
                        </div>
                      )
                      : (
                        <>
                          <span className="text-sm">{observacaoEfetiva || '—'}</span>
                          {principal.observacaoManual && (
                            <span className="ml-1 inline-flex items-center gap-0.5 text-xs text-blue-600 dark:text-blue-400" title="Editado manualmente — substitui o texto gerado automaticamente na exportação">
                              (editado
                              <button type="button" onClick={handleRestaurarObservacao} disabled={salvandoObservacao} title="Restaurar: voltar a gerar automaticamente" className="hover:text-foreground">
                                <RotateCcw className="h-2.5 w-2.5" />
                              </button>
                              )
                            </span>
                          )}
                        </>
                      )}
                  </dd>
                </div>
              </dl>
            )
          }
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Itens do mapa</CardTitle></CardHeader>
        <CardContent className="px-0 pb-0">
          {loading
            ? <div className="px-6 pb-6 space-y-2">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
            : (
              <>
                <MirroredScrollbar scrollRef={itensScroll.topScrollRef} scrollWidth={itensScroll.scrollWidth} onScroll={itensScroll.handleTopScroll} className="mx-6" />
                <Table ref={itensScroll.tableElRef} containerRef={itensScroll.bodyScrollRef} onContainerScroll={itensScroll.handleBodyScroll}>
                  <TableHeader>
                    <TableRow>
                      <TableHead className={ITENS_HEAD_CLS}>Vale</TableHead>
                      <TableHead className={ITENS_HEAD_CLS}>Item Tipo</TableHead>
                      <TableHead className={ITENS_HEAD_CLS}>Item</TableHead>
                      <TableHead className={cn(ITENS_HEAD_CLS, 'text-right')}>Qtde Saída</TableHead>
                      <TableHead className={cn(ITENS_HEAD_CLS, 'text-right')}>Qtde Retorno</TableHead>
                      <TableHead className={cn(ITENS_HEAD_CLS, 'text-right')}>Valor</TableHead>
                      {/* Ação TP não entra aqui: na prática é sempre 1 valor
                          só pro mapa inteiro (a transportadora reprova o vale
                          todo, nunca por item) — já aparece na tabela
                          principal. Ação Ambev é o que realmente varia por
                          item (é o que gera abono parcial). */}
                      <TableHead className={ITENS_HEAD_CLS}>Ação Ambev</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhas.map(l => (
                      <TableRow key={l.id} className={cn(linhaAbonada(l) && 'text-green-700 dark:text-green-400')}>
                        <TableCell className={cn(ITENS_CELL_CLS, 'font-mono text-xs')}>{l.vale}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-xs')}>{l.itemTipo}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-xs max-w-[200px] truncate')}>{l.item}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-right')}>{l.qtdeSaida}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-right')}>{l.qtdeRetorno}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-right')}>{formatCurrency(l.valor)}</TableCell>
                        <TableCell className={cn(ITENS_CELL_CLS, 'text-xs')}>{l.acao1Nivel || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )
          }
          <div className="border-t px-6 py-4 space-y-1.5">
            {temAbono && (
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Total gerado</span>
                <span>{formatCurrency(totalGerado)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>{temAbono ? 'Total a cobrar' : 'Total gerado'}</span>
              <span>{formatCurrency(totalACobrar)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {principal && (
        <Card>
          <CardHeader><CardTitle className="text-base">Justificativa</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground shrink-0">TP</span>
              <span className="text-right">{principal.justificativaTp || '—'}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground shrink-0">Ambev</span>
              <span className="text-right">{principal.justificativaAmbev || '—'}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {abonoFuturo && (
        <Card>
          <CardHeader><CardTitle className="text-base">Abono Futuro</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Saldo pendente</span>
              <span className={cn('font-semibold', abonoFuturo.saldoPendente > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-green-600 dark:text-green-400')}>
                {formatCurrency(abonoFuturo.saldoPendente)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm mt-1">
              <span className="text-muted-foreground">Situação</span>
              <span>{abonoFuturo.status === 'aberto' ? 'Aberto' : 'Encerrado'}</span>
            </div>
            <Button asChild variant="outline" size="sm" className="w-full mt-3 gap-2">
              <Link to={`/vales/abono-futuro?mapa=${encodeURIComponent(mapa)}&unidade=${encodeURIComponent(unidade)}`}>
                Gerenciar recuperação <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Registrar tratativa</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Novo status</Label>
              <Select value={novoStatus} onValueChange={v => setNovoStatus(v as ValeStatus)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar status..." />
                </SelectTrigger>
                <SelectContent>
                  {/* "Parcial Ambev" nunca é uma escolha manual — é sempre
                      calculado a partir do abono de cada item do mapa (ver
                      lib/vale-abono.ts), por isso fica fora desse seletor. */}
                  {VALE_STATUS_OPTIONS.filter(o => o.value !== 'parcial_ambev').map(o => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.value === 'tratado' && isFreteiro ? 'Desconto RPA' : o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Follow-up</Label>
              <Textarea
                placeholder="Ex.: aguardando retorno do supervisor que vai investigar o caso junto com a equipe..."
                value={observacao}
                onChange={e => setObservacao(e.target.value)}
                rows={3}
              />
            </div>

            <Button type="submit" disabled={!novoStatus || salvando} className="w-full">
              {salvando ? 'Salvando...' : 'Registrar tratativa'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="font-semibold">Histórico de tratativas</h2>
        <Separator />
        <TratativaHistory data={historico} loading={loadingHist} isFreteiro={isFreteiro} />
      </div>

      <MensagemColaboradorDialog open={mensagemAberta} onOpenChange={setMensagemAberta} mensagens={mensagensColaborador} />
    </div>
  )
}
