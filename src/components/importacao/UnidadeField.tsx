import { useEffect, useState } from 'react'
import { fetchUnidades } from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'

interface UnidadeFieldProps {
  value: string
  onChange: (unidade: string) => void
  className?: string
}

// Campo "Unidade" reusado em toda importação (vales, colaboradores,
// freteiros) — admin escolhe entre as unidades cadastradas (ver
// UnidadesCadastro.tsx); usuário "unidade" com só 1 unidade liberada não
// escolhe, fica travado nela (preenchida sozinha); com 2+ liberadas,
// escolhe entre as SUAS (nunca a lista inteira da empresa). Existe pra
// garantir que o dado importado fica com o nome padronizado da unidade, não
// o que vier da planilha (Ginfo e Promax grafam a mesma unidade diferente).
export function UnidadeField({ value, onChange, className }: UnidadeFieldProps) {
  const { role, unidades: minhasUnidades } = useAuth()
  const [unidadesAdmin, setUnidadesAdmin] = useState<string[]>([])

  useEffect(() => {
    if (role === 'admin') fetchUnidades().then(setUnidadesAdmin)
  }, [role])

  useEffect(() => {
    if (role === 'unidade' && minhasUnidades.length === 1) onChange(minhasUnidades[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, minhasUnidades])

  if (role !== 'admin' && minhasUnidades.length === 1) {
    return (
      <div className={className}>
        <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidade</Label>
        <div className="h-9 flex items-center px-3 rounded-md border bg-muted/30 text-sm mt-1">
          {minhasUnidades[0]}
        </div>
      </div>
    )
  }

  const opcoes = role === 'admin' ? unidadesAdmin : minhasUnidades
  return (
    <div className={className}>
      <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidade</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-9 mt-1">
          <SelectValue placeholder="Selecione a unidade" />
        </SelectTrigger>
        <SelectContent>
          {opcoes.length === 0
            ? <div className="px-2 py-1.5 text-xs text-muted-foreground">Nenhuma unidade {role === 'admin' ? 'cadastrada' : 'liberada pro seu login'} ainda</div>
            : opcoes.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}
