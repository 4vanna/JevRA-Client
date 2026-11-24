import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router-dom'
import { sections, type Section } from '../../config/careerFields'
import { type Category } from '../../config/standards'
import { useAuth } from '../../contexts/AuthContext'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { RetryState } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getStandards } from '../../services/standards'
import { getCareer, getCareerDraft, saveCareerDraft, getCareerTemplate, submitCareerTemplate, type CareerDraft } from '../../services/career'
import { hasCareerRows, statusOf, submissionEntries } from '../../domain/career'
import { CareerSubmitError, CareerValidationError, type CareerFieldError } from '../../domain/careerValidation'
import { RegisteredCareer } from './RegisteredCareer'
import { checkDraft, countAdditions, fieldInputId, formMessageId, isDuplicate, withEmptyRows } from './careerDraft'
import { useCareerDraft, useCareerImport } from './useCareerDraft'
import { CareerFieldInput, ProjectGroup, RepeatGroup, type CareerEditor, type Catalog } from './CareerFormFields'
import styles from './CareerDirectForm.module.css'

const categories: Category[] = ['job', 'grade', 'skillset', 'skill', 'team', 'project', 'company', 'domain', 'role']
const areas = [
  { id: 'registered', title: '등록된 경력', groups: [] },
  { id: 'profile', title: '프로필', groups: ['profile', 'jobs'] },
  { id: 'assignments', title: '경력 및 이력', groups: ['assignments'] },
  { id: 'projects', title: '프로젝트 수행이력', groups: ['projects'] },
  { id: 'capabilities', title: '보유역량 및 기술', groups: ['competencies', 'skills', 'expertise'] },
  { id: 'activities', title: '자격 및 전문활동', groups: ['certificates', 'activities', 'awards'] },
] as const
const areaOf = (group: Section) => areas.find(area => (area.groups as readonly string[]).includes(group))?.id ?? 'profile'

type InitialData = { record: Awaited<ReturnType<typeof getCareer>>; draft: CareerDraft | null; catalog: Catalog }

export function CareerDirectForm({ userId, revisionId }: { userId: string; revisionId?: string }) {
  const query = useServiceQuery(useCallback(async () => {
    const [record, draft, catalog] = await Promise.all([
      getCareer(userId), getCareerDraft(userId),
      Promise.all(categories.map(async category => [category, await getStandards(category)] as const)),
    ])
    return { record, draft, catalog: Object.fromEntries(catalog) }
  }, [userId]))
  if (query.loading) return <p role="status">경력 입력 정보를 불러오는 중…</p>
  if (!query.data) return <RetryState title="경력 입력 정보를 불러오지 못했습니다." onRetry={query.refresh} />
  return <TemplateForm userId={userId} revisionId={revisionId} {...query.data} />
}

