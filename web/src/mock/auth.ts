import { loadDirectory } from './directory'
import { directoryAccountIds, mockAccounts } from './accounts'
import type { User } from '../types'

export async function login(identifier: string, password: string): Promise<User | null> {
  void password // 서버 없이 화면만 확인하는 테스트 로그인이라 비밀번호를 확인하지 않는다.
  const id = identifier.trim().toLowerCase()
  let found = Object.hasOwn(mockAccounts, id) ? mockAccounts[id] : null
  if (found && (id === 'pm' || id === 'employee')) {
    const directory = loadDirectory()
    const row = directory.find(user => user.id === directoryAccountIds[id])
    if (directory.length) found = row ? { ...found, role: row.role, team: row.team || null } : null
  }
  // 디렉터리와 연결된 테스트 계정의 역할은 다음 로그인부터 적용한다.
  // HR·팀장 테스트 계정은 디렉터리가 비어 있어도 화면 확인용으로 유지한다.
  if (found && (id === 'hr' || id === 'manager')) {
    const row = loadDirectory().find(user => user.id === id)
    if (row) found = { ...found, role: row.role, team: row.team || null }
  }
  return found ? { ...found } : null
}
