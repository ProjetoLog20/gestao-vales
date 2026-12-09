import { LogOut, Moon, Sun, ChevronRight, ChevronLeft } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/hooks/useTheme'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface HeaderProps {
  title: string
  sidebarOpen: boolean
  onToggleSidebar: () => void
}

export function Header({ title, sidebarOpen, onToggleSidebar }: HeaderProps) {
  const { user, role, unidades, signOut } = useAuth()
  const { dark, toggle } = useTheme()

  const displayName = user?.email?.split('@')[0] || user?.email || 'Usuário'

  return (
    <header className="flex h-16 items-center justify-between px-4 md:px-6 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl border-b border-gray-200/30 dark:border-white/5 shadow-sm shadow-gray-200/20 dark:shadow-black/20">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 transition-all duration-200"
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Recolher menu' : 'Expandir menu'}
        >
          {sidebarOpen ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </Button>

        <div className="flex items-center gap-2">
          <h1 className="text-lg md:text-xl font-semibold bg-gradient-to-r from-gray-800 to-gray-600 dark:from-white dark:to-gray-300 bg-clip-text text-transparent">
            {title}
          </h1>
          <span className="hidden md:inline-block w-1.5 h-1.5 rounded-full bg-blue-500/50 dark:bg-blue-400/50" />
        </div>
      </div>

      <div className="flex items-center gap-1 md:gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 transition-all duration-200"
          onClick={toggle}
          title={dark ? 'Modo claro' : 'Modo escuro'}
        >
          {dark ? (
            <Sun className="h-4 w-4 transition-all" />
          ) : (
            <Moon className="h-4 w-4 transition-all" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-2 px-2 md:px-3 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 transition-all duration-200 rounded-lg"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center shadow-sm shadow-blue-500/20">
                <span className="text-white font-semibold text-[10px] uppercase">
                  {displayName.charAt(0)}
                </span>
              </div>
              <span className="hidden sm:inline text-sm font-medium">
                {displayName}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 mt-1 bg-white/90 dark:bg-gray-800/90 backdrop-blur-xl border border-gray-200/30 dark:border-white/5 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
            <DropdownMenuLabel className="space-y-1">
              <div className="text-sm font-medium text-gray-900 dark:text-white">
                {displayName}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {role === 'admin' ? 'Administrador' : unidades.length > 0 ? unidades.join(', ') : 'Usuário'}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-gray-200/50 dark:bg-white/5" />
            <DropdownMenuItem
              onClick={signOut}
              className="text-red-600 dark:text-red-400 cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
