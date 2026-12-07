import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { isCompanyEmail, signup, type SignupRole } from '../services/auth'
import { FieldError, Toast } from '../components/Feedback'
import { Icon } from '../components/Icon'
import type { HorseHandle } from '../components/HorseCanvas'
import logo from '../assets/logo.png'
import styles from './LoginPage.module.css'

// three.js와 말 모델이 커서 로그인 화면에서만 따로 내려받는다. 불러오는 동안에도 로그인 폼은 바로 쓸 수 있다.
const HorseCanvas = lazy(() => import('../components/HorseCanvas').then(module => ({ default: module.HorseCanvas })))

const HOME = { hr: '/hr', pm: '/pm/graph', employee: '/me', manager: '/manager/review' } as const
// 서버 가입 API는 직급 대신 역할(role)을 받는다.
const RANKS: { value: SignupRole; label: string }[] = [
  { value: 'EMPLOYEE', label: '팀원' },
  { value: 'TEAM_LEAD', label: '팀장' },
  { value: 'PM', label: 'PM' },
  { value: 'HR', label: 'HR' },
]
const CONNECTION_FAILURE = { title: '로그인 서버 연결에 실패했습니다.', detail: '연결을 확인하고 다시 시도해 주세요.' }

type Mode = 'login' | 'signup'
type ToastState = { title: string; detail?: string; ok?: boolean }

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const horse = useRef<HorseHandle>(null)
  // 보이는 카드와 방금 뒤로 넘어간 카드. 보이는 카드는 오른쪽에서 들어온다(처음 열 때 포함).
  const [mode, setMode] = useState<Mode>('login')
  const [left, setLeft] = useState<Mode | null>(null)
  const [signupKey, setSignupKey] = useState(0)
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [errors, setErrors] = useState<{ id?: string; pw?: string; auth?: string }>({})
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    if (left) document.getElementById(mode === 'login' ? 'id' : 'signup-name')?.focus({ preventScroll: true })
  }, [mode, left])

  const switchTo = (next: Mode) => {
    setLeft(mode)
    setMode(next)
  }
  const cardClass = (name: Mode) => `${styles.form} ${name === mode ? styles.enter : name === left ? styles.leave : styles.idle}`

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
      if (params.get('scenario') === 'connection-error') {
        setParams({}, { replace: true })
        throw new Error('Demo connection failure')
      }
      const user = await login(id, pw)
      navigate(HOME[user.role])
    } catch (error) {
      // 서버가 알려 준 입력 오류(틀린 비밀번호 등)는 입력란 아래에, 연결·서버 오류는 토스트로 보여 준다.
      if (error instanceof ApiError && error.status < 500) return setErrors({ auth: error.message })
      setErrors({})
      setToast(CONNECTION_FAILURE)
    } finally { setSaving(false) }
  }

  const signedUp = (email: string) => {
    setId(email)
    setPw('')
    setErrors({})
    setSignupKey(key => key + 1)
    switchTo('login')
    setToast({ ok: true, title: '회원가입이 완료되었습니다.', detail: '가입한 이메일로 로그인해 주세요.' })
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.drag} aria-hidden="true" />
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
        <Card className={cardClass('login')} hidden={mode !== 'login'} sub="사내 인재를 그래프로 찾고, 프로젝트에 바로 배치합니다.">
          <form onSubmit={submit} noValidate>
            <div className={styles.field}>
              <label htmlFor="id">이메일</label>
              <input
                id="id" autoComplete="username" placeholder="예: name@sk.com"
                className={errors.id ? styles.invalid : ''}
                value={id} onChange={e => setId(e.target.value)}
              />
              <FieldError>{errors.id}</FieldError>
            </div>
            <div className={styles.field}>
              <label htmlFor="pw">비밀번호</label>
              <input
                id="pw" type="password" autoComplete="current-password"
                className={errors.pw ? styles.invalid : ''}
                value={pw} onChange={e => setPw(e.target.value)}
              />
              <FieldError>{errors.pw ?? errors.auth}</FieldError>
            </div>
            <button disabled={saving} className={`${styles.btn} ${styles.pri}`}>로그인</button>
            <button type="button" className={`${styles.btn} ${styles.sec}`} onClick={() => switchTo('signup')}>회원가입</button>
          </form>
        </Card>

        <Card className={cardClass('signup')} hidden={mode !== 'signup'} sub="사내 계정으로 가입합니다.">
          <SignupForm key={signupKey} onDone={signedUp} onBack={() => switchTo('login')} onConnectionError={() => setToast(CONNECTION_FAILURE)} />
        </Card>
      </main>

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </div>
  )
}

