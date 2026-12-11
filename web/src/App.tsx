import { LoadingState } from './components/Feedback'
import { lazy, Suspense, useEffect } from 'react'
import { createHashRouter, createRoutesFromElements, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { HrDashboardPage } from './pages/hr/HrDashboardPage'
import { CareerProcessingPage } from './pages/hr/CareerProcessingPage'
import { ReviewListPage } from './pages/hr/ReviewListPage'
import { ReviewResultsPage } from './pages/hr/ReviewResultsPage'
import { ReviewHistoryPage } from './pages/hr/ReviewHistoryPage'
import { StandardRegisterPage, StandardsListPage } from './pages/hr/StandardsPage'
import { GraphPage } from './pages/hr/GraphPage'
import { FileValidationPage, ExtractionPage } from './pages/career/FileProcessingPages'
import { ManagerReviewPage } from './pages/career/ManagerPages'
import { MyProfilePage, SubmissionPage } from './pages/MyProfilePage'
import type { UserRole } from './types'
import { ROLE_HOME } from './domain/users'
import { setPendingPath, watchLinks } from './services/deepLink'

const CareerUploadPage = lazy(() => import('./pages/career/CareerUploadPage').then(module => ({ default: module.CareerUploadPage })))

function RequireRole({ roles }: { roles: UserRole[] }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  // 로그인했지만 권한이 없는 화면(다른 역할의 링크·알림 등)은 내 첫 화면으로 보낸다
  if (!roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role]} replace />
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
      <Route path="/hr/processing" element={<CareerProcessingPage />} />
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
    </Route>
    <Route element={<RequireRole roles={['hr', 'pm', 'employee', 'manager']} />}>
      <Route path="/career/upload" element={<Suspense fallback={<LoadingState>경력 입력 정보를 불러오는 중…</LoadingState>}><CareerUploadPage /></Suspense>} />
    </Route>
  </Route>

  <Route path="*" element={<Navigate to="/login" replace />} />
  </>
))

/**
 * jevra://open/… (Slack 알림 버튼 등)으로 앱 화면을 연다 (#123). 로그인 전이면 로그인한 뒤 연다(LoginPage).
 * 로그인한 동안 온 Slack 로그인 콜백은 쓸 데가 없으니 버린다. 남겨 두면 다음 로그인 화면이 만료된 요청으로 처리한다.
 */
function DeepLinks() {
  const { user } = useAuth()
  const signedIn = user !== null
  useEffect(() => watchLinks('open', ({ path }) => {
    if (signedIn) location.hash = path
    else setPendingPath(path)
  }), [signedIn])
  useEffect(() => { if (signedIn) return watchLinks('slack-callback', () => {}) }, [signedIn])
  return null
}

export default function App() {
  return <AuthProvider><DeepLinks /><RouterProvider router={router} /></AuthProvider>
}
