import { lazy, Suspense, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { USE_MOCK_AUTH } from '../config/api'
import { ApiError } from '../services/api'
import { FieldError, Toast } from '../components/Feedback'
import { Icon } from '../components/Icon'
import type { HorseHandle } from '../components/HorseCanvas'
import logo from '../assets/logo.png'
import styles from './LoginPage.module.css'

// three.js와 말 모델이 커서 로그인 화면에서만 따로 내려받는다. 불러오는 동안에도 로그인 폼은 바로 쓸 수 있다.
const HorseCanvas = lazy(() => import('../components/HorseCanvas').then(module => ({ default: module.HorseCanvas })))

const HOME = { hr: '/hr', pm: '/pm/graph', employee: '/me', manager: '/manager/review' } as const

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const horse = useRef<HorseHandle>(null)
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [errors, setErrors] = useState<{ id?: string; pw?: string; auth?: string }>({})
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const connectionFailure = '로그인 서버 연결에 실패했습니다.'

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
      setToast(connectionFailure)
    } finally { setSaving(false) }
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

      <main className={styles.form}>
        <div className={styles.formContent}>
          <h1 className={styles.heading}>
            <img src={logo} alt="" />
            JevRA
          </h1>
          <p className={styles.sub}>사내 인재를 그래프로 찾고, 프로젝트에 바로 배치합니다.</p>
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
              <div className={styles.row}>
                <label htmlFor="pw">비밀번호</label>
                <a href="#" onClick={e => { e.preventDefault(); setToast('비밀번호 재설정 서버에 연결할 수 없습니다.') }}>비밀번호 재설정</a>
              </div>
              <input
                id="pw" type="password" autoComplete="current-password"
                className={errors.pw ? styles.invalid : ''}
                value={pw} onChange={e => setPw(e.target.value)}
              />
              <FieldError>{errors.pw ?? errors.auth}</FieldError>
            </div>
            <button disabled={saving} className={`${styles.btn} ${styles.pri}`}>로그인</button>
            <div className={styles.or}>또는</div>
            <button type="button" className={`${styles.btn} ${styles.sec}`} onClick={() => setToast(connectionFailure)}>
              사내 SSO로 계속
            </button>
          </form>
          {USE_MOCK_AUTH && <p className={styles.hint}>목업 계정: <code>hr</code>, <code>pm</code>, <code>employee</code>, <code>manager</code> (비밀번호 아무거나)</p>}
        </div>
        <footer className={styles.foot}>
          <span>© 2026 JevRA</span>
          <div className={styles.credits}>
            <span>아이콘 · Flaticon UIcons</span>
          </div>
        </footer>
      </main>

      {toast && <Toast title={toast} detail="연결을 확인하고 다시 시도해 주세요." onClose={() => setToast(null)} />}
    </div>
  )
}
