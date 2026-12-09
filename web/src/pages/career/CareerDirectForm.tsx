import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router-dom'
import { sections, type Section } from '../../config/careerFields'
import { type Category } from '../../config/standards'
import { useAuth } from '../../contexts/AuthContext'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState, Toast, ToastStack } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getStandards } from '../../services/standards'
import { CareerFileError, getCareer, getCareerDraft, saveCareerDraft, getCareerTemplate, submitCareerTemplate, sameMarkdownMessage, type CareerDraft } from '../../services/career'
import { approvedMarkdown, currentSubmission, hasCareerRows, latestCareerEntries, revisionReasonOf, statusOf, submissionEntries } from '../../domain/career'
import { populatedEntries, submissionMarkdown } from '../../domain/careerTemplate'
import { CareerSubmitError, CareerValidationError, SameCareerError, countMissingRequired, type CareerFieldError } from '../../domain/careerValidation'
import { checkDraft, countRows, fieldInputId, formMessageId, removedRow, shownKey, withEmptyRows, withObject, type RemovedRow } from './careerDraft'
import { useCareerDraft, useCareerImport } from './useCareerDraft'
import { AutoTag, CareerFieldInput, ProjectGroup, RemoveButton, RepeatGroup, type CareerEditor, type Catalog } from './CareerFormFields'
import styles from './CareerDirectForm.module.css'

const categories: Category[] = ['job', 'grade', 'skillset', 'skill', 'team', 'project', 'company', 'domain', 'role']
const areas = [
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
  if (query.data.record.unlinked) return <><h1 className="page-title">경력 입력</h1><EmptyState>계정에 팀원 번호가 연결되지 않았어요. HR에 문의해 주세요.</EmptyState></>
  return <TemplateForm userId={userId} revisionId={revisionId} {...query.data} />
}

/** 오류 위치 안내: '프로젝트 수행이력 › 프로젝트 1 › 프로젝트명' */
const fieldPath = (entries: CareerDraft['entries'], { group, entryId, field }: CareerFieldError) => {
  const index = (entries[group] ?? []).findIndex(row => row.id === entryId)
  return [areas.find(area => area.id === areaOf(group))?.title, `${sections[group].item ?? sections[group].title} ${index + 1}`, field].join(' › ')
}
// 팀장 제출 목록과 같은 'MM.DD' 형식
const shortDate = (value: string) => new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' }).format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')

