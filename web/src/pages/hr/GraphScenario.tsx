import styles from './GraphPage.module.css'
import { EXCLUDED, PEOPLE, PROJECT } from './scenarioData'

/* 발표 스크린샷용 시나리오 답변 카드 (데이터: scenarioData.ts, 근거 줄기는 그래프 iframe 이 그림) */
export function ScenarioAnswer() {
  return (
    <div className={styles.answer}>
      <p>J10 <b>{PROJECT.name}</b> 참여자 8명 중 Java로 개발한 시니어 2명을 추천해요. 왼쪽 그래프에 프로젝트 → 경력 기록 → 기술 → 사람 근거 경로를 펼쳤어요.</p>
      {PEOPLE.filter(p => p.rank).map(p => (
        <div className={styles.rec} key={p.id}>
          <div className={styles.recHead}>
            <b>{p.rank}. {p.id}</b><span>{p.grade} · {p.job} · {p.years}년</span>
            <strong>{p.score}점</strong>
          </div>
          <div className={styles.jev}>
            <span>Jev 정확도</span>
            <i><i style={{ width: `${p.conf * 100}%` }} /></i>
            <b>{p.conf.toFixed(2)}</b><em>{p.route}</em>
          </div>
          <ul>
            <li>경력 원문 "{p.raw}" → {PROJECT.name} <small>({p.conf.toFixed(2)})</small></li>
            <li>고객사 "{p.client[0]}" → 현대자동차(주) <small>({p.client[1].toFixed(2)})</small></li>
            <li>사용 기술 "{p.techRaw}" → {p.used.join(' · ')}</li>
            <li>보유 기술 Java {p.java} · 역할 {p.role}</li>
            <li>성과: {p.perf}</li>
          </ul>
        </div>
      ))}
      <p className={styles.excluded}><b>제외한 후보</b><br />{EXCLUDED.map(t => <span key={t}>· {t}<br /></span>)}</p>
    </div>
  )
}
