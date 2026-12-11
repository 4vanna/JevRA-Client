import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { isElectron } from '../domain/desktop'
import { ROLE_HOME } from '../domain/users'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { getSlackConfig, SLACK_CALLBACK, slackAuthorizeUrl, slackRedirectUri, type SlackConfig } from '../services/auth'
import { takePendingPath, watchLinks } from '../services/deepLink'
import { FieldError, Toast } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { ThemeSwitch } from '../components/ThemeSwitch'
import type { HorseHandle } from '../components/HorseCanvas'
import logo from '../assets/login-logo.png'
import styles from './LoginPage.module.css'

// three.js와 말 모델이 커서 로그인 화면에서만 따로 내려받는다. 불러오는 동안에도 로그인 폼은 바로 쓸 수 있다.
const HorseCanvas = lazy(() => import('../components/HorseCanvas').then(module => ({ default: module.HorseCanvas })))

const AUTO_LOGOUT = {
  idle: '1시간 동안 사용하지 않아 로그아웃되었습니다. 다시 로그인해 주세요.',
  lock: '절전 모드 또는 화면 잠금으로 로그아웃되었습니다. 다시 로그인해 주세요.',
  expired: '로그인이 만료되어 로그아웃되었습니다. 다시 로그인해 주세요.',
} as const
const CONNECTION_FAILURE = { title: '로그인 서버 연결에 실패했습니다.', detail: '연결을 확인하고 다시 시도해 주세요.' }

type ToastState = { title: string; detail?: string; ok?: boolean }

