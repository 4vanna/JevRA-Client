import { useState } from 'react'
import styles from './GraphPage.module.css'
import { meanCurve, type Holder, type LevelResult } from './skillLevelData'

/* 연차(x) × 스킬셋 수준(y) 산점도. 회색 점 = Java 보유 구성원, 빨간 점 = 질문한 사람, 점선 = 연차별 평균, 옅은 띠 = 비교 연차대 */
const W = 360, H = 220, M = { l: 34, r: 12, t: 14, b: 30 }
const jitter = (id: string) => ((id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 1000) / 1000 - .5) * .36 // 같은 수준 점이 겹치지 않게
const f1 = (n: number) => n.toFixed(1)

function Chart({ r }: { r: LevelResult }) {
  const [hover, setHover] = useState<Holder | null>(null)
  const maxX = Math.ceil(Math.max(...r.holders.map(h => h.years)) / 5) * 5
  const x = (v: number) => M.l + (v / maxX) * (W - M.l - M.r)
  const y = (lv: number) => M.t + ((5.5 - lv) / 5) * (H - M.t - M.b)
  const curve = meanCurve(r.holders).map(p => `${x(p.x)},${y(p.y)}`).join(' ')
  const t = r.target, others = r.holders.filter(h => h !== t)
  const tip = hover ?? t
  return (
    <figure className={styles.lvChart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`연차별 ${r.skill} 스킬셋 수준 분포, ${t.name} ${t.years}년 Lv.${t.level}`}>
        <rect x={x(r.band.from)} y={M.t} width={x(r.band.to + 1) - x(r.band.from)} height={H - M.t - M.b} className={styles.lvBand} />
        {[1, 2, 3, 4, 5].map(lv => (
          <g key={lv}>
            <line x1={M.l} x2={W - M.r} y1={y(lv)} y2={y(lv)} className={styles.lvGrid} />
            <text x={M.l - 6} y={y(lv)} className={styles.lvTickY}>Lv.{lv}</text>
          </g>
        ))}
        {Array.from({ length: maxX / 5 + 1 }, (_, i) => i * 5).map(v => (
          <text key={v} x={x(v)} y={H - M.b + 14} className={styles.lvTickX}>{v}</text>
        ))}
        <text x={W - M.r} y={H - 2} className={styles.lvAxis}>연차(년)</text>
        {others.map(h => (
          <circle key={h.id} cx={x(h.years)} cy={y(h.level + jitter(h.id))} r={hover === h ? 5 : 3.5} className={styles.lvDot}
            onPointerEnter={() => setHover(h)} onPointerLeave={() => setHover(null)} />
        ))}
        <polyline points={curve} className={styles.lvMean} />
        <circle cx={x(t.years)} cy={y(t.level)} r={6.5} className={styles.lvMe} onPointerEnter={() => setHover(t)} onPointerLeave={() => setHover(null)} />
      </svg>
      <figcaption>
        <span><i className={styles.lvKeyDot} />{r.skill} 보유 구성원 {r.overall.n}명</span>
        <span><i className={styles.lvKeyMe} />{t.name}</span>
        <span><i className={styles.lvKeyMean} />연차별 평균</span>
        <span className={styles.lvTip}>{tip.name ?? tip.id} · {f1(tip.years)}년 · Lv.{tip.level}</span>
      </figcaption>
    </figure>
  )
}

export function LevelAnswer({ r }: { r: LevelResult }) {
  const { band: b, target: t } = r
  const pct = Math.round((b.below / b.n) * 100)
  const diff = t.level - b.mean
  const verdict = r.z <= -1 ? '동일 연차대 평균보다 낮음' : r.z >= 1 ? '동일 연차대 평균보다 높음' : '동일 연차대 평균 수준'
  return (
    <div className={styles.answer}>
      <section className={styles.block}>
        <h4>질의 해석 · Jev 정규화</h4>
        <div className={styles.field}><small>대상</small><p>"{t.name}" → <b>{t.id} {t.name}</b></p></div>
        <div className={styles.field}><small>스킬셋</small><p>"자바" → <b>S001 {r.skill}</b></p></div>
      </section>
      <section className={styles.block}>
        <h4>연차별 {r.skill} 스킬셋 수준</h4>
        <Chart r={r} />
      </section>
      <section className={styles.block}>
        <h4>동일 연차대 비교 · {b.from}–{b.to}년 ({b.n}명)</h4>
        <p className={styles.lvVerdict} data-tone={r.z <= -1 ? 'low' : r.z >= 1 ? 'high' : 'mid'}>{verdict}</p>
        <table className={styles.kv}>
          <tbody>
            <tr><th>{t.name}</th><td>{f1(t.years)}년 · <b>Lv.{t.level}</b></td><td>{diff >= 0 ? '+' : ''}{f1(diff)}</td></tr>
            <tr><th>평균</th><td>Lv.{f1(b.mean)}</td><td>전체 Lv.{f1(r.overall.mean)}</td></tr>
            <tr><th>표준편차</th><td>{b.sd.toFixed(2)}</td><td>z {r.z >= 0 ? '+' : ''}{r.z.toFixed(2)}</td></tr>
            <tr><th>중앙값</th><td>Lv.{f1(b.median)}</td><td /></tr>
            <tr><th>백분위</th><td>하위 {pct}%</td><td>{b.n}명 중</td></tr>
          </tbody>
        </table>
      </section>
      <p className={styles.rule}>스킬셋 수준: 경력 입력의 '스킬셋 수준'(Lv.1–5) · 연차: 경력 연수 · 연차대: 대상 연차 ±2년 · 목업 데이터</p>
    </div>
  )
}
