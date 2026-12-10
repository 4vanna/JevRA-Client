import { graphNodeColor } from '../../domain/graphNodeColor'
// local: 분포 집계 → 트리맵 (면적 = 사람 수). 같은 분류(기술 종류)끼리 한 색으로 묶고, 분류 안에서 다시 나눔
// 좌표는 W×H 기준 % 로 그려 채팅창 너비를 따라감 (배치: treemapLayout.ts)
// 호버·포커스: 그 타일을 띄우고 나머지는 흐리게 + 말풍선(이름·분류·인원·비율). 범례에 올리면 그 분류만 강조
import { useState } from 'react'
import styles from './GraphPage.module.css'
import { H, squarify, W, type Rect } from './treemapLayout'

// 색 = 그래프 노드 색들 (public/graph/index.html --n-*, 칩 색). 분류(없으면 타일)마다 한 색, 첫 색은 그 분포 종류의 노드 색
// 글자가 읽히게 테마 표면색에 섞음. 이웃 색끼리 색상이 멀어지게 순서를 섞음
const NODE = [graphNodeColor('tech'), graphNodeColor('domain'), graphNodeColor('job'), graphNodeColor('proj-active'), graphNodeColor('client'), graphNodeColor('person'), graphNodeColor('person-active'), graphNodeColor('time'), graphNodeColor('role'), graphNodeColor('tkind'), graphNodeColor('cgroup'), graphNodeColor('team')]
const tint = (c: string) => `color-mix(in srgb, ${c} 38%, var(--tile-tint))`

export type TreeItem = { id: string; label: string; n: number; group?: string; pct?: number }   // pct = 집계 대상 사람 중 비율
const pos = (r: Rect) => ({ left: `${r.x / W * 100}%`, top: `${r.y / H * 100}%`, width: `${r.w / W * 100}%`, height: `${r.h / H * 100}%` })

export function Treemap({ items, color, onPick }: { items: TreeItem[]; color: string; onPick?: (t: TreeItem) => void }) {
  const [hover, setHover] = useState<string | null>(null)        // 올린 타일 id
  const [legend, setLegend] = useState<string | null>(null)      // 올린 범례 분류
  // 분류 → 합계 큰 순, 분류 안은 사람 수 큰 순 (분류가 없으면 한 묶음, 타일마다 색을 돌려 씀)
  const groups = new Map<string, TreeItem[]>()
  for (const t of items) groups.set(t.group ?? '', [...(groups.get(t.group ?? '') ?? []), t])
  const list = [...groups].map(([g, ts]) => ({ g, ts: [...ts].sort((a, b) => b.n - a.n), n: ts.reduce((s, t) => s + t.n, 0) })).sort((a, b) => b.n - a.n)
  const flat = list.length === 1 && !list[0].g
  const boxes = squarify(list.map(x => x.n), { x: 0, y: 0, w: W, h: H })
  const palette = [color, ...NODE.filter(c => c !== color)]
  const shade = (k: number) => tint(palette[k % palette.length])
  const tiles = list.flatMap((grp, gi) => squarify(grp.ts.map(t => t.n), boxes[gi]).map((r, i) =>
    ({ t: grp.ts[i], r, g: grp.g, rank: i + 1, color: shade(flat ? i : gi) })))
  const on = tiles.find(x => x.t.id === hover)
  const lit = (x: (typeof tiles)[number]) => hover ? x.t.id === hover : legend != null ? x.g === legend : true
  return (
    <>
      <div className={styles.treemap} onPointerLeave={() => setHover(null)}>
        {tiles.map(x => {
          const { t, r } = x
          const cls = `${styles.tile} ${!lit(x) ? styles.tileDim : ''} ${hover === t.id ? styles.tileOn : ''}`
          const props = {
            className: cls, style: { ...pos(r), background: x.color },
            'aria-label': `${x.g ? `${x.g} · ` : ''}${t.label} ${t.n}명`,
            onPointerEnter: () => setHover(t.id), onFocus: () => setHover(t.id), onBlur: () => setHover(null),
          }
          // 글자 배치는 타일 실제 크기로 CSS 가 정함 (컨테이너 쿼리): 두 줄 → 낮으면 한 줄 → 아주 작으면 숨김 (말풍선으로)
          const body = <span className={styles.tileBody}><b>{t.label}</b><span>{t.n}명</span></span>
          return onPick
            ? <button type="button" key={t.id} {...props} onClick={() => onPick(t)}>{body}</button>
            : <div key={t.id} tabIndex={0} {...props}>{body}</div>
        })}
        {on && (   // 말풍선: 타일 위 가운데 (위쪽 타일이면 아래로), 좌우 끝에서는 안쪽으로
          <div className={`${styles.treeTip} ${on.r.y / H < .2 ? styles.treeTipBelow : ''}`} role="tooltip" style={{
            left: `${Math.min(88, Math.max(12, (on.r.x + on.r.w / 2) / W * 100))}%`,
            top: `${(on.r.y / H < .2 ? on.r.y + on.r.h : on.r.y) / H * 100}%`,
          }}>
            <b>{on.t.label}</b>
            {on.g && <small><i style={{ background: on.color }} />{on.g} · 분류 안 {on.rank}위</small>}
            <span>{on.t.n}명{on.t.pct != null && ` · ${Math.round(on.t.pct * 100)}%`}</span>
            {onPick && <small>누르면 그 사람들로 그래프</small>}
          </div>
        )}
      </div>
      {!flat && (
        <p className={styles.treeLegend} onPointerLeave={() => setLegend(null)}>
          {list.map((grp, gi) => (
            <span key={grp.g} className={legend && legend !== grp.g ? styles.tileDim : ''} onPointerEnter={() => setLegend(grp.g)}>
              <i style={{ background: shade(gi) }} />{grp.g} <small>{grp.ts.length}</small>
            </span>
          ))}
        </p>
      )}
    </>
  )
}
