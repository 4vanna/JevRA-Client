import { lazy, Suspense } from 'react'
import { createHashRouter, createRoutesFromElements, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { HrDashboardPage } from './pages/hr/HrDashboardPage'
import { ReviewListPage } from './pages/hr/ReviewListPage'
import { ReviewResultsPage } from './pages/hr/ReviewResultsPage'
import { ReviewHistoryPage } from './pages/hr/ReviewHistoryPage'
import { StandardRegisterPage, StandardsListPage } from './pages/hr/StandardsPage'
import { GraphPage } from './pages/hr/GraphPage'
import { FileValidationPage, ExtractionPage } from './pages/career/FileProcessingPages'
import { ManagerProcessingPage, ManagerProcessingRedirect, ManagerReviewPage } from './pages/career/ManagerPages'
import { MyProfilePage, SubmissionPage } from './pages/MyProfilePage'
import type { UserRole } from './types'

const CareerUploadPage = lazy(() => import('./pages/career/CareerUploadPage').then(module => ({ default: module.CareerUploadPage })))

function RequireRole({ roles }: { roles: UserRole[] }) {
  const { user } = useAuth()
  if (!user || !roles.includes(user.role)) return <Navigate to="/login" replace />
  return <Outlet />
}

const router = createHashRouter(createRoutesFromElements(
  <>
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
      <Route path="/career/normalization" element={<ReviewResultsPage />} />
    </Route>
    <Route element={<RequireRole roles={['manager']} />}>
      <Route path="/manager/review" element={<ManagerReviewPage />} />
      <Route path="/manager/processing" element={<ManagerProcessingPage />} />
      <Route path="/manager/processing/:personId/:id" element={<ManagerProcessingRedirect />} />
    </Route>
    <Route element={<RequireRole roles={['hr', 'pm', 'employee', 'manager']} />}>
      <Route path="/career/upload" element={<Suspense fallback={<p role="status">경력 입력 정보를 불러오는 중…</p>}><CareerUploadPage /></Suspense>} />
    </Route>
  </Route>

  <Route path="*" element={<Navigate to="/login" replace />} />
  </>
))

export default function App() {
  return <AuthProvider><RouterProvider router={router} /></AuthProvider>
}
