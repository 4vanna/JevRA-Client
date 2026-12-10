import { LoadingState, EmptyState, RetryState } from '../../components/Feedback'
import { useCallback, useMemo } from 'react'
import { graphNodeColor } from '../../domain/graphNodeColor'
import { directionParticle } from '../../domain/koreanParticles'
import { extractCompareEvidence, type EvidenceTarget } from '../../domain/evidence'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { getProfileMarkdown } from '../../services/profiles'
import type { Card } from './GraphResultCard'
import styles from './GraphPage.module.css'
import type { Holder, LevelResult } from './skillLevelData'

/* 성장 비교(평균 대비) 채팅 카드. 산점도는 왼쪽 그래프 영역이 담당하고, 채팅에서는 수준 요약과 사용자 경력 원문의 산정 근거를 보여 준다. */
const f1 = (n: number) => n.toFixed(1)
const SKILL_LABELS = ['없음', '하', '중', '상']
const fmtLevel = (lv: number, isSkill: boolean) => isSkill ? (SKILL_LABELS[Math.max(0, Math.min(3, Math.round(lv)))] ?? `${lv}`) : `Lv.${lv}`
const levelWithRo = (lv: number, isSkill: boolean) => {
  const text = fmtLevel(lv, isSkill)
  const particle = directionParticle(text, isSkill ? '으로' : '로')
  return { text, particle }
}
const fmtMean = (lv: number, isSkill: boolean) => isSkill ? `${f1(lv)}점 (${fmtLevel(lv, true)})` : `Lv.${f1(lv)}`
const holderLabel = (h: Holder) => h.anonymous ? '' : (h.name ?? h.id)

