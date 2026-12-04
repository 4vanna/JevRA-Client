// local: 경력 기술서 MD 전체 보기 (서버 GET /api/v1/employees/{id}/profile). 없거나 실패하면 fallback(구조화 이력)
// 렌더러는 경력 기술서에 쓰는 것만: 제목 · 표 · 목록 · **굵게** · _기울임_ · <br>. HTML은 넣지 않고 React 요소로만 (스크립트 주입 없음)
// ponytail: 작은 자체 렌더러. 코드 블록·링크·중첩 목록이 필요해지면 markdown 라이브러리로 교체
import { useCallback, type CSSProperties, type ReactNode } from 'react'
import { useServiceQuery } from '../hooks/useServiceQuery'
import { apiFetch } from '../services/api'

const entity = (s: string) => s.replace(/&#124;/g, '|').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const emph = (s: string, k: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|(?<!\w)_[^_]+_(?!\w))/).map((x, i) =>
  x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={`${k}-${i}`}>{entity(x.slice(2, -2))}</b>
    : x.startsWith('_') && x.endsWith('_') && x.length > 2 ? <i key={`${k}-${i}`}>{entity(x.slice(1, -1))}</i>
    : entity(x))
const inline = (s: string, k: string): ReactNode[] =>
  s.split(/<br\s*\/?>/i).flatMap((part, i) => [i ? <br key={`${k}-br${i}`} /> : null, ...emph(part, `${k}-${i}`)])
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())

const S: Record<string, CSSProperties> = {
  doc: { fontSize: 12, lineHeight: '18px', overflowWrap: 'break-word', wordBreak: 'keep-all' },
  // 열 많은 표는 칸 너비를 지키고 가로 스크롤 (좁은 채팅창에 억지로 맞추면 글자가 한 자씩 쪼개짐)
  wrap: { overflowX: 'auto', margin: '6px 0 10px' },
  table: { borderCollapse: 'collapse', fontSize: 11 },
  cell: { border: '1px solid var(--line, #e5e5e0)', padding: '4px 6px', verticalAlign: 'top', textAlign: 'left',
    minWidth: '5em', maxWidth: '22em', wordBreak: 'keep-all', overflowWrap: 'break-word' },
}

function renderMarkdown(md: string): ReactNode[] {
  const out: ReactNode[] = [], lines = md.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
  for (let i = 0; i < lines.length;) {
    const line = lines[i], t = line.trim(), k = `l${i}`
    if (!t) { i++; continue }
    const h = /^(#{1,6})\s+(.*)$/.exec(t)
    if (h) {
      const level = Math.min(6, h[1].length + 3), Tag = `h${level}` as 'h4'
      out.push(<Tag key={k} style={{ margin: '12px 0 4px', fontSize: [14, 13, 12][level - 4] ?? 12 }}>{inline(h[2], k)}</Tag>); i++; continue
    }
    if (t.startsWith('|')) {   // 표: 연속한 | 줄. 두 번째 줄(---)은 구분선
      const rows: string[][] = []
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
        if (!/^\|?\s*:?-{3,}/.test(lines[i].trim())) rows.push(cells(lines[i]))
      }
      if (!rows.length) continue
      const [head, ...body] = rows
      out.push(<div key={k} style={S.wrap}><table style={S.table}>
        <thead><tr>{head.map((c, j) => <th key={j} style={S.cell}>{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
        <tbody>{body.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} style={S.cell}>{inline(c, `${k}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
      </table></div>)
      continue
    }
    if (/^[-*]\s+/.test(t)) {   // 목록 (들여쓴 항목도 같은 목록으로)
      const items: ReactNode[] = []
      for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]); i++) {
        const indent = /^\s+/.test(lines[i])
        items.push(<li key={i} style={indent ? { marginLeft: 14, listStyle: 'circle' } : undefined}>{inline(lines[i].trim().replace(/^[-*]\s+/, ''), `l${i}`)}</li>)
      }
      out.push(<ul key={k} style={{ margin: '4px 0 8px', paddingLeft: 18 }}>{items}</ul>)
      continue
    }
    out.push(<p key={k} style={{ margin: '4px 0' }}>{inline(t, k)}</p>); i++
  }
  return out
}

export function ProfileMarkdown({ id, fallback }: { id: string; fallback: ReactNode }) {
  const query = useServiceQuery(useCallback(() =>
    apiFetch<{ markdown: string }>(`/api/v1/employees/${encodeURIComponent(id)}/profile`).then(r => r.markdown), [id]))
  if (query.loading) return <p role="status" style={S.doc}>경력 기술서를 불러오는 중…</p>
  if (query.error || !query.data) return <>{fallback}</>
  return <section style={{ ...S.doc, paddingTop: 12, marginTop: 12, borderTop: '1px solid var(--line, #e5e5e0)' }} aria-label="경력 기술서">
    {renderMarkdown(query.data)}
  </section>
}
