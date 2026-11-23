import { useCallback, useRef, useState, type DragEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { FieldError, RetryState, Toast } from '../../components/Feedback'
import teamLock from '../../assets/figma/career-team-lock.svg'
import profileLock from '../../assets/figma/career-profile-lock.svg'
import { profileFields } from '../../domain/profile'
import { getProfile } from '../../services/profile'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { getCareer, submitFileCareer } from '../../services/career'
import { statusOf, type CareerRecord } from '../../domain/career'
import type { Prefill } from '../../domain/profile'
import { CareerDirectForm } from './CareerDirectForm'
import styles from './CareerUpload.module.css'

const ACCEPT = ['.md', '.docx', '.pdf', '.xlsx']
const MAX_MB = 10

function validate(file: File | null): string | null {
  if (!file) return '첨부할 경력 파일을 선택해 주세요.'
  if (!ACCEPT.some(ext => file.name.toLowerCase().endsWith(ext))) return `${ACCEPT.join(', ')} 파일만 제출할 수 있습니다.`
  if (file.size === 0) return '빈 파일은 제출할 수 없습니다.'
  if (file.size > MAX_MB * 1024 * 1024) return `${MAX_MB}MB 이하 파일만 제출할 수 있습니다.`
  return null
}

// Figma 11-1 경력 입력 · 파일 업로드
export function CareerUploadPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const query = useServiceQuery(useCallback(async () => {
    const [record, profile] = await Promise.all([getCareer(userId), getProfile(userId)])
    return { record, profile }
  }, [userId]))
  if (!user) return <Navigate to="/login" replace />
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="경력 입력 정보를 불러오지 못했습니다." onRetry={query.refresh} />
  return <CareerUpload key={userId} {...query.data} />
}

function CareerUpload({ record, profile: profileData }: { record: CareerRecord; profile: Prefill | null }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const revisionId = params.get('revision') ?? undefined
  const revision = revisionId && user
    ? record.submissions.find(item => item.id === revisionId && statusOf(item) === 'revision')
    : undefined
  const direct = revision ? revision.kind === 'direct' : params.get('mode') === 'direct'
  const input = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [toast, setToast] = useState<{ title: string; ok?: boolean } | null>(null)

  const pick = (f: File | null) => { setFile(f); setError(f ? validate(f) : null) }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0] ?? null) }
  const submit = async () => {
    const err = validate(file)
    if (err || !file || !user) return setError(err)
    if (saving) return
    setSaving(true)
    try {
      if (params.get('scenario') === 'submit-error') {
        const next = new URLSearchParams(params)
        next.delete('scenario')
        setParams(next, { replace: true })
        throw new Error('Demo submission failure')
      }
      await submitFileCareer(user.id, file, revision?.id)
      if (revision) {
        navigate('/me', { replace: true, state: { revised: true } })
        return
      }
    } catch {
      setError('파일 제출 내역을 저장할 수 없습니다.')
      return
    } finally { setSaving(false) }
    setError(null)
    setToast({ title: `${file.name} 파일의 제출 내역을 저장했습니다.`, ok: true })
    setFile(null)
    if (input.current) input.current.value = ''
  }

  const profile = profileFields(profileData)

  return (
    <div className={styles.page}>
      <h1 className="page-title">{direct ? '경력 입력' : '경력 입력 · 파일 업로드'}</h1>
      <div className={styles.tabs} role="group" aria-label="경력 입력 방식">
        <button type="button" className={`btn ${direct ? 'btn-primary' : ''}`} aria-pressed={direct} disabled={Boolean(revision && !direct)}
          onClick={() => setParams({ mode: 'direct' })}>직접 입력</button>
        <button type="button" className={`btn ${direct ? '' : 'btn-primary'}`} aria-pressed={!direct} disabled={Boolean(revision && direct)}
          onClick={() => setParams({})}>파일 업로드</button>
      </div>

      {revision && <div className="card"><strong>보완 요청</strong><p>{revision.note}</p></div>}
      <section className="card">
        <h2 className="section-title">내 프로필 <span className="small muted">읽기 전용</span></h2>
        <div className={styles.profile}>
          {profile.map(([label, value], i) => (
            <div key={label}>
              <span className="label">{label}</span>
              <div className={styles.locked}><img src={i === 0 ? teamLock : profileLock} alt="" /> {value}</div>
            </div>
          ))}
        </div>
      </section>

      {user && <div hidden={!direct}><CareerDirectForm key={revision?.id ?? user.id} userId={user.id} revisionId={revision?.id} /></div>}
      <section className="card" hidden={direct}>
        <h2 className="section-title">경력 파일 첨부</h2>
        <div
          className={`${styles.drop} ${dragging ? styles.dragging : ''} ${error ? styles.invalid : ''}`}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {file ? (
            <>
              <b>{file.name}</b>
              <span className="small muted">{(file.size / 1024).toFixed(1)} KB</span>
              <button className="btn" disabled={saving} onClick={() => pick(null)}>다시 선택</button>
            </>
          ) : (
            <>
              <b>파일을 여기에 놓거나 선택하세요</b>
              <span className="small muted">예시 · V0007_경력기술서.md ({ACCEPT.join(', ')} · {MAX_MB}MB 이하)</span>
              <button className="btn" onClick={() => input.current?.click()}>파일 선택</button>
            </>
          )}
          <input
            ref={input} disabled={saving} type="file" hidden accept={ACCEPT.join(',')}
            onChange={e => pick(e.target.files?.[0] ?? null)}
          />
        </div>
        <FieldError>{error}</FieldError>
      </section>

      {!direct && <div className={styles.submit}>
        {!revision && (user?.role === 'hr' || user?.role === 'manager') && (
          <Link className={`btn ${styles.processingLink}`} to="/career/file-processing">경력 파일 처리</Link>
        )}
        <button className="btn btn-primary" disabled={saving} onClick={submit}>파일 제출</button>
      </div>}

      {toast && <Toast title={toast.title} ok={toast.ok} onClose={() => setToast(null)} />}
    </div>
  )
}