function SourceBasis({ r, onExpand }: { r: LevelResult; onExpand?: (c: Card) => void }) {
  const { target: t, skillset: s } = r
  const isSkill = r.basis === 'MEMBER_SKILL'
  const cleanName = s.name.replace(/\s*숙련도$/, '').trim()
  const canLoad = Boolean(t.id && !t.id.startsWith('anon:') && t.id !== 'target')
  const query = useServiceQuery(useCallback(
    async () => canLoad ? getProfileMarkdown(t.id) : null,
    [canLoad, t.id],
  ))
  const items = useMemo(
    () => query.data
      ? extractCompareEvidence(query.data.markdown, { basis: r.basis, name: s.name, job: s.job, extraNames: r.evidenceNames })
      : [],
    [query.data, r.basis, s.name, s.job, r.evidenceNames],
  )
  const evidenceTargets = useMemo<EvidenceTarget[]>(() => [{
    kind: isSkill ? '보유기술' : '스킬셋',
    label: cleanName || s.name,
    color: isSkill ? graphNodeColor('tech') : graphNodeColor('job'),
    projectIds: [],
    names: [...new Set([cleanName, s.name, ...r.evidenceNames].map(x => x.trim()).filter(Boolean))],
  }], [isSkill, cleanName, s.name, r.evidenceNames])

  const openFull = () => {
    if (!onExpand) return
    const who = holderLabel(t) || t.id
    onExpand({
      id: t.id,
      name: who,
      rank: '-',
      meta: [t.grade, `${isSkill ? '총 경력' : '직무별 경력'} ${f1(t.years)}년`, `${s.name} ${fmtLevel(t.level, isSkill)}`].filter(Boolean).join(' · '),
      chips: [{ t: `${s.name} ${fmtLevel(t.level, isSkill)}`, kind: isSkill ? '보유기술' : '스킬셋', color: isSkill ? graphNodeColor('tech') : graphNodeColor('job'), hit: true }],
      basis: {
        title: '산정 근거 · 경력 원문',
        rows: items.length
          ? items.map(item => ({ kind: `${item.section} · 원문 ${item.line}줄`, note: '', text: item.text }))
          : [{ kind: isSkill ? '보유기술' : '스킬셋', note: '', text: `${s.name} ${fmtLevel(t.level, isSkill)} · ${isSkill ? '총 경력' : '직무별 경력'} ${f1(t.years)}년` }],
      },
      career: {},
      profileId: t.id,
      evidence: evidenceTargets,
    })
  }

  return (
    <section className={styles.lvEvidence} aria-label="원문 산정 근거">
      <div className={styles.lvEvidenceHead}>
        <h4>{isSkill ? '원문 산정 근거 · 보유기술 및 경력' : '원문 산정 근거 · 스킬셋 수준'}</h4>
        {query.data && onExpand && (
          <button type="button" className={styles.lvEvidenceBtn} onClick={openFull}>원문 크게 보기</button>
        )}
      </div>
      {query.loading && <LoadingState className={styles.lvEvidenceEmpty}>경력 기술서 원문에서 산정 근거를 찾는 중…</LoadingState>}
      {!query.loading && query.error && (
        <RetryState title="경력 기술서 원문을 불러오지 못해 비교 기준 값만 표시했어요." onRetry={query.refresh} inline />
      )}
      {!query.loading && !query.error && !query.data && (
        <EmptyState inline>승인된 경력 기술서 원문이 없어 비교 기준 값으로 표시했어요.</EmptyState>
      )}
      {!query.loading && query.data && !items.length && (
        <EmptyState inline>원문에서 일치하는 항목을 찾지 못했어요. 원문 크게 보기로 전체 내용을 확인할 수 있어요.</EmptyState>
      )}
      {!query.loading && items.length > 0 && (
        <ul className={styles.lvEvidenceList}>
          {items.map(item => (
            <li key={item.line} className={styles.lvEvidenceItem}>
              <div className={styles.lvEvidenceMeta}>
                <strong>{item.section}</strong>
                <span>원문 {item.line}줄</span>
              </div>
              {item.pairs && item.pairs.length > 0 ? (
                <dl className={styles.lvEvidencePairs}>
                  {item.pairs.map((pair, idx) => (
                    <div key={`${item.line}-${idx}`}>
                      <dt>{pair.label}</dt>
                      <dd>{pair.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={styles.lvEvidenceText}>{item.text}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function LevelAnswer({ r, onExpand }: { r: LevelResult; onExpand?: (c: Card) => void }) {
  const { band: b, target: t, skillset: s } = r
  const isSkill = r.basis === 'MEMBER_SKILL'
  const refN = b.n || r.overall.n
  const pct = refN ? Math.round((b.below / refN) * 100) : 0
  const refMean = b.n > 0 ? b.mean : r.overall.mean
  const diff = t.level - refMean
  const tone = r.tone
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
      <table className={styles.kv}>
        <tbody>
          <tr>
            <th>{who}</th>
            <td>{[`${f1(t.years)}년`, t.grade].filter(Boolean).join(' · ')} · <b>{fmtLevel(t.level, isSkill)}</b></td>
            <td>{r.showAverage ? `평균 대비 ${diff >= 0 ? '+' : ''}${f1(diff)}` : ''}</td>
          </tr>
          {r.showAverage && <tr><th>평균</th><td>{fmtMean(b.mean, isSkill)} (중앙값 {fmtMean(b.median, isSkill)})</td><td>전체 {fmtMean(r.overall.mean, isSkill)}</td></tr>}
          {r.showAverage && t.grade && r.grade.n > 0 && <tr><th>같은 등급</th><td>{t.grade} 평균 {fmtMean(r.grade.mean, isSkill)}</td><td>{r.grade.n}명</td></tr>}
          <tr><th>표준편차</th><td>{b.sd.toFixed(2)}</td><td>{r.z != null ? `z ${r.z >= 0 ? '+' : ''}${r.z.toFixed(2)}` : '비교군 동일'}</td></tr>
          <tr><th>백분위</th><td>하위 {pct}%</td><td>{refN}명 중</td></tr>
        </tbody>
      </table>
      <SourceBasis r={r} onExpand={onExpand} />
      <p className={styles.rule}>
        {s.id} {s.name} · {isSkill ? '보유기술 · 숙련도 없음(0)–상(3)' : `${s.job} 직무 · 스킬셋 수준 Lv.1–5`} · 비교 연차대는 {careerLabel} ±2년{b.n < 10 ? ' · 비교 인원이 적어 참고용' : ''}
      </p>
    </div>
  )
}
