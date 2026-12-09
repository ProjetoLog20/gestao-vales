import { useState } from 'react'
import { CheckCircle, Loader2, Info, Upload } from 'lucide-react'
import { importVales } from '@/lib/db'
import { parseValesFile, type ParsedVale } from '@/lib/xlsx-parser'
import { useAuth } from '@/context/AuthContext'
import { FileDropzone } from '@/components/importacao/FileDropzone'
import { ImportPreviewTable } from '@/components/importacao/ImportPreviewTable'
import { UnidadeField } from '@/components/importacao/UnidadeField'
import { ApagarValesPeriodo } from '@/components/importacao/ApagarValesPeriodo'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { useToast } from '@/components/ui/use-toast'

type Stage = 'idle' | 'preview' | 'importing' | 'done'

interface Summary { arquivo: string; totalLinhas: number; mapasNovos: number; mapasAtualizados: number; ignoradas: number }

export function ImportacaoPage() {
  const { user, role } = useAuth()
  const { toast } = useToast()
  const [stage, setStage] = useState<Stage>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [unidade, setUnidade] = useState('')
  const [rows, setRows] = useState<ParsedVale[]>([])
  const [skipped, setSkipped] = useState(0)
  const [summary, setSummary] = useState<Summary | null>(null)

  async function handleAnalyze() {
    if (!file || !unidade) return
    try {
      const result = await parseValesFile(file)
      if (result.rows.length === 0) {
        toast({ title: 'Nenhuma linha encontrada', description: 'Verifique se o arquivo tem as colunas esperadas do modelo de vales.', variant: 'destructive' })
        return
      }
      setRows(result.rows)
      setSkipped(result.skipped)
      setStage('preview')
    } catch (err) {
      toast({ title: 'Erro ao ler arquivo', description: String(err), variant: 'destructive' })
    }
  }

  async function handleImport() {
    if (!file || rows.length === 0 || !unidade) return
    setStage('importing')
    try {
      const result = await importVales(rows, file.name, skipped, user?.email ?? null, unidade)
      setSummary({
        arquivo: file.name,
        totalLinhas: result.totalLinhas,
        mapasNovos: result.mapasNovos,
        mapasAtualizados: result.mapasAtualizados,
        ignoradas: skipped,
      })
      setStage('done')
    } catch (err) {
      toast({ title: 'Erro ao importar', description: String(err), variant: 'destructive' })
      setStage('preview')
    }
  }

  function handleReset() {
    setStage('idle'); setFile(null); setRows([]); setSkipped(0); setSummary(null)
  }

  if (stage === 'done' && summary) {
    return (
      <div className="space-y-6 p-4 md:p-6 relative">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        </div>
        <div className="relative z-10 max-w-md mx-auto">
          <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">Importação concluída</h3>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">Arquivo: {summary.arquivo}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-4 text-center border border-emerald-200/30 dark:border-emerald-800/30">
                  <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{summary.mapasNovos}</div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-500">mapas novos</div>
                </div>
                <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 p-4 text-center border border-blue-200/30 dark:border-blue-800/30">
                  <div className="text-2xl font-bold text-blue-700 dark:text-blue-400">{summary.mapasAtualizados}</div>
                  <div className="text-xs text-blue-600 dark:text-blue-500">mapas atualizados</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-gray-50 dark:bg-gray-800/50 p-4 text-center border border-gray-200/30 dark:border-gray-700/30">
                  <div className="text-2xl font-bold text-gray-500 dark:text-gray-400">{summary.totalLinhas}</div>
                  <div className="text-xs text-gray-400 dark:text-gray-500">linhas importadas</div>
                </div>
                <div className="rounded-xl bg-gray-50 dark:bg-gray-800/50 p-4 text-center border border-gray-200/30 dark:border-gray-700/30">
                  <div className="text-2xl font-bold text-gray-500 dark:text-gray-400">{summary.ignoradas}</div>
                  <div className="text-xs text-gray-400 dark:text-gray-500">ignoradas (sem nº de vale)</div>
                </div>
              </div>
              {summary.mapasAtualizados > 0 && (
                <p className="text-xs text-muted-foreground">
                  Mapas já existentes tiveram as informações substituídas pelo que veio nessa planilha (vale, valor, ações, título etc.) — o status e o histórico de tratativa foram mantidos.
                </p>
              )}
              <Button onClick={handleReset} variant="outline" className="w-full border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-all duration-200">
                Nova importação
              </Button>
            </div>
          </div>
          <Toaster />
        </div>
      </div>
    )
  }

  if (stage === 'importing') {
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-20 p-4 md:p-6 relative min-h-[400px]">
        <div className="relative z-10 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 p-8 max-w-sm w-full text-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-500 mx-auto mb-4" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Importando...</p>
        </div>
      </div>
    )
  }

  if (stage === 'preview') {
    return (
      <div className="space-y-4 p-4 md:p-6 relative max-w-5xl">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        </div>
        <div className="relative z-10">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-300 mb-4">
            <span>{rows.length} linhas prontas para importar</span>
            {skipped > 0 && (
              <span className="text-orange-600 dark:text-orange-400 font-medium">{skipped} linha(s) sem nº de vale ignorada(s)</span>
            )}
          </div>

          <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
            <ImportPreviewTable rows={rows} />
          </div>

          <div className="flex gap-3 mt-4">
            <Button onClick={handleImport}>
              Confirmar importação ({rows.length} linhas)
            </Button>
            <Button variant="outline" onClick={() => setStage('idle')} className="border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50">
              Cancelar
            </Button>
          </div>
          <Toaster />
        </div>
      </div>
    )
  }

  // Idle
  return (
    <div className="space-y-6 p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>
      <div className="relative z-10 max-w-3xl space-y-6">
        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-white/70" />
              <h3 className="text-base font-semibold text-white">Importar Vales</h3>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-200/30 dark:border-gray-700/30">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-500" />
              Aceita .xlsx ou .csv no formato do modelo (colunas: Vale, UNB, Data, Emissão Vale, Mapa, Veículo, Motorista, Ajudante ×2, Valor, Item Tipo, Qtde Saída/Retorno, Item, Ação Transportadora, Ação 1º Nível, Justificativa ×2 (TP e Ambev), Título). As colunas são lidas pelo nome do cabeçalho, então a ordem/posição pode variar.
            </div>

            <UnidadeField value={unidade} onChange={setUnidade} />

            <div className="space-y-2">
              <h2 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Planilha de vales (obrigatório)
              </h2>
              <FileDropzone
                label="Arquivo de vales exportado do sistema"
                file={file}
                onFile={setFile}
              />
            </div>

            <Button
              onClick={handleAnalyze}
              disabled={!file || !unidade}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-lg shadow-blue-500/30 transition-all duration-300"
            >
              Analisar arquivo
            </Button>
          </div>
        </div>

        {role === 'admin' && <ApagarValesPeriodo />}

        <Toaster />
      </div>
    </div>
  )
}
