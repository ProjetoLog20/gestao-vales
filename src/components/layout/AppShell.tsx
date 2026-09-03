import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

const PAGE_TITLES: Record<string, string> = {
  '/':           'Gestão de Vales',
  '/vales':      'Gestão de Vales',
  '/importacao': 'Importação',
}

export function AppShell() {
  const { pathname } = useLocation()
  const basePath = '/' + (pathname.split('/')[1] ?? '')
  const title = PAGE_TITLES[basePath] ?? 'Gestão de Vales'
  const [sidebarOpen, setSidebarOpen] = useState(true)

  return (
    // Fundo um pouco mais escuro no light mode
    <div className="flex h-screen overflow-hidden bg-gradient-to-br from-slate-200 via-gray-200 to-slate-300/80 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen(v => !v)} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header title={title} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen(v => !v)} />
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
