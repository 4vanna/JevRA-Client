// local: 경력 기술서 MD 전체 보기 (서버 GET /api/v1/employees/{id}/profile). 없거나 실패하면 fallback(구조화 이력)
// 추천 근거가 있으면 근거 줄 하이라이트 + 스크롤바 옆 위치 표시 (#94)
// 렌더러는 경력 기술서에 쓰는 것만: 제목 · 표 · 목록 · **굵게** · _기울임_ · <br>. HTML은 넣지 않고 React 요소로만 (스크립트 주입 없음)
// ponytail: 작은 자체 렌더러. 코드 블록·링크·중첩 목록이 필요해지면 markdown 라이브러리로 교체
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { markdownLines, type EvidenceTarget } from '../domain/evidence'
import { useServiceQuery } from '../hooks/useServiceQuery'
import { getEvidenceLines, getProfileMarkdown } from '../services/profiles'
import { ScrollMarks } from './ScrollMarks'
import styles from './ProfileMarkdown.module.css'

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

// 근거 줄: 조건 색으로 옅게 칠하고, 왼쪽에 조건 색 막대 (조건이 여럿이면 색을 위아래로 나눔). 지금 보는 근거는 테두리
const tint = (targets: EvidenceTarget[]) => `${targets[0].color ?? '#2f6fed'}1a`
const strip = (targets: EvidenceTarget[]) => {
  const colors = targets.map(target => target.color ?? '#2f6fed')
  const stops = colors.map((color, i) => `${color} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(', ')
  return `linear-gradient(to bottom, ${stops}) left top / 3px 100% no-repeat`
}
type Marks = { lines: Map<number, EvidenceTarget[]>; order: Map<number, number>; current: number }
function marked(line: number, marks?: Marks): { props: Record<string, unknown>; style?: CSSProperties; targets?: EvidenceTarget[] } {
  const targets = marks?.lines.get(line)
  if (!marks || !targets) return { props: {} }
  const index = marks.order.get(line)!
  return {
    targets,
    props: { 'data-evidence': index, title: `추천 근거: ${targets.map(target => `${target.kind} ${target.label}`).join(' · ')}` },
    style: { background: tint(targets), outline: index === marks.current ? `1px solid ${targets[0].color ?? '#2f6fed'}` : undefined, outlineOffset: -1 },
  }
}

/** 원문 줄 번호(1부터)를 지켜 그린다. marks가 있으면 근거 줄을 표시한다. */
function renderMarkdown(md: string, marks?: Marks): ReactNode[] {
  const out: ReactNode[] = [], lines = markdownLines(md)
  for (let i = 0; i < lines.length;) {
    const line = lines[i], t = line.trim(), k = `l${i}`
    if (!t) { i++; continue }
    const h = /^(#{1,6})\s+(.*)$/.exec(t)
    if (h) {
      const level = Math.min(6, h[1].length + 3), Tag = `h${level}` as 'h4'
      out.push(<Tag key={k} style={{ margin: '12px 0 4px', fontSize: [14, 13, 12][level - 4] ?? 12 }}>{inline(h[2], k)}</Tag>); i++; continue
    }
    if (t.startsWith('|')) {   // 표: 연속한 | 줄. 두 번째 줄(---)은 구분선
      const rows: { cells: string[]; line: number }[] = []
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
        if (!/^\|?\s*:?-{3,}/.test(lines[i].trim())) rows.push({ cells: cells(lines[i]), line: i + 1 })
      }
      if (!rows.length) continue
      const [head, ...body] = rows
      out.push(<div key={k} style={S.wrap}><table style={S.table}>
        <thead><tr>{head.cells.map((c, j) => <th key={j} style={S.cell}>{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
        <tbody>{body.map(r => {
          const m = marked(r.line, marks)
          return <tr key={r.line} {...m.props} style={m.style}>{r.cells.map((c, j) =>
            <td key={j} style={j === 0 && m.targets ? { ...S.cell, background: strip(m.targets) } : S.cell}>{inline(c, `${k}r${r.line}c${j}`)}</td>)}</tr>
        })}</tbody>
      </table></div>)
      continue
    }
    if (/^[-*]\s+/.test(t)) {   // 목록 (들여쓴 항목도 같은 목록으로)
      const items: ReactNode[] = []
      for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]); i++) {
        const indent = /^\s+/.test(lines[i]), m = marked(i + 1, marks)
        items.push(<li key={i} {...m.props} style={{ ...(indent ? { marginLeft: 14, listStyle: 'circle' } : {}), ...m.style }}>{inline(lines[i].trim().replace(/^[-*]\s+/, ''), `l${i}`)}</li>)
      }
      out.push(<ul key={k} style={{ margin: '4px 0 8px', paddingLeft: 18 }}>{items}</ul>)
      continue
    }
    const m = marked(i + 1, marks)
    out.push(<p key={k} {...m.props} style={{ margin: '4px 0', ...m.style }}>{inline(t, k)}</p>); i++
  }
  return out
}

/** index번째 근거 줄이 원문 상자 위쪽 35% 자리에 오게 스크롤한다. */
function scrollToEvidence(box: HTMLDivElement | null, index: number, behavior: ScrollBehavior) {
  const target = box?.querySelectorAll<HTMLElement>('[data-evidence]')[index]
  if (!box || !target) return false
  const offset = target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
  box.scrollTo({ top: offset - box.clientHeight * 0.35, behavior })
  return true
}

/**
 * 경력 기술서 원문. evidence(추천 근거 조건)가 있으면 근거가 된 줄을 조건 색으로 표시하고,
 * 스크롤바 옆에 근거 위치를 보여 준다. 표시와 [이전]·[다음]으로 그 줄로 이동한다 (Figma V3-17-1).
 * 근거 줄을 찾지 못하면 원문만 보여 준다.
 */
export function ProfileMarkdown({ id, fallback, evidence }: { id: string; fallback: ReactNode; evidence?: EvidenceTarget[] }) {
  const query = useServiceQuery(useCallback(() => getProfileMarkdown(id), [id]))
  const profile = query.data
  const found = useServiceQuery(useCallback(async () => profile && evidence?.length ? getEvidenceLines(id, profile, evidence) : [], [id, profile, evidence]))
  const box = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => found.data ?? [], [found.data])
  // 지금 보고 있는 근거 번호. 근거 줄을 새로 찾으면 첫 번째 근거부터 시작한다.
  const [position, setPosition] = useState({ lines, index: 0 })
  const current = position.lines === lines ? position.index : 0
  // 근거 줄을 찾으면 첫 번째 근거로 바로 옮겨, '근거 1 / N' 표시와 화면 위치를 맞춘다(#127).
  useEffect(() => { if (lines.length) scrollToEvidence(box.current, 0, 'auto') }, [lines])
  // 원문 상자는 크게 보기 패널에 남은 높이에 맞춘다. 넘치면 바깥 패널까지 스크롤돼 스크롤이 두 겹이 된다.
  const [fit, setFit] = useState<number>()
  useLayoutEffect(() => {
    const area = box.current?.parentElement
    let outer = area?.parentElement ?? null
    while (outer && !/(auto|scroll)/.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement
    if (!area || !outer) return
    const panel = outer
    const measure = () => {
      const top = area.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop
      setFit(Math.max(240, Math.floor(panel.clientHeight - top - parseFloat(getComputedStyle(panel).paddingBottom))))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [profile, evidence])
  const marks = useMemo<Marks | undefined>(() => lines.length ? {
    lines: new Map(lines.map(item => [item.line, item.targets])), order: new Map(lines.map((item, index) => [item.line, index])), current,
  } : undefined, [lines, current])

  if (query.loading) return <p role="status" style={S.doc}>경력 기술서를 불러오는 중…</p>
  if (query.error || !profile) return <>{fallback}</>
  const doc = renderMarkdown(profile.markdown, marks)
  if (!evidence?.length) return <section style={{ ...S.doc, paddingTop: 12, marginTop: 12, borderTop: '1px solid var(--line, #e5e5e0)' }} aria-label="경력 기술서">{doc}</section>

  function go(index: number) {
    if (scrollToEvidence(box.current, index, 'smooth')) setPosition({ lines, index })
  }
  // 범례: 조건마다 근거 줄 수
  const legend = evidence.map(target => ({ target, count: lines.filter(item => item.targets.includes(target)).length })).filter(item => item.count)

  return (
    <section className={styles.evidence} aria-label="경력 기술서">
      <div className={styles.bar}>
        <strong>경력 기술서 원문</strong>
        {legend.map(({ target, count }) => (
          <span key={`${target.kind}:${target.label}`} className={styles.legend} title={`${target.kind} ${target.label}`}>
            <i style={{ background: `${target.color ?? '#2f6fed'}59`, borderColor: target.color ?? '#2f6fed' }} />{target.kind} {count}줄
          </span>
        ))}
        {lines.length > 0 && <span className={styles.nav}>
          <span className="small muted">근거 {Math.min(current, lines.length - 1) + 1} / {lines.length}</span>
          <button type="button" className="btn" onClick={() => go((current - 1 + lines.length) % lines.length)}>↑ 이전</button>
          <button type="button" className="btn" onClick={() => go((current + 1) % lines.length)}>↓ 다음</button>
        </span>}
      </div>
      {found.loading && <p role="status" className="small muted">추천 근거를 원문에서 찾는 중…</p>}
      {!found.loading && !lines.length && <p className="small muted">원문에서 추천 근거 줄을 찾지 못해 원문만 보여 드려요.</p>}
      <div className={styles.area}>
        <div ref={box} className={styles.scroll} style={{ ...S.doc, maxHeight: fit }} tabIndex={0} aria-label="경력 기술서 원문">{doc}</div>
        <ScrollMarks scroll={box} selector="[data-evidence]" label="추천 근거 위치" markLabel={index => `근거 ${index + 1}로 이동`}
          markStyle={row => ({ colors: (lines[Number(row.dataset.evidence)]?.targets ?? []).map(target => target.color ?? '#2f6fed') })} onGo={go} />
      </div>
    </section>
  )
}
