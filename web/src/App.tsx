import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { HrDashboardPage } from './pages/hr/HrDashboardPage'
import { ReviewListPage } from './pages/hr/ReviewListPage'
import { ReviewHistoryPage } from './pages/hr/ReviewHistoryPage'
import { StandardRegisterPage, StandardsListPage } from './pages/hr/StandardsPage'
import { GraphPage } from './pages/hr/GraphPage'
import { FileValidationPage, ExtractionPage } from './pages/career/FileProcessingPages'
import { CareerUploadPage } from './pages/career/CareerUploadPage'
import { ManagerPrefillPage, ManagerProcessingPage, ManagerReviewPage } from './pages/career/ManagerPages'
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
            <Route path="/me/submissions/:id/saved" element={<SubmissionPage saved />} />
            <Route element={<RequireRole roles={['hr']} />}>
              <Route path="/hr"            element={<HrDashboardPage />} />
              <Route path="/hr/review"     element={<ReviewListPage />} />
              <Route path="/hr/review/history" element={<ReviewHistoryPage />} />
              <Route path="/hr/review/:id" element={<ReviewListPage />} />
              <Route path="/hr/standards" element={<StandardsListPage />} />
              <Route path="/hr/standards/new" element={<StandardRegisterPage />} />
              <Route path="/hr/graph"      element={<GraphPage />} />
            </Route>
            <Route element={<RequireRole roles={['pm', 'manager']} />}>
              <Route path="/pm/graph" element={<GraphPage />} />
            </Route>
            <Route element={<RequireRole roles={['hr', 'manager']} />}>
              <Route path="/career/file-processing" element={<FileValidationPage />} />
              <Route path="/career/extraction" element={<ExtractionPage />} />
              <Route path="/career/normalization" element={<ReviewListPage readOnly />} />
            </Route>
            <Route element={<RequireRole roles={['manager']} />}>
              <Route path="/manager/review" element={<ManagerReviewPage />} />
              <Route path="/manager/prefill/:personId" element={<ManagerPrefillPage />} />
              <Route path="/manager/processing/:personId/:id" element={<ManagerProcessingPage />} />
            </Route>
            <Route element={<RequireRole roles={['hr', 'pm', 'employee', 'manager']} />}>
              <Route path="/career/upload" element={<CareerUploadPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
