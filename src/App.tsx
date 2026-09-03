import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { LoginPage } from '@/pages/LoginPage'
import { ValesPage } from '@/pages/ValesPage'
import { ImportacaoPage } from '@/pages/ImportacaoPage'
import { ColaboradoresPage } from '@/pages/ColaboradoresPage'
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
            <Route path="vales" element={<ValesPage />} />
            <Route
              path="importacao"
              element={
                <ProtectedRoute adminOnly>
                  <ImportacaoPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="colaboradores"
              element={
                <ProtectedRoute adminOnly>
                  <ColaboradoresPage />
                </ProtectedRoute>
              }
            />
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
