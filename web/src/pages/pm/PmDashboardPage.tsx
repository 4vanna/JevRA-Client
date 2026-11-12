import styles from './PmDashboard.module.css'

const SECTIONS = [
  {
    icon: '🔍',
    title: '자연어 인재 검색',
    desc: '자연어로 질의하면 관련 직원을 그래프 경로와 함께 조회할 수 있습니다. (FR-04)',
  },
  {
    icon: '⭐',
    title: '인재 후보 추천',
    desc: '프로젝트 요구사항을 입력하면 AI가 적합한 후보를 근거와 함께 추천합니다. (FR-05)',
  },
  {
    icon: '🕸️',
    title: '그래프 탐색',
    desc: '직원·프로젝트·고객사·기술 간 관계를 시각적으로 탐색합니다. (FR-03)',
  },
  {
    icon: '👤',
    title: '인재 상세 조회',
    desc: '직원별 경력·역량·프로젝트 이력을 확인합니다.',
  },
]

export function PmDashboardPage() {
  return (
    <div>
      <h2 className={styles.heading}>PM 대시보드</h2>
      <p className={styles.sub}>PM 전용 기능은 11/21 이후 순차적으로 제공됩니다.</p>
      <div className={styles.grid}>
        {SECTIONS.map(s => (
          <div key={s.title} className={styles.section}>
            <div className={styles.sectionIcon}>{s.icon}</div>
            <div className={styles.sectionTitle}>{s.title}</div>
            <p className={styles.sectionDesc}>{s.desc}</p>
            <span className={styles.wipChip}>준비 중</span>
          </div>
        ))}
      </div>
    </div>
  )
}
