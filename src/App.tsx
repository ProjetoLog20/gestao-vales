import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ValesPage } from '@/pages/ValesPage'
import { AbonoFuturoPage } from '@/pages/AbonoFuturoPage'
import { NotaDebitoPage } from '@/pages/NotaDebitoPage'
import { FarolPendenciasPage } from '@/pages/FarolPendenciasPage'
import { ImportacaoPage } from '@/pages/ImportacaoPage'
import { CadastroPage } from '@/pages/CadastroPage'
import { UsuariosPage } from '@/pages/UsuariosPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/vales" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            {/* "Vales Físicos" no menu — quatro subpáginas: Gestão de Vales
                (o que já existia), Abono Futuro (vale faturado indevidamente,
                controle de crédito a recuperar), Nota de Débito (fechamento
                por título/boleto) e Farol de Pendências (assinatura/Ginfo
                pendente por ajudante) — ver ValesSubNav.tsx. */}
            <Route path="vales">
              <Route index element={<Navigate to="gestao" replace />} />
              <Route path="gestao" element={<ValesPage />} />
              <Route path="abono-futuro" element={<AbonoFuturoPage />} />
              <Route path="nota-debito" element={<NotaDebitoPage />} />
              <Route path="farol" element={<FarolPendenciasPage />} />
            </Route>
            <Route path="importacao" element={<ImportacaoPage />} />
            <Route path="cadastro" element={<CadastroPage />} />
            {/* /colaboradores virou /cadastro (agora com aba de Freteiros
                também) — redireciona quem tiver o link antigo salvo. */}
            <Route path="colaboradores" element={<Navigate to="/cadastro" replace />} />
            <Route
              path="usuarios"
              element={
                <ProtectedRoute adminOnly>
                  <UsuariosPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
