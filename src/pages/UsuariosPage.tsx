import { useEffect, useState } from 'react'
import { UserCog, Plus, Pencil, Check, X, Trash2, Info } from 'lucide-react'
import { fetchUsuarios, updateUsuario, deleteUsuarioPerfil, fetchUnidadesDistintas } from '@/lib/db'
import { criarUsuario } from '@/lib/criarUsuario'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Toaster } from '@/components/ui/toaster'
import type { Usuario, Role } from '@/types'

function mensagemErroCriacao(err: unknown): string {
  const code = (err as { code?: string })?.code
  if (code === 'auth/email-already-in-use') return 'Já existe uma conta com esse e-mail.'
  if (code === 'auth/weak-password') return 'Senha muito fraca — use pelo menos 6 caracteres.'
  if (code === 'auth/invalid-email') return 'E-mail inválido.'
  return err instanceof Error ? err.message : 'Não foi possível criar o usuário.'
}

// Tela de administração de acessos — cada login "unidade" só vê os vales da
// unidade marcada aqui (ver Regras de Segurança, firestore.rules). A conta
// em si é criada numa instância secundária do Firebase pra não derrubar a
// sessão do admin logado — ver lib/criarUsuario.ts.
export function UsuariosPage() {
  const { toast } = useToast()
  const { user: usuarioLogado } = useAuth()
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [unidadesSugeridas, setUnidadesSugeridas] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [role, setRole] = useState<Role>('unidade')
  const [unidade, setUnidade] = useState('')
  const [criando, setCriando] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<Role>('unidade')
  const [editUnidade, setEditUnidade] = useState('')
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)

  async function carregar() {
    setLoading(true)
    const [u, un] = await Promise.all([fetchUsuarios(), fetchUnidadesDistintas()])
    setUsuarios(u)
    setUnidadesSugeridas(un)
    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function handleCriar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim() || !email.trim() || senha.length < 6 || (role === 'unidade' && !unidade.trim())) {
      toast({
        title: 'Preencha todos os campos',
        description: 'Nome, e-mail e senha (mín. 6 caracteres) são obrigatórios' + (role === 'unidade' ? ', e Unidade também pra login de unidade.' : '.'),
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
        unidade: role === 'admin' ? null : unidade.trim(),
      })
      setNome(''); setEmail(''); setSenha(''); setRole('unidade'); setUnidade('')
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
    setEditUnidade(u.unidade ?? '')
  }

  async function saveEdit(u: Usuario) {
    if (editRole === 'unidade' && !editUnidade.trim()) {
      toast({ title: 'Informe a unidade', variant: 'destructive' })
      return
    }
    setSalvandoEdicao(true)
    try {
      await updateUsuario(u.id, { role: editRole, unidade: editRole === 'admin' ? null : editUnidade.trim() })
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
    if (!confirm(`Remover o acesso de ${u.nome} (${u.email}) ao app? A conta de login continua existindo no Firebase até ser removida manualmente lá (ver aviso acima).`)) return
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
              Cada login "Unidade" só enxerga os vales da unidade marcada aqui. "Remover" tira o acesso ao app, mas não apaga a conta de login em si — isso precisa ser feito uma vez ou outra direto no painel do Firebase (Authentication).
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
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidade</label>
                  <Input
                    list="unidades-sugeridas-usuarios"
                    value={unidade}
                    onChange={e => setUnidade(e.target.value)}
                    className="h-9"
                    placeholder="Ex.: CRBS S/A – CDD Petropolis"
                  />
                  <datalist id="unidades-sugeridas-usuarios">
                    {unidadesSugeridas.map(u => <option key={u} value={u} />)}
                  </datalist>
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
                <TableHead>Unidade</TableHead>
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
                              ? <Input list="unidades-sugeridas-usuarios" className="h-7" value={editUnidade} onChange={e => setEditUnidade(e.target.value)} />
                              : <span className="text-muted-foreground">—</span>)
                            : (u.unidade || '—')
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
