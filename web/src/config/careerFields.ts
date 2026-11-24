import type { Category } from './standards'

export type Field = { name: string; kind?: 'date' | 'long'; category?: Category; choices?: string[] }
export const sections = {
  profile: {
    title: '프로필', detail: '전체 경력과 근속연수를 작성하세요.', item: '프로필',
    fields: [{ name: '전체 경력' }, { name: '근속연수' }],
  },
  jobs: {
    title: '직무 및 스킬셋', detail: '직무와 스킬셋은 여기에서 한 번만 입력하세요.', item: '직무·스킬셋',
    fields: [{ name: '직무', category: 'job' }, { name: '직무등급', category: 'grade' },
      { name: '스킬셋', category: 'skillset' }, { name: '스킬셋 수준', choices: ['Lv.1', 'Lv.2', 'Lv.3', 'Lv.4', 'Lv.5'] },
      { name: '직무별 경력' }, { name: '스킬셋 부여일', kind: 'date' }, { name: '설명', kind: 'long' }],
  },
  competencies: {
    title: '핵심역량', detail: '경험과 성과를 바탕으로 작성하세요.', item: '핵심역량',
    fields: [{ name: '핵심역량', kind: 'long' }],
  },
  skills: {
    title: '보유기술', detail: '보유 기술과 숙련도를 작성하세요.', item: '기술',
    fields: [{ name: '보유 기술', category: 'skill' }, { name: '숙련도', choices: ['상', '중', '하'] }],
  },
  projects: {
    title: '프로젝트 수행이력',
    detail: '프로젝트별로 작성하세요. 작성한 이력은 접어서 보관할 수 있습니다.',
    item: '프로젝트',
    fields: [
      { name: '프로젝트명', category: 'project' }, { name: '고객사', category: 'company' },
      { name: '도메인', category: 'domain' }, { name: '수행 역할', category: 'role' },
      { name: '시작일', kind: 'date' }, { name: '종료일', kind: 'date' },
      { name: '프로젝트 사용 기술', category: 'skill' }, { name: '고객 커버 범위' },
      { name: '주요성과 및 수행 내용', kind: 'long' },
    ],
  },
  expertise: {
    title: '전문성·보유 기술',
    detail: '직무에 연결된 스킬셋과 보유 기술을 작성하세요.',
    item: '전문성·보유 기술',
    fields: [
      { name: '스킬셋', category: 'skillset' }, { name: '직무별 경력' },
      { name: '보유 기술 분류' }, { name: '보유 기술', category: 'skill' },
      { name: '숙련도', choices: ['초급', '중급', '고급'] }, { name: '경력 기간' },
      { name: '핵심 역량', kind: 'long' },
    ],
  },
  assignments: {
    title: '발령 이력', detail: '발령받은 팀과 해당 기간의 수행 업무를 작성하세요.', item: '발령 이력',
    fields: [{ name: '팀 이름', category: 'team' }, { name: '발령 기간' }, { name: '시작일', kind: 'date' }, { name: '종료일', kind: 'date' }, { name: '수행 업무 및 조직 맥락', kind: 'long' }],
  },
  certificates: {
    title: '자격증', detail: '보유한 자격증을 한 건씩 추가하세요.', item: '자격증',
    fields: [{ name: '자격증명' }, { name: '발급기관' }, { name: '구분' }, { name: '취득일', kind: 'date' }],
  },
  activities: {
    title: '전문가 활동', detail: '발표, 기고 등 전문가 활동 경험을 작성하세요.', item: '전문가 활동',
    fields: [{ name: '활동명' }, { name: '구분 · 유형' }, { name: '활동 기간' }, { name: '활동 설명', kind: 'long' }],
  },
  awards: {
    title: '포상', detail: '수상한 포상과 관련 내용을 작성하세요.', item: '포상',
    fields: [{ name: '포상명' }, { name: '수여 주체' }, { name: '수상일', kind: 'date' }, { name: '포상 사유', kind: 'long' }],
  },
} satisfies Record<string, { title: string; detail: string; item: string; fields: Field[] }>

export type Section = keyof typeof sections
type Values = Record<string, string>
type Entry = { id: string; values: Values }
export const groups = Object.keys(sections) as Section[]

export type CareerEntries = Partial<Record<Section, Entry[]>>
