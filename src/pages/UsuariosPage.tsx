import { useEffect, useState } from 'react'
import { UserCog, Plus, Pencil, Check, X, Trash2, Info } from 'lucide-react'
import { fetchUsuarios, updateUsuario, deleteUsuarioPerfil, fetchUnidades } from '@/lib/db'
import { criarUsuario } from '@/lib/criarUsuario'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { UnidadeMultiSelect } from '@/components/ui/unidade-multi-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Toaster } from '@/components/ui/toaster'
import type { Usuario, Role } from '@/types'

function mensagemErroCriacao(err: unknown): string {
  // O backend já devolve mensagem pronta em português (ver apiFetch) —
  // inclusive pra e-mail duplicado (409 "Já existe um usuário com esse e-mail.").
  return err instanceof Error ? err.message : 'Não foi possível criar o usuário.'
}

// Tela de administração de acessos — cada login "unidade" só vê os vales da
// unidade marcada aqui (ver middleware de autorização no backend). Criar
// e remover usuário aqui já cobre login + perfil de uma vez (mesma linha
// na tabela `usuarios`) — ver lib/criarUsuario.ts.
export function UsuariosPage() {
  const { toast } = useToast()
  const { user: usuarioLogado } = useAuth()
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [unidadesCadastradas, setUnidadesCadastradas] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [role, setRole] = useState<Role>('unidade')
  const [unidades, setUnidades] = useState<string[]>([])
  const [criando, setCriando] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<Role>('unidade')
  const [editUnidades, setEditUnidades] = useState<string[]>([])
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)

  async function carregar() {
    setLoading(true)
    const [u, un] = await Promise.all([fetchUsuarios(), fetchUnidades()])
    setUsuarios(u)
    setUnidadesCadastradas(un)
    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function handleCriar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim() || !email.trim() || senha.length < 6 || (role === 'unidade' && unidades.length === 0)) {
      toast({
        title: 'Preencha todos os campos',
        description: 'Nome, e-mail e senha (mín. 6 caracteres) são obrigatórios' + (role === 'unidade' ? ', e ao menos 1 Unidade também pra login de unidade.' : '.'),
        variant: 'destructive',
      })
      return
    }
    setCriando(true)
    try {
      await criarUsuario({
        nome: nome.trim(),
        email: email.trim(),
        senha,
        role,
        unidades: role === 'admin' ? [] : unidades,
      })
      setNome(''); setEmail(''); setSenha(''); setRole('unidade'); setUnidades([])
      await carregar()
      toast({ title: 'Usuário criado', description: `${email} já pode entrar com a senha definida.` })
    } catch (err) {
      toast({ title: 'Erro ao criar usuário', description: mensagemErroCriacao(err), variant: 'destructive' })
    } finally {
      setCriando(false)
    }
  }

  function startEdit(u: Usuario) {
    setEditingId(u.id)
    setEditRole(u.role)
    setEditUnidades(u.unidades)
  }

  async function saveEdit(u: Usuario) {
    if (editRole === 'unidade' && editUnidades.length === 0) {
      toast({ title: 'Informe ao menos 1 unidade', variant: 'destructive' })
      return
    }
    setSalvandoEdicao(true)
    try {
      await updateUsuario(u.id, { role: editRole, unidades: editRole === 'admin' ? [] : editUnidades })
      setEditingId(null)
      await carregar()
      toast({ title: 'Usuário atualizado' })
    } finally {
      setSalvandoEdicao(false)
    }
  }

  async function handleDelete(u: Usuario) {
    if (u.id === usuarioLogado?.id) {
      toast({ title: 'Não dá pra remover seu próprio acesso por aqui', variant: 'destructive' })
      return
    }
    if (!confirm(`Remover o acesso de ${u.nome} (${u.email}) ao app? Apaga login e perfil por completo — não tem como desfazer.`)) return
    await deleteUsuarioPerfil(u.id)
    await carregar()
    toast({ title: 'Acesso removido' })
  }

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 max-w-4xl">
        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
            <div className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-white/70" />
              <h3 className="text-base font-semibold text-white">Usuários</h3>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-200/30 dark:border-gray-700/30">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-500" />
              Cada login "Unidade" só enxerga os vales da unidade marcada aqui. "Remover" apaga o acesso por completo — login e perfil juntos, não fica conta órfã pra limpar depois.
            </div>

            <form onSubmit={handleCriar} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Nome</label>
                <Input value={nome} onChange={e => setNome(e.target.value)} className="h-9" placeholder="Nome completo" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">E-mail</label>
                <Input type="email" value={email} onChange={e => setEmail(e.target.value)} className="h-9" placeholder="nome@empresa.com" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Senha temporária</label>
                <Input value={senha} onChange={e => setSenha(e.target.value)} className="h-9" placeholder="mín. 6 caracteres" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Perfil</label>
                <Select value={role} onValueChange={v => setRole(v as Role)}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unidade">Unidade</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {role === 'unidade' && (
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidades (pode marcar mais de uma)</label>
                  <UnidadeMultiSelect
                    options={unidadesCadastradas}
                    value={unidades}
                    onChange={setUnidades}
                    placeholder="Selecione a(s) unidade(s)"
                    emptyText="Nenhuma unidade cadastrada ainda (Cadastro → aba Unidades)"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  disabled={criando}
                  className="w-full gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-lg shadow-blue-500/30 transition-all duration-300"
                >
                  <Plus className="h-4 w-4" />
                  {criando ? 'Criando...' : 'Criar usuário'}
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div className="rounded-md border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead className="text-center">Perfil</TableHead>
                <TableHead>Unidades</TableHead>
                <TableHead className="w-20 text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Carregando...</TableCell></TableRow>
                : usuarios.length === 0
                  ? <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Nenhum usuário cadastrado ainda</TableCell></TableRow>
                  : usuarios.map(u => {
                    const isEditing = editingId === u.id
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="text-sm">{u.nome}</TableCell>
                        <TableCell className="text-xs font-mono">{u.email}</TableCell>
                        <TableCell className="text-center">
                          {isEditing
                            ? (
                              <Select value={editRole} onValueChange={v => setEditRole(v as Role)}>
                                <SelectTrigger className="h-7 w-28 mx-auto"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="unidade">Unidade</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                            )
                            : <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role === 'admin' ? 'Admin' : 'Unidade'}</Badge>
                          }
                        </TableCell>
                        <TableCell className="text-xs">
                          {isEditing
                            ? (editRole === 'unidade'
                              ? (
                                <UnidadeMultiSelect
                                  options={unidadesCadastradas}
                                  value={editUnidades}
                                  onChange={setEditUnidades}
                                  className="h-7 w-48"
                                />
                              )
                              : <span className="text-muted-foreground">—</span>)
                            : (u.unidades.length > 0 ? u.unidades.join(', ') : '—')
                          }
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-1">
                            {isEditing
                              ? (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={salvandoEdicao} onClick={() => saveEdit(u)} title="Salvar">
                                    <Check className="h-4 w-4 text-green-600" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={salvandoEdicao} onClick={() => setEditingId(null)} title="Cancelar">
                                    <X className="h-4 w-4" />
                                  </Button>
                                </>
                              )
                              : (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(u)} title="Editar">
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDelete(u)} title="Remover acesso">
                                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                  </Button>
                                </>
                              )
                            }
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
              }
            </TableBody>
          </Table>
        </div>
      </div>
      <Toaster />
    </div>
  )
}
