import { useState } from 'react'
import styles from './GraphPage.module.css'
import { meanCurve, type Holder, type LevelResult } from './skillLevelData'

/* 경력(x) × 스킬셋 수준·보유기술 숙련도(y) 산점도. 회색 점 = 같은 보유자(타 팀은 익명), 빨간 점 = 질문한 사람, 점선 = 연차별 평균, 옅은 띠 = 비교 연차대 */
const W = 360, H = 220, M = { l: 38, r: 12, t: 14, b: 30 }
const jitter = (id: string) => ((id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % 1000) / 1000 - .5) * .36 // 같은 수준 점이 겹치지 않게
const f1 = (n: number) => n.toFixed(1)
const SKILL_LABELS = ['없음', '하', '중', '상']
const fmtLevel = (lv: number, isSkill: boolean) => isSkill ? (SKILL_LABELS[Math.max(0, Math.min(3, Math.round(lv)))] ?? `${lv}`) : `Lv.${lv}`
const levelWithRo = (lv: number, isSkill: boolean) => {
  const text = fmtLevel(lv, isSkill)
  const particle = isSkill && text !== '하' ? '으로' : '로'
  return { text, particle }
}
const fmtMean = (lv: number, isSkill: boolean) => isSkill ? `${f1(lv)}점 (${fmtLevel(lv, true)})` : `Lv.${f1(lv)}`
const holderLabel = (h: Holder) => h.anonymous ? '' : (h.name ?? h.id)

