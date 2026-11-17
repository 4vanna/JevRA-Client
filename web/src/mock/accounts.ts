import type { User } from '../types'

export const mockAccounts: Record<string, User> = {
  hr: { id: 'hr', name: '김지원', role: 'hr' },
  pm: { id: 'pm', name: '박서연', role: 'pm' },
  employee: { id: 'employee', name: '이도현', role: 'employee' },
  manager: { id: 'manager', name: '박민서', role: 'manager' },
}

export const directoryAccountIds = { employee: 'V015', pm: 'V023' } as const

export const managerReports = [mockAccounts.employee, mockAccounts.pm]
