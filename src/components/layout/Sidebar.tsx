import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Ticket, Upload, Users, UserCog, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/context/AuthContext'

const navItems = [
  { to: '/dashboard',     icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/vales',         icon: Ticket,  label: 'Vales Físicos' },
  { to: '/importacao',    icon: Upload,  label: 'Importação' },
  { to: '/cadastro',      icon: Users,   label: 'Cadastro' },
  { to: '/usuarios',      icon: UserCog, label: 'Usuários',       adminOnly: true },
]

interface SidebarProps {
  open: boolean
  onToggle: () => void
}

export function Sidebar({ open, onToggle }: SidebarProps) {
  const { role } = useAuth()

  if (!open) {
    return (
      <aside className="flex h-screen w-14 flex-col items-center bg-gradient-to-b from-slate-800 via-blue-950 to-slate-900 dark:from-gray-800/90 dark:to-gray-900/90 border-r border-blue-800/30 dark:border-white/5 shadow-2xl shadow-blue-950/30 dark:shadow-black/20 pt-4 transition-all duration-300">
        <button
          onClick={onToggle}
          className="rounded-lg p-2 text-blue-300 hover:text-white dark:text-gray-400 dark:hover:text-white hover:bg-white/10 dark:hover:bg-gray-700/50 transition-all duration-200 group"
          title="Expandir menu"
        >
          <ChevronRight className="h-4 w-4 transition-transform group-hover:scale-110" />
        </button>

        <nav className="flex-1 flex flex-col gap-1 mt-6">
          {navItems
            .filter(item => !item.adminOnly || role === 'admin')
            .map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center justify-center rounded-lg p-2.5 transition-all duration-200 group',
                    isActive
                      ? 'bg-gradient-to-br from-blue-500/30 to-purple-500/20 text-white shadow-lg shadow-blue-500/20'
                      : 'text-blue-300 hover:text-white hover:bg-white/10'
                  )
                }
                title={label}
              >
                <Icon className="h-4 w-4" />
                {!open && (
                  <span className="absolute left-full ml-2 px-2 py-1 bg-slate-900/95 text-white text-xs rounded-md opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap shadow-lg">
                    {label}
                  </span>
                )}
              </NavLink>
            ))}
        </nav>
      </aside>
    )
  }

  return (
    <aside className="flex h-screen w-64 flex-col bg-gradient-to-b from-slate-800 via-blue-950 to-slate-900 dark:from-gray-800/90 dark:to-gray-900/90 border-r border-blue-800/30 dark:border-white/5 shadow-2xl shadow-blue-950/30 dark:shadow-black/20 transition-all duration-300">
      {/* Header do Sidebar */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-blue-800/30 dark:border-white/5">
        <span className="font-bold text-base bg-gradient-to-r from-blue-300 to-purple-300 bg-clip-text text-transparent tracking-wide">
          Gestão de Vales
        </span>
        <button
          onClick={onToggle}
          className="rounded-lg p-1.5 text-blue-300 hover:text-white dark:text-gray-400 dark:hover:text-white hover:bg-white/10 dark:hover:bg-gray-700/50 transition-all duration-200 group"
          title="Recolher menu"
        >
          <ChevronLeft className="h-4 w-4 transition-transform group-hover:scale-110" />
        </button>
      </div>

      {/* Navegação */}
      <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-1">
        {navItems
          .filter(item => !item.adminOnly || role === 'admin')
          .map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-gradient-to-br from-blue-500/30 to-purple-500/20 text-white shadow-lg shadow-blue-500/20'
                    : 'text-blue-300 hover:text-white hover:bg-white/10'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-gradient-to-b from-blue-400 to-purple-400 rounded-full" />
                  )}
                  <Icon className={cn(
                    "h-4 w-4 transition-all",
                    isActive ? "text-white" : "text-blue-300"
                  )} />
                  <span className={cn(
                    "transition-all",
                    isActive && "font-semibold"
                  )}>
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
      </nav>

      {/* Rodapé */}
      <div className="border-t border-blue-800/30 dark:border-white/5 p-4 space-y-1">
        <p className="text-xs text-center text-blue-400/60 dark:text-gray-500">
          Versão 0.1
        </p>
      </div>
    </aside>
  )
}
