import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { HrDashboardPage } from './pages/hr/HrDashboardPage'
import { ReviewDetailPage } from './pages/hr/ReviewDetailPage'
import { GraphPage } from './pages/hr/GraphPage'
import { PmDashboardPage } from './pages/pm/PmDashboardPage'
import type { UserRole } from './types'

function RequireRole({ role }: { role: UserRole }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to="/login" replace />
  return <Outlet />
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<RequireRole role="hr" />}>
            <Route element={<Layout />}>
              <Route path="/hr"              element={<HrDashboardPage />} />
              <Route path="/hr/review/:id"   element={<ReviewDetailPage />} />
              <Route path="/hr/graph"        element={<GraphPage />} />
            </Route>
          </Route>

          <Route element={<RequireRole role="pm" />}>
            <Route element={<Layout />}>
              <Route path="/pm"       element={<PmDashboardPage />} />
              <Route path="/pm/graph" element={<GraphPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