function TemplateForm({ userId, revisionId, record, draft, catalog }: InitialData & { userId: string; revisionId?: string }) {
  const revision = revisionId ? record.submissions.find(item => item.id === revisionId && statusOf(item) === 'revision') : undefined
  const restored = draft?.revisionId === revisionId ? draft : null
  const { draft: state, dirty, markSaved, ...actions } = useCareerDraft(() => ({
    ...(restored ?? { entries: revision ? submissionEntries(revision) : {}, deletedRows: revision?.deletedRows ?? [], revisionId }),
    entries: withEmptyRows(restored?.entries ?? (revision ? submissionEntries(revision) : {})),
  }))
  const importCareer = useCareerImport(userId)
  const [busy, setBusy] = useState<'import' | 'save' | 'submit' | 'download' | null>(null)
  const busyRef = useRef(false)
  const [message, setMessage] = useState<{ text: string; kind: 'success' | 'warning' | 'error' } | null>(restored ? { text: '임시 저장한 내용을 불러왔어요.', kind: 'success' } : null)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [active, setActive] = useState('profile')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const allowNavigation = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !allowNavigation.current && (currentLocation.pathname !== nextLocation.pathname || new URLSearchParams(currentLocation.search).get('revision') !== new URLSearchParams(nextLocation.search).get('revision')))
  const [invalid, setInvalid] = useState<CareerFieldError | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const registered = record.registered ?? {}
  const issueCount = (area: typeof areas[number]) => (state.issues ?? []).filter(issue => (area.groups as readonly string[]).includes(issue.group)).length
  const additions = countAdditions(state)
  const editor: CareerEditor = {
    draft: state, catalog, invalid, busy: !!busy, add: actions.add, remove: actions.remove,
    update(group, id, field, value) { setInvalid(null); actions.update(group, id, field, value) },
    confirm(group, id, field) {
      const remaining = actions.confirm(group, id, field)
      notify({ text: remaining ? `확인이 필요한 항목이 ${remaining}개 남았어요.` : '업로드한 항목을 모두 확인했어요.', kind: remaining ? 'warning' : 'success' })
    },
  }

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    const panel = formRef.current?.querySelector<HTMLElement>(`.${styles.sections}`)
    if (!panel) return
    const measure = () => {
      const top = panel.getBoundingClientRect().top + 100
      const visible = areas.findLast(area => (formRef.current?.querySelector(`#career-${area.id}`)?.getBoundingClientRect().top ?? Infinity) <= top)
      if (visible) setActive(visible.id)
    }
    panel.addEventListener('scroll', measure, { passive: true })
    return () => panel.removeEventListener('scroll', measure)
  }, [])
  // 오류가 난 입력이 펼쳐진 뒤 해당 입력으로 포커스를 옮겨 위치를 안내한다.
  useEffect(() => {
    if (invalid) document.getElementById(fieldInputId(invalid.group, invalid.entryId, invalid.field))?.focus()
  }, [invalid])

  function jump(id: string) {
    setActive(id)
    const target = formRef.current?.querySelector<HTMLElement>(`#career-${id}`)
    const panel = formRef.current?.querySelector<HTMLElement>(`.${styles.sections}`)
    const scroller = window.matchMedia('(max-width: 760px)').matches ? formRef.current?.closest('main') : panel
    if (target && scroller) scroller.scrollTo({ top: scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top, behavior: 'smooth' })
  }
  // 입력 오류가 아닌 안내로 바뀌면 오류 표시와 aria-describedby 연결도 함께 해제한다.
  function notify(next: typeof message) {
    setInvalid(null)
    setMessage(next)
  }
  const expand = (id: string) => setCollapsed(current => current.filter(item => item !== id))
  function showFieldError(error: CareerFieldError) {
    expand(error.entryId)
    setActive(areaOf(error.group))
    setInvalid(error)
    setMessage({ text: error.message, kind: 'error' })
  }
  async function download() {
    if (busyRef.current) return
    busyRef.current = true; setBusy('download')
    try {
      const markdown = await getCareerTemplate()
      const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url; anchor.download = 'JevRA_경력_템플릿.md'; anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { notify({ text: '템플릿을 내려받지 못했어요. 다시 시도해 주세요.', kind: 'error' }) }
    finally { busyRef.current = false; setBusy(null) }
  }
  async function importFile(file: File) {
    if (busyRef.current) return
    busyRef.current = true; setBusy('import')
    const outcome = await importCareer(file)
    if (fileInput.current) fileInput.current.value = ''
    if (outcome.status === 'stale') return
    busyRef.current = false; setBusy(null)
    if (outcome.status === 'failed') {
      notify({ text: `파일 내용을 채우지 못했어요. ${outcome.error instanceof Error ? outcome.error.message : '다시 업로드하거나 입력창에 직접 작성해 주세요.'}`, kind: 'error' })
      return
    }
    const { result } = outcome
    actions.replaceWithImport(result)
    setInvalid(null); setCollapsed([])
    notify({ text: `${file.name} 내용을 채웠어요. 확인 필요 ${result.issues.length}개${result.duplicateRows.length ? ` · 이미 등록됨 ${result.duplicateRows.length}줄은 제출에서 제외돼요.` : ''}`, kind: result.issues.length ? 'warning' : 'success' })
    jump('profile')
  }
  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (dirty) setPendingFile(file)
    else void importFile(file)
    event.target.value = ''
  }
  function validate() {
    const problem = checkDraft(state)
    if (problem?.kind === 'field') showFieldError(problem.error)
    else if (problem?.kind === 'issues') {
      expand(problem.first.entryId)
      jump(areaOf(problem.first.group))
      notify({ text: `확인이 필요한 항목 ${problem.count}개를 확인해 주세요.`, kind: 'warning' })
    } else if (problem?.kind === 'empty') notify({ text: '제출할 경력을 한 줄 이상 입력하거나 삭제할 등록 경력을 선택해 주세요.', kind: 'error' })
    return !problem
  }
  async function save(submit: boolean) {
    if (busyRef.current || (submit && !validate())) return
    busyRef.current = true; setBusy(submit ? 'submit' : 'save')
    try {
      if (params.get('scenario') === (submit ? 'submit-error' : 'draft-error')) {
        const next = new URLSearchParams(params); next.delete('scenario'); setParams(next, { replace: true })
        throw new Error('저장 연결 실패')
      }
      if (submit) {
        await submitCareerTemplate(userId, state)
        markSaved()
        allowNavigation.current = true
        navigate('/me', { state: revisionId ? { revised: true } : { submitted: true } })
      } else {
        await saveCareerDraft(userId, state); markSaved()
        notify({ text: '임시 저장했어요. 팀장에게는 보이지 않아요.', kind: 'success' })
      }
    } catch (error) {
      if (submit && error instanceof CareerValidationError) showFieldError(error.issue)
      else if (submit && error instanceof CareerSubmitError) notify({ text: error.message, kind: 'error' })
      else if (submit) {
        try { await saveCareerDraft(userId, state); markSaved(); notify({ text: '제출하지 못했어요. 입력 내용은 임시 저장했어요. 다시 제출해 주세요.', kind: 'error' }) }
        catch { notify({ text: '제출과 임시 저장에 실패했어요. 입력창의 내용은 유지돼요. 다시 시도해 주세요.', kind: 'error' }) }
      } else notify({ text: '임시 저장하지 못했어요. 입력창의 내용은 유지돼요. 다시 시도해 주세요.', kind: 'error' })
    } finally { busyRef.current = false; setBusy(null) }
  }

  if (revisionId && !revision) return <><RetryState title="보완할 제출을 찾을 수 없거나 이미 처리됐어요." onRetry={() => navigate('/me')} /><Link to="/me">마이페이지로 돌아가기</Link></>
  return <form ref={formRef} className={styles.page} onSubmit={(event: FormEvent) => { event.preventDefault(); void save(true) }}>
    <h1 className="page-title">경력 입력</h1>
    <div className={styles.templateBar}><div><strong>경력 템플릿 (.md)</strong><p>템플릿을 내려받아 작성한 뒤 업로드하면 아래 입력창에 채워 드려요. 입력창에 바로 작성해도 같은 템플릿 구조로 저장돼요.</p></div><div className={styles.actions}><button type="button" className="btn" disabled={!!busy} onClick={() => void download()}>템플릿 내려받기</button><button type="button" className={`btn ${state.importInfo ? '' : 'btn-primary'}`} disabled={!!busy} onClick={() => fileInput.current?.click()}>{busy === 'import' ? '파일 읽는 중…' : state.importInfo ? '다시 업로드' : 'md 파일 업로드'}</button><input ref={fileInput} type="file" accept=".md,text/markdown" hidden onChange={pickFile} /></div></div>
    {revision && <div className={styles.warning}>보완 요청 · {revision.note || '제출 내용을 보완해 주세요.'}{revision.kind === 'file' && !hasCareerRows(submissionEntries(revision)) && <p>이전 제출 파일: {revision.name} · 기존 파일 내용이 없어 템플릿 업로드 또는 직접 작성이 필요해요.</p>}</div>}
    {message && <div id={formMessageId} role={message.kind === 'error' ? 'alert' : 'status'} className={`${styles.notice} ${styles[message.kind]}`}>{message.text}</div>}
    <div className={styles.workspace}>
      <nav className={styles.contents} aria-label="입력 항목"><span>입력 항목</span>{areas.map(area => <button key={area.id} type="button" aria-current={active === area.id ? 'location' : undefined} onClick={() => jump(area.id)}>{area.title}{issueCount(area) > 0 && <small> · 확인 {issueCount(area)}</small>}</button>)}</nav>
      <fieldset disabled={!!busy} className={styles.sections}>
        <section id="career-registered" className={styles.section}><RegisteredCareer entries={registered} deletedRows={state.deletedRows} onToggle={actions.toggleDeleted} disabled={!!busy} /></section>
        <section id="career-profile" className={styles.section}><h2>프로필</h2><p>경력 및 직무 전문성 요약</p>
          <div className={styles.summary}>{(state.entries.profile ?? []).map(row => sections.profile.fields.map(definition => <CareerFieldInput key={`${row.id}-${definition.name}`} editor={editor} group="profile" row={row} definition={definition} />))}</div>
          <div className={styles.jobs}>{(state.entries.jobs ?? []).map((row, index) => {
            const job = catalog.job?.find(standard => standard[1] === row.values['직무'])
            const skillset = catalog.skillset?.find(standard => standard[1] === row.values['스킬셋'])
            const duplicate = isDuplicate(state, 'jobs', row.id)
            return <div key={row.id} className={`${styles.jobRow} ${duplicate ? styles.duplicate : ''}`}><fieldset disabled={duplicate} className={styles.jobFields}>
              {sections.jobs.fields.filter(definition => definition.name !== '설명').map(definition => <CareerFieldInput key={definition.name} editor={editor} group="jobs" row={row} definition={definition} />)}
              <CareerFieldInput editor={editor} group="jobs" row={row} definition={{ name: '직무 표준 정의' }} readOnly={job?.[2] ?? ''} />
              <CareerFieldInput editor={editor} group="jobs" row={row} definition={{ name: '스킬셋 표준 역할 범위' }} readOnly={skillset?.[3] ?? ''} />
              <button type="button" className={styles.remove} onClick={() => actions.remove('jobs', row.id)} aria-label={`직무·스킬셋 ${index + 1} 입력 삭제`}>삭제</button>
            </fieldset>{duplicate && <p className={styles.duplicateNote}>이미 등록됨 · 등록된 경력과 같아서 제출에서 제외돼요.</p>}</div>
          })}</div>
          <button type="button" className={styles.add} onClick={() => actions.add('jobs')}>+ 직무·스킬셋 추가</button><p className={styles.help}>※ 직무·스킬셋·레벨은 여기서 한 번만 입력해요. ‘보유역량 및 기술 &gt; 직무 및 스킬셋’에는 자동으로 표시돼요. 표준 정의·역할 범위는 표준 데이터에서 자동으로 채워요.</p>
        </section>
        <section id="career-assignments" className={styles.section}><h2>경력 및 이력</h2><p>주요 경력 · 입사 후 전체 발령/이동 이력</p><RepeatGroup editor={editor} group="assignments" addLabel="발령 이력 추가" columns="1.5fr 1fr 1fr 3fr auto" omit={['발령 기간']} compact /></section>
        <section id="career-projects" className={styles.section}><h2>프로젝트 수행이력</h2><p>본인이 기술한 프로젝트별 수행역할·주요성과·활용기술 (역량 근거)</p><ProjectGroup editor={editor} collapsed={collapsed} onToggle={id => setCollapsed(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])} /></section>
        <section id="career-capabilities" className={styles.section}><h2>보유역량 및 기술</h2><RepeatGroup editor={editor} group="competencies" heading="핵심역량" addLabel="핵심역량 추가" />
          <div className={styles.group}><h3>직무 및 스킬셋</h3><div className={styles.mirror}><table className="table"><thead><tr>{['직무', '직무등급', '스킬셋', '스킬셋 수준', '경력', '설명'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{(state.entries.jobs ?? []).map(row => <tr key={row.id}>{['직무', '직무등급', '스킬셋', '스킬셋 수준', '직무별 경력'].map(name => <td key={name}>{row.values[name] || '프로필에서 자동'}</td>)}<td><label className={styles.srOnly} htmlFor={`description-${row.id}`}>직무 및 스킬셋 설명</label><input id={`description-${row.id}`} value={row.values['설명'] ?? ''} placeholder="주요 경험 및 수행 업무" readOnly={isDuplicate(state, 'jobs', row.id)} onChange={event => editor.update('jobs', row.id, '설명', event.target.value)} /></td></tr>)}</tbody></table></div></div>
          <RepeatGroup editor={editor} group="skills" heading="보유기술" addLabel="기술 추가" columns="1.5fr 1fr auto" />
          {!!state.entries.expertise?.length && <RepeatGroup editor={editor} group="expertise" heading="이전 제출의 전문성·보유 기술" addLabel="전문성 항목 추가" />}
        </section>
        <section id="career-activities" className={styles.section}><h2>자격 및 전문활동</h2><RepeatGroup editor={editor} group="certificates" heading="자격증" addLabel="자격증 추가" omit={['발급기관', '구분']} /><RepeatGroup editor={editor} group="activities" heading="전문가활동" addLabel="전문가활동 추가" omit={['구분 · 유형', '활동 기간', '활동 설명']} /><RepeatGroup editor={editor} group="awards" heading="포상" addLabel="포상 추가" omit={['수여 주체', '수상일']} compact /></section>
      </fieldset>
    </div>
    <footer className={styles.submit}><p>제출하면 팀장에게 전송되고 ‘승인 대기’ 상태가 돼요{(additions > 0 || state.deletedRows.length > 0) && <strong> · 추가 {additions}줄 · 삭제 {state.deletedRows.length}줄</strong>}</p><button type="button" className="btn" disabled={!!busy} onClick={() => void save(false)}>{busy === 'save' ? '저장 중…' : '임시 저장'}</button><button className="btn btn-primary" disabled={!!busy}>{busy === 'submit' ? '제출 중…' : '팀장에게 제출'}</button><button type="button" className={styles.back} disabled={!!busy} onClick={() => navigate('/me')}>마이페이지</button>{!revision && (user?.role === 'hr' || user?.role === 'manager') && <Link className={styles.back} to="/career/file-processing">경력 파일 처리</Link>}</footer>
    {pendingFile && <Modal title="업로드한 내용으로 바꿀까요?" onClose={() => setPendingFile(null)}><p>현재 입력 내용이 파일 내용으로 바뀌어요. 등록된 경력과 삭제 예정 선택은 유지돼요.</p><div className={styles.actions}><button type="button" className="btn" onClick={() => setPendingFile(null)}>취소</button><button type="button" className="btn btn-primary" onClick={() => { const file = pendingFile; setPendingFile(null); void importFile(file) }}>불러오기</button></div></Modal>}
    {blocker.state === 'blocked' && <Modal title="저장하지 않고 나갈까요?" onClose={() => blocker.reset()}><p>임시 저장하지 않은 입력 내용은 사라져요.</p><div className={styles.actions}><button type="button" className="btn" onClick={() => blocker.reset()}>계속 작성</button><button type="button" className="btn btn-primary" onClick={() => { allowNavigation.current = true; markSaved(); blocker.proceed() }}>나가기</button></div></Modal>}
  </form>
}
