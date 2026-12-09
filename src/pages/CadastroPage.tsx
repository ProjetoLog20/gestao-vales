import { useState } from 'react'
import { Info, Upload, Users } from 'lucide-react'
import { importColaboradores } from '@/lib/db'
import { parseColaboradoresFile } from '@/lib/xlsx-parser'
import { useColaboradores } from '@/hooks/useColaboradores'
import { useAuth } from '@/context/AuthContext'
import { FileDropzone } from '@/components/importacao/FileDropzone'
import { ColaboradoresFilters } from '@/components/colaboradores/ColaboradoresFilters'
import { ColaboradoresTable } from '@/components/colaboradores/ColaboradoresTable'
import { FreteirosCadastro } from '@/components/colaboradores/FreteirosCadastro'
import { UnidadesCadastro } from '@/components/colaboradores/UnidadesCadastro'
import { PrazosCadastro } from '@/components/importacao/PrazosCadastro'
import { UnidadeField } from '@/components/importacao/UnidadeField'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { useToast } from '@/components/ui/use-toast'
import type { ColaboradoresFilter } from '@/types'

// Tela "Cadastro" — abas: Colaboradores (roster importado do Promax, casado
// por matrícula), Freteiros (motorista terceirizado sem matrícula,
// identificado só pela placa — ver FreteirosCadastro.tsx) e, só pra admin,
// Prazos (prazo por unidade — política, não dado de referência, por isso
// continua restrito mesmo com o resto da tela liberado pra unidade).
export function CadastroPage() {
  const { toast } = useToast()
  const { role } = useAuth()
  const [filters, setFilters] = useState<ColaboradoresFilter>({})
  const [page, setPage] = useState(0)
  const { data, all, total, loading, refetch } = useColaboradores(filters, page)

  const [file, setFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [unidadeImport, setUnidadeImport] = useState('')

  function handleFiltersChange(f: ColaboradoresFilter) {
    setFilters(f)
    setPage(0)
  }

  async function handleImport() {
    if (!file || !unidadeImport) return
    setImporting(true)
    try {
      const result = await parseColaboradoresFile(file)
      if (result.rows.length === 0) {
        toast({ title: 'Nenhuma linha encontrada', description: 'Verifique se o arquivo tem as colunas MATR, STATUS, PROMAX, COLABORADOR, FILIAL, FUNCAO.', variant: 'destructive' })
        return
      }
      const summary = await importColaboradores(result.rows, unidadeImport)
      setFile(null)
      await refetch()
      toast({
        title: 'Cadastro importado',
        description: `${summary.novos} novo(s), ${summary.atualizados} atualizado(s)${result.skipped > 0 ? `, ${result.skipped} sem matrícula ignorada(s)` : ''}.`,
      })
    } catch (err) {
      toast({ title: 'Erro ao importar', description: String(err), variant: 'destructive' })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6">
        <Tabs defaultValue="colaboradores">
          <TabsList>
            <TabsTrigger value="colaboradores">Colaboradores</TabsTrigger>
            <TabsTrigger value="freteiros">Freteiros</TabsTrigger>
            {role === 'admin' && <TabsTrigger value="unidades">Unidades</TabsTrigger>}
            {role === 'admin' && <TabsTrigger value="prazos">Prazos</TabsTrigger>}
          </TabsList>

          <TabsContent value="colaboradores" className="space-y-6">
            <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-white/70" />
                  <h3 className="text-base font-semibold text-white">Cadastro de Colaboradores</h3>
                </div>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-200/30 dark:border-gray-700/30">
                  <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-500" />
                  Importa o cadastro exportado do Promax (colunas MATR, STATUS, PROMAX, COLABORADOR, FILIAL, FUNCAO — lidas pelo nome, a ordem/posição não importa). Serve de referência pra corrigir nomes de colaborador que o relatório de vales às vezes importa errado. Reimportar atualiza pela matrícula: quem já existe tem os dados substituídos pelo que vier na planilha nova.
                </div>

                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-1">
                    <FileDropzone
                      label="Planilha de colaboradores exportada do Promax"
                      file={file}
                      onFile={setFile}
                    />
                  </div>
                  <UnidadeField value={unidadeImport} onChange={setUnidadeImport} className="w-full sm:w-56" />
                  <Button
                    onClick={handleImport}
                    disabled={!file || !unidadeImport || importing}
                    className="sm:w-48 gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-lg shadow-blue-500/30 transition-all duration-300"
                  >
                    <Upload className="h-4 w-4" />
                    {importing ? 'Importando...' : 'Importar'}
                  </Button>
                </div>
              </div>
            </div>

            <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
              <ColaboradoresFilters value={filters} onChange={handleFiltersChange} all={all} />
            </div>

            <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
              <ColaboradoresTable
                data={data}
                total={total}
                page={page}
                loading={loading}
                onPageChange={setPage}
                onUpdated={refetch}
              />
            </div>
          </TabsContent>

          <TabsContent value="freteiros">
            <FreteirosCadastro />
          </TabsContent>

          {role === 'admin' && (
            <TabsContent value="unidades">
              <UnidadesCadastro />
            </TabsContent>
          )}

          {role === 'admin' && (
            <TabsContent value="prazos">
              <PrazosCadastro />
            </TabsContent>
          )}
        </Tabs>
      </div>
      <Toaster />
    </div>
  )
}