function Card({ className, hidden, sub, children }: { className: string; hidden: boolean; sub: string; children: ReactNode }) {
  return (
    <section className={className} inert={hidden} aria-hidden={hidden}>
      <div className={styles.formContent}>
        <h1 className={styles.heading}>
          <img src={logo} alt="" />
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

// 서버 오류(이미 가입된 이메일, 허용하지 않는 도메인)는 이메일 아래에 보여 준다.
type SignupErrors = { name?: string; email?: string; pw?: string; role?: string; server?: string }

function SignupForm({ onDone, onBack, onConnectionError }: { onDone: (email: string) => void; onBack: () => void; onConnectionError: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [role, setRole] = useState<SignupRole | ''>('')
  const [errors, setErrors] = useState<SignupErrors>({})
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: SignupErrors = {
      name: name.trim() ? undefined : '이름을 입력해 주세요.',
      email: !email.trim() ? '이메일을 입력해 주세요.' : isCompanyEmail(email) ? undefined : 'sk.com 이메일로만 가입할 수 있습니다.',
      pw: pw.length >= 8 ? undefined : '비밀번호를 8자 이상 입력해 주세요.',
      role: role ? undefined : '직급을 선택해 주세요.',
    }
    setErrors(next)
    if (!role || Object.values(next).some(Boolean) || saving) return
    setSaving(true)
    try {
      await signup({ name, email, password: pw, role })
      onDone(email.trim())
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) return setErrors({ server: error.message })
      onConnectionError()
    } finally { setSaving(false) }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor="signup-name">이름</label>
        <input id="signup-name" autoComplete="name" className={errors.name ? styles.invalid : ''} value={name} onChange={e => setName(e.target.value)} maxLength={100} />
        <FieldError>{errors.name}</FieldError>
      </div>
      <div className={styles.field}>
        <label htmlFor="signup-email">이메일</label>
        <input
          id="signup-email" type="email" autoComplete="email" placeholder="예: name@sk.com" maxLength={255}
          className={errors.email || errors.server ? styles.invalid : ''} value={email} onChange={e => setEmail(e.target.value)}
        />
        <FieldError>{errors.email ?? errors.server}</FieldError>
      </div>
      <div className={styles.field}>
        <label htmlFor="signup-pw">비밀번호</label>
        <input
          id="signup-pw" type="password" autoComplete="new-password" placeholder="8자 이상" maxLength={72}
          className={errors.pw ? styles.invalid : ''} value={pw} onChange={e => setPw(e.target.value)}
        />
        <FieldError>{errors.pw}</FieldError>
      </div>
      <div className={styles.field}>
        <label htmlFor="signup-role">직급</label>
        <select id="signup-role" className={errors.role ? styles.invalid : ''} value={role} onChange={e => setRole(e.target.value as SignupRole)}>
          <option value="" disabled>선택해 주세요</option>
          {RANKS.map(rank => <option key={rank.value} value={rank.value}>{rank.label}</option>)}
        </select>
        <FieldError>{errors.role}</FieldError>
      </div>
      <button disabled={saving} className={`${styles.btn} ${styles.pri}`}>가입하기</button>
      <button type="button" className={`${styles.btn} ${styles.sec}`} onClick={onBack}>로그인으로 돌아가기</button>
    </form>
  )
}
