import { mockGraph } from '../../mock/data'
import type { NodeType } from '../../types'

const NODE_TYPES: { type: NodeType; label: string }[] = [
  { type: 'employee', label: '직원' },
  { type: 'project',  label: '프로젝트' },
  { type: 'company',  label: '고객사' },
  { type: 'skill',    label: '기술' },
]

export function GraphPage() {
  return (
    <div>
      <h2 style={{ margin: '0 0 8px' }}>인재 관계 그래프</h2>
      <p style={{ color: '#888', marginBottom: 24, fontSize: 14 }}>그래프 시각화 라이브러리 연동 예정</p>

      <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
        {NODE_TYPES.map(({ type, label }) => (
          <div key={type} style={{ background: '#fff', borderRadius: 6, padding: '12px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 80 }}>
            <div style={{ fontSize: 12, color: '#888' }}>{label}</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>
              {mockGraph.nodes.filter(n => n.type === type).length}
            </div>
          </div>
        ))}
        <div style={{ background: '#fff', borderRadius: 6, padding: '12px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 80 }}>
          <div style={{ fontSize: 12, color: '#888' }}>관계</div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{mockGraph.edges.length}</div>
        </div>
      </div>

      <div style={{
        background: '#fff',
        borderRadius: 8,
        padding: 24,
        minHeight: 320,
        boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ccc',
        fontSize: 16,
        border: '2px dashed #eee',
      }}>
        그래프 화면 준비 중
      </div>
    </div>
  )
}