function Chart({ r }: { r: LevelResult }) {
  const [hover, setHover] = useState<Holder | null>(null)
  const isSkill = r.basis === 'MEMBER_SKILL'
  const ticks = isSkill ? [0, 1, 2, 3] : [1, 2, 3, 4, 5]
  const maxX = Math.max(5, Math.ceil(Math.max(1, ...r.holders.map(h => h.years)) / 5) * 5)
  const x = (v: number) => M.l + (v / maxX) * (W - M.l - M.r)
  const y = (lv: number) => isSkill
    ? M.t + ((3.5 - lv) / 4) * (H - M.t - M.b)
    : M.t + ((5.5 - lv) / 5) * (H - M.t - M.b)
  const curve = r.showAverage ? meanCurve(r.holders).map(p => `${x(p.x)},${y(p.y)}`).join(' ') : ''
  const t = r.target, others = r.holders.filter(h => h !== t)
  const tip = hover ?? t
  const xLabel = isSkill ? '총 경력(년)' : '직무별 경력(년)'
  return (
    <figure className={styles.lvChart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${r.skillset.name} ${xLabel}에 따른 분포, ${holderLabel(t)} ${f1(t.years)}년 ${fmtLevel(t.level, isSkill)}`}>
        <rect x={x(r.band.from)} y={M.t} width={Math.max(0, Math.min(x(r.band.to + 1), W - M.r) - x(r.band.from))} height={H - M.t - M.b} className={styles.lvBand} />
        {ticks.map(lv => (
          <g key={lv}>
            <line x1={M.l} x2={W - M.r} y1={y(lv)} y2={y(lv)} className={styles.lvGrid} />
            <text x={M.l - 6} y={y(lv)} className={styles.lvTickY}>{fmtLevel(lv, isSkill)}</text>
          </g>
        ))}
        {Array.from({ length: maxX / 5 + 1 }, (_, i) => i * 5).map(v => (
          <text key={v} x={x(v)} y={H - M.b + 14} className={styles.lvTickX}>{v}</text>
        ))}
        <text x={W - M.r} y={H - 2} className={styles.lvAxis}>{xLabel}</text>
        {others.map((h, i) => {
          const key = h.id || `anon-${i}`
          return (
            <circle key={key} cx={x(h.years)} cy={y(h.level + jitter(key))} r={hover === h ? 5 : 3.5} className={styles.lvDot}
              onPointerEnter={() => setHover(h)} onPointerLeave={() => setHover(null)} />
          )
        })}
        {curve && <polyline points={curve} className={styles.lvMean} />}
        <circle cx={x(t.years)} cy={y(t.level)} r={6.5} className={styles.lvMe} onPointerEnter={() => setHover(t)} onPointerLeave={() => setHover(null)} />
      </svg>
      <figcaption>
        <span><i className={styles.lvKeyDot} />{r.skillset.name} {r.overall.n}명</span>
        <span><i className={styles.lvKeyMe} />{holderLabel(t)}</span>
        {curve && <span><i className={styles.lvKeyMean} />연차별 평균</span>}
        <span className={styles.lvTip}>{[holderLabel(tip), tip.grade, `${f1(tip.years)}년`, fmtLevel(tip.level, isSkill)].filter(Boolean).join(' · ')}</span>
      </figcaption>
    </figure>
  )
}

export function LevelAnswer({ r }: { r: LevelResult }) {
  const { band: b, target: t, skillset: s } = r
  const isSkill = r.basis === 'MEMBER_SKILL'
  const refN = b.n || r.overall.n
  const pct = refN ? Math.round((b.below / refN) * 100) : 0
  const diff = t.level - b.mean
  const tone = r.z <= -1 ? 'low' : r.z >= 1 ? 'high' : 'mid'
  const compare = tone === 'low' ? ' 보다 낮아요' : tone === 'high' ? ' 보다 높아요' : ' 수준이에요'
  const metricTopic = isSkill ? '숙련도는' : '수준은'
  const careerLabel = isSkill ? '총 경력' : '직무별 경력'
  const who = holderLabel(t)
  const lvRo = levelWithRo(t.level, isSkill)
  return (
    <div className={styles.answer}>
      <p className={styles.lead}>
        {r.showAverage ? (
          <>
            {who}님의 {s.name} {metricTopic} <b>{lvRo.text}</b>{lvRo.particle}, {b.n > 0
              ? `${careerLabel}이 비슷한 ${b.from}–${b.to}년 구성원 ${b.n}명의 평균 ${fmtMean(b.mean, isSkill)}`
              : `전체 보유자 ${r.overall.n}명의 평균 ${fmtMean(r.overall.mean, isSkill)}`}
            <b className={styles.lvVerdict} data-tone={tone}>{compare}</b>.
          </>
        ) : (
          <>{who}님의 {s.name} {metricTopic} <b>{lvRo.text}</b>이에요.</>
        )}
      </p>
      <Chart r={r} />
      <table className={styles.kv}>
        <tbody>
          <tr>
            <th>{who}</th>
            <td>{[`${f1(t.years)}년`, t.grade].filter(Boolean).join(' · ')} · <b>{fmtLevel(t.level, isSkill)}</b></td>
            <td>{r.showAverage ? `평균 대비 ${diff >= 0 ? '+' : ''}${f1(diff)}` : ''}</td>
          </tr>
          {r.showAverage && <tr><th>평균</th><td>{fmtMean(b.mean, isSkill)} (중앙값 {fmtMean(b.median, isSkill)})</td><td>전체 {fmtMean(r.overall.mean, isSkill)}</td></tr>}
          {r.showAverage && t.grade && r.grade.n > 0 && <tr><th>같은 등급</th><td>{t.grade} 평균 {fmtMean(r.grade.mean, isSkill)}</td><td>{r.grade.n}명</td></tr>}
          <tr><th>표준편차</th><td>{b.sd.toFixed(2)}</td><td>z {r.z >= 0 ? '+' : ''}{r.z.toFixed(2)}</td></tr>
          <tr><th>백분위</th><td>하위 {pct}%</td><td>{refN}명 중</td></tr>
        </tbody>
      </table>
      <p className={styles.rule}>
        {s.id} {s.name} · {isSkill ? '보유기술 · 숙련도 없음(0)–상(3)' : `${s.job} 직무 · 스킬셋 수준 Lv.1–5`} · 비교 연차대는 {careerLabel} ±2년{b.n < 10 ? ' · 비교 인원이 적어 참고용' : ''}
      </p>
    </div>
  )
}
