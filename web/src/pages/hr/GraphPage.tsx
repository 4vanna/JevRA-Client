import { mockGraph } from '../../mock/data'
import type { NodeType } from '../../types'
import styles from './GraphPage.module.css'

const STAT_TYPES: { type: NodeType; label: string }[] = [
  { type: 'employee', label: '직원' },
  { type: 'project',  label: '프로젝트' },
  { type: 'company',  label: '고객사' },
  { type: 'skill',    label: '기술' },
]

export function GraphPage() {
  return (
    <div>
      <h2 className={styles.heading}>인재 관계 그래프</h2>
      <p className={styles.sub}>그래프 시각화 라이브러리 연동 예정 (D3 / Cytoscape)</p>

      <div className={styles.stats}>
        {STAT_TYPES.map(({ type, label }) => (
          <div key={type} className={styles.statCard}>
            <div className={styles.statLabel}>{label}</div>
            <div className={styles.statValue}>
              {mockGraph.nodes.filter(n => n.type === type).length}
            </div>
          </div>
        ))}
        <div className={styles.statCard}>
          <div className={styles.statLabel}>관계</div>
          <div className={styles.statValue}>{mockGraph.edges.length}</div>
        </div>
      </div>

      <div className={styles.canvas}>그래프 화면 준비 중</div>
    </div>
  )
}
