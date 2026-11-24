import { loadDirectory } from '../mock/directory'
import { directoryAccountIds, mockAccounts } from '../mock/accounts'
import type { User } from '../types'

export async function login(identifier: string, password: string): Promise<User | null> {
  void password // 현재는 테스트 인증이며 실제 검증은 BE 연결 시 교체한다.
  const id = identifier.trim().toLowerCase()
  let found = Object.hasOwn(mockAccounts, id) ? mockAccounts[id] : null
  if (found && (id === 'pm' || id === 'employee')) {
    const directory = loadDirectory()
    const row = directory.find(user => user.id === directoryAccountIds[id])
    if (directory.length) found = row ? { ...found, role: row.role } : null
  }
  // 디렉터리와 연결된 테스트 계정의 역할은 다음 로그인부터 적용한다.
  // HR·팀장 테스트 계정은 디렉터리가 비어 있어도 화면 확인용으로 유지한다.
  if (found && (id === 'hr' || id === 'manager')) {
    const row = loadDirectory().find(user => user.id === id)
    if (row) found = { ...found, role: row.role }
  }
  return found ? { ...found } : null
}

export async function logout(): Promise<void> {
  // BE 연결 시 서버 세션 종료로 교체한다.
}