const downloadFile = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = name; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function TemplateForm({ userId, revisionId, record, draft, catalog }: InitialData & { userId: string; revisionId?: string }) {
  // 한 번에 한 건만 제출한다. 승인 대기 중이면 잠그고, 보완 요청 중이면 그 제출 건을 고쳐 다시 낸다.
  const current = currentSubmission(record)
  const locked = current !== undefined && statusOf(current) === 'pending'
  const revision = current && statusOf(current) === 'revision' ? current : undefined
  const approved = approvedMarkdown(record)
  const restored = !locked && draft?.revisionId === revision?.id ? draft : null
  const initialEntries = restored?.entries ?? latestCareerEntries(record)
  const [hadCareer] = useState(() => countRows(initialEntries) > 0)
  const { draft: state, dirty, markSaved, ...actions } = useCareerDraft(() => ({
    ...(restored ?? { revisionId: revision?.id }),
    entries: withEmptyRows(initialEntries),
  }))
  const importCareer = useCareerImport()
  // 기존 경력으로 채워졌거나 md를 올린 뒤에는 업로드 버튼이 '다시 업로드'가 된다.
  const uploaded = hadCareer || Boolean(state.importInfo)
  const [busy, setBusy] = useState<'import' | 'save' | 'submit' | 'download' | null>(null)
  const busyRef = useRef(false)
  const [sameToast, setSameToast] = useState(false)
  const [submitFailed, setSubmitFailed] = useState(false)
  // 지운 행마다 되돌리기 토스트를 하나씩 쌓는다(최대 3개, 넘치면 오래된 것부터 닫음).
  const [removed, setRemoved] = useState<(RemovedRow & { group: Section })[]>([])
  const [message, setMessage] = useState<{ text: string; kind: 'success' | 'filled' | 'warning' | 'error' } | null>(restored ? { text: '임시 저장한 내용을 불러왔어요.', kind: 'success' } : null)
  const [collapsed, setCollapsed] = useState<string[]>([])
  // 값이 없어 숨긴 항목 중 화면에 꺼낸 칸. 내용을 지워도 이 화면에서는 계속 보인다.
  const [shown, setShown] = useState<string[]>([])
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
  /** 행을 지우고 되돌리기 토스트를 띄운다. 입력이 없는 빈 행은 바로 지운다. */
  function removeRow(group: Section, id: string) {
    const rows = state.entries[group] ?? []
    const index = rows.findIndex(row => row.id === id)
    const row = rows[index]
    actions.remove(group, id)
    if (!row || !Object.values(row.values).some(value => value.trim())) return
    setRemoved(current => [...current, { group, ...removedRow(rows, index, current.filter(item => item.group === group)) }].slice(-3))
  }
  const closeRemoved = (id: string) => setRemoved(current => current.filter(item => item.row.id !== id))
  const show = (id: string, field: string) => setShown(current => current.includes(shownKey(id, field)) ? current : [...current, shownKey(id, field)])
  const editor: CareerEditor = {
    draft: state, catalog, invalid, busy: !!busy, locked, shown, add: actions.add, remove: removeRow,
    update(group, id, field, value) { setInvalid(null); show(id, field); actions.update(group, id, field, value) },
    reveal(group, id, field) {
      show(id, field)
      requestAnimationFrame(() => document.getElementById(fieldInputId(group, id, field))?.focus())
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
    setMessage({ text: error.required
      ? `필수 항목 ${countMissingRequired(populatedEntries(state.entries))}개가 비어 있어서 제출하지 못했어요 · ${fieldPath(state.entries, error)}`
      : error.message, kind: 'error' })
  }
  async function download() {
    if (busyRef.current) return
    busyRef.current = true; setBusy('download')
    try { downloadFile(await getCareerTemplate(), 'JevRA_경력_템플릿.md') }
    catch { notify({ text: '템플릿을 내려받지 못했어요. 다시 시도해 주세요.', kind: 'error' }) }
    finally { busyRef.current = false; setBusy(null) }
  }
  /** 지금 입력창 내용을 그대로 md로 내려받는다. 저장하지 않은 수정도 포함한다. */
  function downloadMine() {
    downloadFile(submissionMarkdown(state.entries), `${user?.name ?? userId}_경력기술서.md`)
  }
  async function importFile(file: File) {
    if (busyRef.current) return
    busyRef.current = true; setBusy('import')
    const outcome = await importCareer(file)
    if (fileInput.current) fileInput.current.value = ''
    if (outcome.status === 'stale') return
    busyRef.current = false; setBusy(null)
    if (outcome.status === 'failed') {
      const { error } = outcome
      notify({ text: error instanceof CareerFileError ? error.message
        : `업로드한 파일이 경력 템플릿 형식과 달라 입력창에 반영하지 못했어요 · ${error instanceof Error ? `${error.message} ` : ''}템플릿을 내려받아 다시 작성하거나 아래 입력창에 직접 입력해 주세요.`, kind: 'error' })
      return
    }
    const { result } = outcome
    actions.replaceWithImport(result)
    // 입력창이 파일 내용으로 바뀌었으니 이전 행 되돌리기는 더 이상 맞지 않는다.
    setInvalid(null); setCollapsed([]); setRemoved([])
    notify({ text: `${file.name} 반영 완료 · ${countRows(result.entries)}개 항목을 채웠어요. 내용을 확인하고 제출해 주세요.`, kind: 'filled' })
    jump('profile')
  }
  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    if (!file.name.toLowerCase().endsWith('.md')) {
      notify({ text: `md 파일만 올릴 수 있어요 · 받은 파일: ${file.name} — 템플릿을 내려받아 작성한 뒤 다시 올리거나, 아래 입력창에 바로 입력해 주세요`, kind: 'error' })
      return
    }
    if (dirty) setPendingFile(file)
    else void importFile(file)
  }
  function validate() {
    const problem = checkDraft(state, approved)
    if (problem?.kind === 'field') showFieldError(problem.error)
    else if (problem?.kind === 'empty') notify({ text: '제출할 경력을 한 줄 이상 입력해 주세요.', kind: 'error' })
    else if (problem?.kind === 'same') { notify(null); setSameToast(true) }
    return !problem
  }
  async function save(submit: boolean) {
    if (busyRef.current || locked || (submit && !validate())) return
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
        navigate('/me', { state: revision ? { revised: true } : { submitted: true } })
      } else {
        await saveCareerDraft(userId, state); markSaved()
        notify({ text: '임시 저장했어요. 팀장에게는 보이지 않아요.', kind: 'success' })
      }
    } catch (error) {
      if (submit && error instanceof CareerValidationError) showFieldError(error.issue)
      else if (submit && error instanceof SameCareerError) { notify(null); setSameToast(true) }
      else if (submit && error instanceof CareerSubmitError) notify({ text: error.message, kind: 'error' })
      else if (submit) {
        // E-07: 제출 실패는 토스트와 [다시 제출]로 알린다. 입력 내용은 임시 저장해 둔다.
        try { await saveCareerDraft(userId, state); markSaved(); notify(null); setSubmitFailed(true) }
        catch { notify({ text: '제출과 임시 저장에 실패했어요. 입력창의 내용은 유지돼요. 다시 시도해 주세요.', kind: 'error' }) }
      } else notify({ text: '임시 저장하지 못했어요. 입력창의 내용은 유지돼요. 다시 시도해 주세요.', kind: 'error' })
    } finally { busyRef.current = false; setBusy(null) }
  }

  if (revisionId && revisionId !== revision?.id) return <><RetryState title="보완할 제출을 찾을 수 없거나 이미 처리됐어요." onRetry={() => navigate('/me')} /><Link to="/me">마이페이지로 돌아가기</Link></>
  return <form ref={formRef} className={styles.page} onSubmit={(event: FormEvent) => { event.preventDefault(); void save(true) }}>
    <h1 className="page-title">경력 입력</h1>
    <div className={`${styles.templateBar} ${locked ? styles.lockBar : ''}`}>
      {locked
        ? <div role="status"><strong>승인 대기 중{current.createdAt ? ` · ${shortDate(current.createdAt)} 제출` : ''}</strong><p>승인 대기 중인 제출이 있어요. 팀장이 HR 전송하거나 보완 요청하기 전까지는 수정·제출할 수 없어요.</p></div>
        : <div><strong>경력 템플릿 (.md)</strong><p>기존 경력이 있으면 최신 경력으로 채워져 있어요. 바로 고치거나, 내려받은 md를 고쳐 다시 올려도 돼요.</p></div>}
      <div className={styles.actions}>
        <button type="button" className="btn" disabled={!!busy || locked} onClick={() => void download()}>템플릿 내려받기</button>
        <button type="button" className="btn" disabled={!!busy} onClick={downloadMine}>내 경력 md로 내려받기</button>
        <button type="button" className={`btn ${uploaded ? '' : 'btn-primary'}`} disabled={!!busy || locked} onClick={() => fileInput.current?.click()}>
          {busy === 'import' ? '파일 읽는 중…' : uploaded ? '다시 업로드' : 'md 파일 업로드'}
        </button>
        <input ref={fileInput} type="file" accept=".md,text/markdown" hidden onChange={pickFile} />
      </div>
    </div>
    {locked && <div className={`${styles.notice} ${styles.submitted}`}>{current.createdAt ? `${shortDate(current.createdAt)}에 제출한` : '제출한'} 내용이에요 · 팀장이 처리하면 다시 고칠 수 있어요</div>}
    {revision && <div className={styles.warning}>보완 요청 · {revisionReasonOf(revision) || '제출 내용을 보완해 주세요.'}{revision.kind === 'file' && !hasCareerRows(submissionEntries(revision)) && <p>이전 제출 파일: {revision.name} · 기존 파일 내용이 없어 템플릿 업로드 또는 직접 작성이 필요해요.</p>}</div>}
    {message && <div id={formMessageId} role={message.kind === 'error' ? 'alert' : 'status'} className={`${styles.notice} ${styles[message.kind]}`}>{message.text}</div>}
    <div className={styles.workspace}>
      <nav className={styles.contents} aria-label="입력 항목"><span>입력 항목</span>{areas.map(area => <button key={area.id} type="button" aria-current={active === area.id ? 'location' : undefined} onClick={() => jump(area.id)}>{area.title}</button>)}</nav>
      <fieldset disabled={!!busy || locked} className={styles.sections}>
        <section id="career-profile" className={styles.section}><h2>프로필</h2><p>경력 및 직무 전문성 요약</p>
          <div className={styles.summary}>{(state.entries.profile ?? []).map(row => sections.profile.fields.map(definition => <CareerFieldInput key={`${row.id}-${definition.name}`} editor={editor} group="profile" row={row} definition={definition} />))}</div>
          <div className={styles.jobs}>{(state.entries.jobs ?? []).map((row, index) => {
            const job = catalog.job?.find(standard => standard[1] === row.values['직무'])
            const skillset = catalog.skillset?.find(standard => standard[1] === row.values['스킬셋'])
            return <div key={row.id} className={styles.jobRow}><fieldset className={styles.jobFields}>
              {sections.jobs.fields.filter(definition => definition.name !== '설명').map(definition => <CareerFieldInput key={definition.name} editor={editor} group="jobs" row={row} definition={definition} />)}
              <CareerFieldInput editor={editor} group="jobs" row={row} definition={{ name: '직무 표준 정의' }} readOnly={job?.[2] ?? ''} />
              <CareerFieldInput editor={editor} group="jobs" row={row} definition={{ name: '스킬셋 표준 역할 범위' }} readOnly={skillset?.[3] ?? ''} />
              {!locked && <RemoveButton label={`직무·스킬셋 ${index + 1} 입력 삭제`} onClick={() => removeRow('jobs', row.id)} />}
            </fieldset></div>
          })}</div>
          {!locked && <button type="button" className={styles.add} onClick={() => actions.add('jobs')}>+ 직무·스킬셋 추가</button>}<p className={styles.help}>※ 직무·스킬셋·레벨은 여기서 한 번만 입력해요. ‘보유역량 및 기술 &gt; 직무 및 스킬셋’에는 자동으로 표시돼요. 표준 정의·역할 범위는 표준 데이터에서 자동으로 채워요.</p>
        </section>
        <section id="career-assignments" className={styles.section}><h2>경력 및 이력</h2><p>주요 경력 · 입사 후 전체 발령/이동 이력</p><RepeatGroup editor={editor} group="assignments" addLabel="발령 이력 추가" columns="1.5fr 1fr 1fr 3fr auto" omit={['발령 기간']} compact /></section>
        <section id="career-projects" className={styles.section}><h2>프로젝트 수행이력</h2><p>본인이 기술한 프로젝트별 수행역할·주요성과·활용기술 (역량 근거)</p><ProjectGroup editor={editor} collapsed={collapsed} onToggle={id => setCollapsed(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])} /></section>
        <section id="career-capabilities" className={styles.section}><h2>보유역량 및 기술</h2><RepeatGroup editor={editor} group="competencies" heading="핵심역량" addLabel="핵심역량 추가" />
          <JobMirrorTable editor={editor} />
          <RepeatGroup editor={editor} group="skills" heading="보유기술" addLabel="기술 추가" columns="1.5fr 1fr auto" />
          {!!state.entries.expertise?.length && <RepeatGroup editor={editor} group="expertise" heading="이전 제출의 전문성·보유 기술" addLabel="전문성 항목 추가" />}
        </section>
        <section id="career-activities" className={styles.section}><h2>자격 및 전문활동</h2><RepeatGroup editor={editor} group="certificates" heading="자격증" addLabel="자격증 추가" omit={['발급기관', '구분']} /><RepeatGroup editor={editor} group="activities" heading="전문가활동" addLabel="전문가활동 추가" omit={['구분 · 유형', '활동 기간', '활동 설명']} /><RepeatGroup editor={editor} group="awards" heading="포상" addLabel="포상 추가" omit={['수여 주체', '수상일']} compact /></section>
      </fieldset>
    </div>
    <footer className={styles.submit}>
      {locked ? <>
        <p>팀장 검토를 기다리고 있어요 · 처리되면 마이페이지와 알림으로 알려 드려요</p>
        <button type="button" className={`btn ${styles.waiting}`} disabled>승인 대기 중</button>
      </> : <>
        {invalid?.required
          ? <p className={styles.required}>필수 항목을 모두 채워야 제출할 수 있어요</p>
          : <p>제출하면 경력 전체(md)가 팀장에게 전송되고 ‘승인 대기’ 상태가 돼요</p>}
        <button type="button" className="btn" disabled={!!busy} onClick={() => void save(false)}>{busy === 'save' ? '저장 중…' : '임시 저장'}</button>
        <button className="btn btn-primary" disabled={!!busy}>{busy === 'submit' ? '제출 중…' : '팀장에게 제출'}</button>
      </>}
      {!revision && (user?.role === 'hr' || user?.role === 'manager') && <Link className={styles.back} to="/career/file-processing">경력 파일 처리</Link>}
    </footer>
    {removed.length > 0 && <ToastStack>{removed.map(item => (
      <Toast ok key={item.row.id} title={`${withObject(sections[item.group].item)} 지웠어요`}
        action={{ label: '되돌리기', disabled: !!busy, onClick: () => actions.restore(item.group, item.row, item.following) }} onClose={() => closeRemoved(item.row.id)} />
    ))}</ToastStack>}
    {submitFailed && <Toast title="제출하지 못했어요" detail="서버 오류로 팀장에게 전송되지 않았어요. 입력 내용은 임시 저장해 뒀어요."
      action={{ label: '다시 제출', onClick: () => void save(true) }} onClose={() => setSubmitFailed(false)} />}
    {sameToast && <Toast title="제출하지 않았어요" detail={sameMarkdownMessage} onClose={() => setSameToast(false)} />}
    {pendingFile && <Modal title="업로드한 내용으로 바꿀까요?" onClose={() => setPendingFile(null)}><p>현재 입력 내용이 파일 내용으로 바뀌어요.</p><div className={styles.actions}><button type="button" className="btn" onClick={() => setPendingFile(null)}>취소</button><button type="button" className="btn btn-primary" onClick={() => { const file = pendingFile; setPendingFile(null); void importFile(file) }}>불러오기</button></div></Modal>}
    {blocker.state === 'blocked' && <Modal title="저장하지 않고 나갈까요?" onClose={() => blocker.reset()}><p>임시 저장하지 않은 입력 내용은 사라져요.</p><div className={styles.actions}><button type="button" className="btn" onClick={() => blocker.reset()}>계속 작성</button><button type="button" className="btn btn-primary" onClick={() => { allowNavigation.current = true; markSaved(); blocker.proceed() }}>나가기</button></div></Modal>}
  </form>
}

/** '보유역량 및 기술 > 직무 및 스킬셋' 표. 프로필에서 입력한 직무·스킬셋을 그대로 보여 주고 설명만 여기서 입력한다. */
function JobMirrorTable({ editor }: { editor: CareerEditor }) {
  return <div className={styles.group}><h3>직무 및 스킬셋</h3><div className={styles.mirror}><table className="table">
    <thead><tr>{['직무', '직무등급', '스킬셋', '스킬셋레벨', '경력', '설명'].map(label => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{(editor.draft.entries.jobs ?? []).map(row => <tr key={row.id}>
      {['직무', '직무등급', '스킬셋', '스킬셋 수준', '직무별 경력'].map(name => <td key={name}>
        <span className={styles.mirrorCell}><span>{row.values[name] || '프로필에서 자동'}</span><AutoTag /></span>
      </td>)}
      <td>
        <label className={styles.srOnly} htmlFor={`description-${row.id}`}>직무 및 스킬셋 설명</label>
        <input id={`description-${row.id}`} value={row.values['설명'] ?? ''} placeholder="주요 경험 및 수행 업무"
          onChange={event => editor.update('jobs', row.id, '설명', event.target.value)} />
      </td>
    </tr>)}</tbody>
  </table></div></div>
}
