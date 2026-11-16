import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { HrDashboardPage } from './pages/hr/HrDashboardPage'
import { ReviewListPage } from './pages/hr/ReviewListPage'
import { ReviewDetailPage } from './pages/hr/ReviewDetailPage'
import { StandardRegisterPage, StandardsListPage } from './pages/hr/StandardsPage'
import { GraphPage } from './pages/hr/GraphPage'
import { CareerUploadPage } from './pages/career/CareerUploadPage'
import { MyProfilePage, SubmissionPage } from './pages/MyProfilePage'
import type { UserRole } from './types'

function RequireRole({ roles }: { roles: UserRole[] }) {
  const { user } = useAuth()
  if (!user || !roles.includes(user.role)) return <Navigate to="/login" replace />
  return <Outlet />
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<Layout />}>
            <Route path="/me" element={<MyProfilePage />} />
            <Route path="/me/submissions/:id" element={<SubmissionPage />} />
            <Route element={<RequireRole roles={['hr']} />}>
              <Route path="/hr"            element={<HrDashboardPage />} />
              <Route path="/hr/review"     element={<ReviewListPage />} />
              <Route path="/hr/review/:id" element={<ReviewDetailPage />} />
              <Route path="/hr/standards" element={<StandardsListPage />} />
              <Route path="/hr/standards/new" element={<StandardRegisterPage />} />
              <Route path="/hr/graph"      element={<GraphPage />} />
            </Route>
            <Route element={<RequireRole roles={['pm']} />}>
              <Route path="/pm/graph" element={<GraphPage />} />
            </Route>
            <Route element={<RequireRole roles={['hr', 'pm']} />}>
              <Route path="/career/upload" element={<CareerUploadPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
