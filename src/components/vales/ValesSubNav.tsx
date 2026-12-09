import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/vales/gestao', label: 'Gestão de Vales' },
  { to: '/vales/abono-futuro', label: 'Abono Futuro' },
  { to: '/vales/nota-debito', label: 'Nota de Débito' },
  { to: '/vales/farol', label: 'Farol de Pendências' },
]

// Sub-navegação da área "Vales Físicos" — duas rotas de verdade (não abas de
// estado local, como em CadastroPage) porque Gestão de Vales já depende de
// filtros na própria URL (ver ValesPage.tsx) e Abono Futuro precisa ser
// linkável direto por mapa (ver TratativaPanel.tsx).
export function ValesSubNav() {
  return (
    <div className="flex gap-1 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 p-1.5 w-fit">
      {TABS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200',
              isActive
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-500/30'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </div>
  )
}
