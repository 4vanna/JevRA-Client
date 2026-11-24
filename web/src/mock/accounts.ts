import type { User } from '../types'

export const mockAccounts: Record<string, User> = {
  hr: { id: 'hr', name: 'HR 테스트 계정', role: 'hr' },
  pm: { id: 'pm', name: 'PM 테스트 계정', role: 'pm' },
  employee: { id: 'employee', name: '구성원 테스트 계정', role: 'employee' },
  manager: { id: 'manager', name: '상급자 테스트 계정', role: 'manager' },
}

export const directoryAccountIds = { employee: 'V015', pm: 'V023' } as const

export const managerReports = [mockAccounts.employee, mockAccounts.pm]