export function LoginPage() {
  const { user, login, loginWithSlack, autoLogout } = useAuth()
  // 이미 로그인한 채 로그인 화면에 오면(없는 주소 등) 내 첫 화면으로 보낸다. 여기서 로그인한 경우는 아래 navigate가 맡는다
  const [signedInAtOpen] = useState(() => user)
  const navigate = useNavigate()
  const horse = useRef<HorseHandle>(null)
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  // 자동 로그아웃 안내는 자리를 비운 사이 지나가지 않도록 토스트 대신 입력란 아래에 남겨 둔다. 다시 로그인하면 지워진다.
  const [errors, setErrors] = useState<{ id?: string; pw?: string; auth?: string; slack?: string }>(() => autoLogout ? { auth: AUTO_LOGOUT[autoLogout] } : {})
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [slack, setSlack] = useState<SlackConfig | null>(null)   // null = 서버 Slack 로그인 꺼짐 → 버튼 숨김
  const [slackWaiting, setSlackWaiting] = useState(false)   // Electron: 기본 브라우저에서 Slack 로그인을 하는 중

  // 서버가 알려 준 입력 오류(틀린 비밀번호, 등록 안 된 Slack 계정 등)는 입력란·버튼 아래에, 연결·서버 오류는 토스트로 보여 준다.
  const fail = (error: unknown, field: 'auth' | 'slack') => {
    // Slack 403 = 다른 워크스페이스이거나 HR이 미리 등록하지 않은 이메일
    if (error instanceof ApiError && error.status < 500)
      return setErrors({ [field]: field === 'slack' && error.status === 403 ? `${error.message} HR에게 등록을 요청하세요.` : error.message })
    setErrors({})
    setToast(CONNECTION_FAILURE)
  }

  const finishSlack = async (callbackUrl: string) => {
    setSlackWaiting(false)
    setSaving(true)
    try {
      const user = await loginWithSlack(callbackUrl)
      navigate(takePendingPath() ?? ROLE_HOME[user.role])
    } catch (error) { fail(error, 'slack') } finally { setSaving(false) }
  }
  const finishRef = useRef(finishSlack)
  useEffect(() => { finishRef.current = finishSlack })

  useEffect(() => {
    getSlackConfig().then(setSlack)
    // 웹: Slack 이 이 개발 서버의 콜백 주소로 돌려보낸 경우 (해시 라우터라 index.html 이 열림)
    if (location.pathname === SLACK_CALLBACK) {
      const url = location.href
      history.replaceState(null, '', `/${location.hash}`)
      void finishRef.current(url)
    }
    // Electron: 브라우저 → 서버 중계 페이지 → jevra://auth/slack/callback 으로 앱에 돌아온다 (#123, services/deepLink.ts)
    return watchLinks('slack-callback', ({ url }) => void finishRef.current(url))
  }, [])

  const startSlack = () => {
    if (!slack || saving) return
    setErrors({})
    const url = slackAuthorizeUrl(slack, slackRedirectUri())
    if (!isElectron()) return location.assign(url)
    // main 이 앱 창 대신 기본 브라우저로 연다 (electron/main.ts). 브라우저를 닫았으면 다시 누를 수 있다 — 새 요청이 이전 요청을 대신한다.
    window.open(url)
    setSlackWaiting(true)
  }

  if (signedInAtOpen) return <Navigate to={ROLE_HOME[signedInAtOpen.role]} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = {
      id: id.trim() ? undefined : '이메일을 입력해 주세요.',
      pw: pw ? undefined : '비밀번호를 입력해 주세요.',
    }
    if (next.id || next.pw) return setErrors(next)
    if (saving) return
    setSaving(true)
    try {
      const user = await login(id, pw)
      navigate(takePendingPath() ?? ROLE_HOME[user.role])
    } catch (error) { fail(error, 'auth') } finally { setSaving(false) }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.drag} aria-hidden="true" />
      <div className={styles.themeControl}><ThemeSwitch /></div>
      <section className={styles.stage}>
        <button
          className={styles.replay}
          type="button"
          aria-label="애니메이션 다시 재생"
          onClick={() => horse.current?.replay()}
        >
          <Icon name="rotate-right" size={18} />
        </button>
        <Suspense fallback={null}><HorseCanvas ref={horse} className={styles.canvas} /></Suspense>
      </section>

      <main className={styles.panels}>
        <Card sub="사내 인재를 그래프로 찾고, 프로젝트에 바로 배치합니다.">
          <form onSubmit={submit} noValidate>
            <div className={styles.field}>
              <label htmlFor="id">이메일</label>
              <input
                id="id" autoComplete="username" placeholder="name@sk.com"
                className={errors.id ? styles.invalid : ''}
                value={id} onChange={e => setId(e.target.value)}
              />
              <FieldError>{errors.id}</FieldError>
            </div>
            <div className={styles.field}>
              <label htmlFor="pw">비밀번호</label>
              <input
                id="pw" type="password" autoComplete="current-password" placeholder="비밀번호 입력"
                className={errors.pw ? styles.invalid : ''}
                value={pw} onChange={e => setPw(e.target.value)}
              />
              <FieldError>{errors.pw ?? errors.auth}</FieldError>
            </div>
            <button disabled={saving} className={`${styles.btn} ${styles.pri}`}>로그인</button>
            {slack && <>
              <div className={styles.or}>또는</div>
              <button type="button" disabled={saving} className={styles.slack} onClick={startSlack}>
                <SlackLogo />Sign in with Slack
              </button>
              {slackWaiting && !errors.slack && <p className={styles.slackHint} role="status">
                브라우저에서 Slack 로그인을 마치면 JevRA로 돌아옵니다. 브라우저가 열리지 않았다면 버튼을 다시 눌러 주세요.
              </p>}
              <FieldError>{errors.slack}</FieldError>
            </>}
          </form>
        </Card>
      </main>

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  )
}

// Slack 공식 로고 (Sign in with Slack 버튼 가이드: 로고는 항상, 바꾸지 않고)
function SlackLogo() {
  return (
    <svg viewBox="0 0 122.8 122.8" aria-hidden="true">
      <path fill="#e01e5a" d="M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9zm6.5 0c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z" />
      <path fill="#36c5f0" d="M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2zm0 6.5c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9h32.3z" />
      <path fill="#2eb67d" d="M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2zm-6.5 0c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z" />
      <path fill="#ecb22e" d="M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9zm0-6.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z" />
    </svg>
  )
}

function Card({ sub, children }: { sub: string; children: ReactNode }) {
  return (
    <section className={`${styles.form} ${styles.enter}`}>
      <div className={styles.formContent}>
        <h1 className={styles.heading}>
          <img className={`${styles.logo} brand-mark`} src={logo} alt="" />
          JevRA
        </h1>
        <p className={styles.sub}>{sub}</p>
        {children}
      </div>
      <footer className={styles.foot}>
        <span>© 2026 JevRA</span>
        <div className={styles.credits}>
          <span>아이콘 · Flaticon UIcons</span>
        </div>
      </footer>
    </section>
  )
}
