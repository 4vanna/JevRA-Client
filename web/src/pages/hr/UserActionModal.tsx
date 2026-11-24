import { useCallback, useState, type FormEvent } from 'react'
import { Toast } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getStandards } from '../../services/standards'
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
  const optionsQuery = useServiceQuery(useCallback(() => editedField === 'team' || editedField === 'job' ? getStandards(editedField) : Promise.resolve([]), [editedField]))
  const catalog = (optionsQuery.data ?? []).map(row => row[1])
  const options = editedField ? [...new Set([user[editedField], ...choices.map(row => row[editedField]), ...catalog])] : []

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const next = editedField ? { ...user, [editedField]: value } : { ...user, role }
      await onSave(action === 'delete' ? null : next)
    } catch {
      setError(editedField ? `${names[editedField]} 변경 사항을 저장하지 못했습니다.` : action === 'role' ? '역할 변경 사항을 저장하지 못했습니다.' : '변경을 저장하지 못했습니다.')
    } finally { setSaving(false) }
  }

  return (
    <Modal title={title} onClose={() => { if (!saving) onClose() }}>
      <form onSubmit={submit}>
        <p>선택한 사용자 · <strong>{user.name}</strong></p>
        {editedField ? (
          <select aria-label={names[editedField]} className="input" disabled={saving} value={value} onChange={event => setValue(event.target.value)}>
            {options.map(option => <option key={option}>{option}</option>)}
          </select>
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
