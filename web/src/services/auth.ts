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
    if (directory.length) found = row ? { ...found, role: row.pm ? 'pm' : 'employee' } : null
  }
  return found ? { ...found } : null
}

export async function logout(): Promise<void> {
  // BE 연결 시 서버 세션 종료로 교체한다.
}
