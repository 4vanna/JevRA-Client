import { useCallback, useState, type FormEvent } from 'react'
import { Toast } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getStandardOptions } from '../../services/standards'
import { ApiError } from '../../services/api'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import type { UserRow } from '../../services/users'
import { USER_ROLES } from '../../domain/users'
import { ROLE_LABEL } from '../../domain/profile'
import type { UserRole } from '../../types'
import styles from './HrDashboard.module.css'

const names = { team: '팀', job: '직무', title: '직책' } as const
export type UserAction = keyof typeof names | 'role' | 'delete'

export function UserActionModal({ action, user, choices, onClose, onSave }: {
  action: UserAction
  user: UserRow
  choices: UserRow[]
  onClose: () => void
  onSave: (value: UserRow | null) => Promise<void>
}) {
  const editedField = action === 'team' || action === 'job' || action === 'title' ? action : null
  const [value, setValue] = useState(editedField ? user[editedField] : '')
  const [role, setRole] = useState<UserRole>(user.role)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const title = editedField ? `${names[editedField]} 수정` : action === 'delete' ? '사용자를 삭제할까요?' : '역할 변경'
  const optionsQuery = useServiceQuery(useCallback(() => editedField === 'team' || editedField === 'job' ? getStandardOptions(editedField) : Promise.resolve([]), [editedField]))
  const catalog = optionsQuery.data ?? []
  // 팀·직무는 표준 목록에서 고르고, 직책은 직접 입력한다(다른 사용자의 직책은 입력 추천으로만 보여 준다).
  const options = editedField ? [...new Set([user[editedField], ...choices.map(row => row[editedField]), ...catalog.map(option => option.name)])].filter(Boolean) : []
  // 서버는 팀·직무를 ID로 받는다. 고른 이름의 ID는 표준 목록에서, 없으면 그 이름을 쓰는 다른 사용자에게서 찾는다.
  const idOf = (field: 'team' | 'job', name: string) => catalog.find(option => option.name === name)?.id
    ?? choices.find(row => row[field] === name)?.[field === 'team' ? 'teamId' : 'jobId'] ?? null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const next = editedField === 'team' ? { ...user, team: value, teamId: idOf('team', value) }
        : editedField === 'job' ? { ...user, job: value, jobId: idOf('job', value) }
          : editedField ? { ...user, [editedField]: value } : { ...user, role }
      await onSave(action === 'delete' ? null : next)
    } catch (failure) {
      if (failure instanceof Error && failure.message.includes('ID를 찾지 못해')) { setError(failure.message); return }
      // 자기 역할 변경·자기 삭제처럼 서버가 막은 경우는 서버 안내를 그대로 보여 준다.
      if (failure instanceof ApiError && failure.status < 500) { setError(failure.message); return }
      setError(editedField ? `${names[editedField]} 변경 사항을 저장하지 못했습니다.` : action === 'role' ? '역할 변경 사항을 저장하지 못했습니다.' : '변경을 저장하지 못했습니다.')
    } finally { setSaving(false) }
  }

  return (
    <Modal title={title} onClose={() => { if (!saving) onClose() }}>
      <form onSubmit={submit}>
        <p>선택한 사용자 · <strong>{user.name}</strong></p>
        {editedField === 'title' ? (
          <>
            <input aria-label={names.title} className="input" list="user-title-options" placeholder="직책 입력 (비우면 직책 없음)" disabled={saving}
              value={value} onChange={event => setValue(event.target.value)} />
            <datalist id="user-title-options">{options.map(option => <option key={option} value={option} />)}</datalist>
          </>
        ) : editedField ? (
          <>
            <select aria-label={names[editedField]} className="input" disabled={saving} value={value} onChange={event => setValue(event.target.value)}>
              <option value="">{names[editedField]} 없음</option>
              {options.map(option => <option key={option}>{option}</option>)}
            </select>
            {optionsQuery.error && <p className="small" role="alert">{names[editedField]} 목록을 불러오지 못해 일부만 보여요. <button type="button" className="btn" onClick={optionsQuery.refresh}>다시 불러오기</button></p>}
          </>
        ) : action === 'role' ? (
          <>
            <label className="label" htmlFor="user-role">역할</label>
            <select id="user-role" className="input" value={role} disabled={saving}
              onChange={event => setRole(event.target.value as UserRole)}>
              {USER_ROLES.map(option => <option key={option} value={option}>{ROLE_LABEL[option]}</option>)}
            </select>
            <p className="muted">연결된 계정의 접근 역할은 다음 로그인부터 적용됩니다.</p>
          </>
        ) : (
          <p className="muted">{action === 'delete' ? '삭제하면 사용자 목록에서 제거됩니다.' : '변경 사항은 사용자 목록에 반영됩니다.'}</p>
        )}
        {error && <Toast title={error} onClose={() => setError('')} />}
        <div className={styles.modalActions}>
          <button className="btn" type="button" disabled={saving} onClick={onClose}>취소</button>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? '저장 중…' : action === 'delete' ? '삭제' : '저장'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
