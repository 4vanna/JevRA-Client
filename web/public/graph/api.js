// 챗봇 목업 API (JEV-141). 질문 하나를 네 칸으로 나눠 해석하고, 그 조합으로만 검색·그래프를 만듦 (질문별 하드코딩 없음)
//   조건 where   — 사람을 거르는 것 (Jev 가 yes 로 판정): 기술·역할·직무·도메인·고객사·프로젝트·사람·시점·팀·경력
//   찾는 것 find — 결과 노드 (사람, 최대 10명)
//   펼칠 정보 expand — 찾은 사람에서 더 보여줄 관계 (Jev 가 no 로 판정): 기술·역할·도메인·고객사·프로젝트
//   보여주는 방식 view — graph · compare(평균 대비) · aggregate(집계 차트)
// 응답 모양은 AI(POST /api/v1/chat: query·clarify·notice, resolved, pending·option)와 BE 그래프 검색(results + graph.nodes/edges)을 합친 것
// 그래프 데이터(STD)만 보고 계산하는 순수 함수라 index.html 과 tests/graph-api.test.mjs 가 같이 씀
// ponytail: 해석은 낱말 사전·키워드 규칙 목업. 실제 Jev 해석·BE 조회가 붙으면 interpret()·search() 를 API 호출로 교체
(function () {
  const TODAY = '2026-09-01';  // ponytail: 데이터 기준일 고정 (이력 끝 날짜가 2026-10 까지). 실제로는 askedAt
  // ponytail: 팀 정보가 그래프 데이터에 없어 고정 목록. BE 가 로그인한 팀장의 teamIds 로 채움
  const MY_TEAM = Array.from({ length: 12 }, (_, i) => 'P' + String(i + 1).padStart(3, '0'));
  // BE 가 보내는 사람 최대 10명, 사람마다 펼칠 정보는 종류별 3개까지, 그래프의 펼칠 정보 노드는 여러 사람이 공유하는 것부터 15개까지 (노드가 지저분해지지 않게)
  const LIMIT = 10, PER = 3, EXPAND_MAX = 15;

  const FIELD = { tech: 'skillIds', role: 'roleIds', job: 'jobIds', domain: 'domainIds', client: 'clientIds', proj: 'projectIds', person: 'employeeIds' };
  const FIELD_NAME = { skillIds: '기술', roleIds: '역할', jobIds: '직무', domainIds: '도메인', clientIds: '고객사', projectIds: '프로젝트', employeeIds: '구성원', availability: '투입 시점', teamIds: '팀', minCareerYears: '경력' };
  // 펼칠 정보를 뜻하는 일반어. 이름 바로 뒤에 붙으면("금융 도메인", "한국철도공사 프로젝트") 이름의 일부라 펼칠 정보가 아님
  const ASK = { 기술: ['tech'], 스택: ['tech'], 도메인: ['domain'], 고객사: ['client'], 프로젝트: ['proj'], 역할: ['role'], 이력: ['proj', 'role'], 경력: ['proj', 'role'] };
  const EXPAND_NAME = { tech: '보유 기술', role: '역할', domain: '도메인', client: '고객사', proj: '프로젝트' };
  const PURPOSE = {
    employee_search: '사람 찾기', similar_experience: '비슷한 경험', project_review: '프로젝트 점검', available_staff: '투입 가능',
    short_term_support: '단기 지원', growth_check: '성장 점검', skill_distribution: '기술 분포', employee_detail: '구성원 이력',
  };
  // 목적별 기본 펼칠 정보·보여주는 방식 (사용자가 펼칠 정보를 말하지 않았을 때)
  const DEFAULT = {
    employee_search: [[], 'graph'], similar_experience: [['proj', 'role'], 'graph'], project_review: [['tech', 'role'], 'graph'],
    available_staff: [['proj'], 'graph'], short_term_support: [['proj'], 'graph'], growth_check: [['proj'], 'compare'],
    skill_distribution: [['tech'], 'aggregate'], employee_detail: [['proj', 'role'], 'graph'],
  };
  const WORK = { 개발자: 'J05', 개발: 'J05', 아키텍트: 'J03' };  // 꾸밈말 없는 직군 → 직무 (분기 기준표: "개발자" → J05)
  const OUT = /연봉|급여|월급|평가 점수|근태|채용|교육 대상|주소|전화번호/;  // 범위 밖 (채용·교육 판단, 급여·평가·근태·개인정보)
  const JOSA = /(에서|으로|은|는|이|가|을|를|의|에|로|와|과|도|만|들)$/;
  const month = (d, n) => { const [y, m] = d.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
  const monthEnd = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
  const years = s => { const m = /(\d+)년\s*(\d+)?/.exec(s || ''); return m ? +m[1] + (+m[2] || 0) / 12 : 0; };
  const uniq = list => [...new Set(list)];

  function build(STD) {
    const N = Object.fromEntries(STD.nodes.map(n => [n.id, n]));
    const adj = Object.fromEntries(STD.nodes.map(n => [n.id, new Set()]));
    for (let k = 0; k < STD.links.length; k += 3) {
      const a = STD.nodes[STD.links[k]].id, b = STD.nodes[STD.links[k + 1]].id;
      adj[a].add(b); adj[b].add(a);
    }
    const people = STD.nodes.filter(n => n.t === 'person').map(n => n.id);
    const domainId = Object.fromEntries(STD.nodes.filter(n => n.t === 'domain').map(n => [n.l, n.id]));
    const H = Object.fromEntries(people.map(id => [id, (STD.member[id]?.hist || []).map(h => ({
      name: h[0], proj: h[1], start: h[2], end: h[3], clients: h[4].map(c => c[1]), roles: h[5].map(r => r[1]),
      techs: h[6].map(t => t[1]), domains: h[7].map(d => domainId[d]).filter(Boolean),
    }))]));
    const job = id => STD.member[id]?.jobs[0] || [];  // [직무, 직무등급, 스킬셋, 스킬셋 수준, 직무별 경력]
    const ROLES = new Set(Object.values(H).flatMap(hs => hs.flatMap(h => h.roles)));
    // 역할·투입 시점·팀은 그래프 데이터에 노드가 없어 'role:PL' · 'time:2026-10' · 'team:my' 같은 노드를 만들어 씀
    const MADE = { role: v => v, time: v => `${v} 투입 가능`, team: () => '내 팀' };
    const node = id => { const [k, v] = id.split(/:(.*)/); return MADE[k] && v ? { id, t: k, l: MADE[k](v) } : N[id]; };
    const label = id => node(id)?.l ?? id;

    // ---------- 해석 (AI POST /api/v1/chat 목업) ----------
    function find(t, types) {
      const ok = STD.nodes.filter(n => types.includes(n.t));
      const exact = ok.filter(n => n.l.toLowerCase() === t || n.a?.some(a => a.toLowerCase() === t));
      if (exact.length) return exact;
      // 부분 일치는 도메인만 ("금융" → 제1금융·제2금융). 기술·고객사는 짧은 이름이 많아 정확히 같을 때만
      return t.length < 2 ? [] : ok.filter(n => n.t === 'domain' && n.l.toLowerCase().includes(t));
    }
    function interpret(question, pending, option) {
      if (option && pending) { const { label: _, ...o } = option; return { ...pending, ...o, where: { ...pending.where, ...o.where } }; }  // 고른 보기는 다시 해석하지 않음
      const raw = question.trim();
      if (raw.length < 2 || raw.length > 500) return { type: 'notice', reason: 'INVALID_INPUT' };
      if (OUT.test(raw)) return { type: 'notice', reason: 'OUT_OF_SCOPE' };
      let rest = raw.toLowerCase();
      const where = {}, resolved = [], expand = [];
      const add = (field, id, text) => { (where[field] ||= []).includes(id) || where[field].push(id); resolved.push({ text, field, standardIds: [id], name: label(id), status: 'linked' }); };
      // 띄어쓰기가 든 표준 이름(프로젝트 · "Software Development" 같은 직무 · 기술)은 질문에 그대로 있으면 먼저 (긴 이름부터)
      for (const p of STD.nodes.filter(n => n.t !== 'person' && n.l.includes(' ') && rest.includes(n.l.toLowerCase())).sort((a, b) => b.l.length - a.l.length)) {
        if (!rest.includes(p.l.toLowerCase())) continue;
        add(FIELD[p.t], p.id, p.l); rest = rest.replace(p.l.toLowerCase(), ' § ');  // § = 이미 이름으로 읽은 자리
      }
      // 한글·띄어쓰기 역할 이름("데이터 엔지니어", "프론트엔드 개발자")도 질문에 그대로 있으면 먼저. PL·PM 같은 짧은 약어는 낱말 단위로만
      for (const role of [...ROLES].filter(r => r.length >= 4 || /[가-힣]/.test(r)).sort((a, b) => b.length - a.length)) {
        if (!rest.includes(role.toLowerCase())) continue;
        add('roleIds', 'role:' + role, role); rest = rest.replace(role.toLowerCase(), ' § ');
      }
      const id = /\b[a-z]?(\d{3})\b/i.exec(rest);  // V001 · P001 → 그래프 사번 P001
      if (id && N['P' + id[1]]) { add('employeeIds', 'P' + id[1], id[0].toUpperCase()); rest = rest.replace(id[0], ' § '); }
      let prev = false;  // 앞 낱말이 이름이었나 (뒤에 붙은 일반어는 이름의 일부)
      for (const word of rest.split(/[\s,?!.·]+/).filter(Boolean)) {
        const t = word.length > 2 ? word.replace(JOSA, '') : word;
        if (t === '§') { prev = true; continue; }
        if (ASK[t]) { if (!prev) expand.push(...ASK[t]); prev = false; continue; }
        if (WORK[t]) { add('jobIds', WORK[t], word); prev = t === word; continue; }
        if (ROLES.has(t.toUpperCase())) { add('roleIds', 'role:' + t.toUpperCase(), word); prev = t === word; continue; }
        const hit = t.length >= 2 ? find(t, ['tech', 'client', 'domain', 'job']) : [];
        hit.forEach(n => add(FIELD[n.t], n.id, word));
        // 영문 낱말인데 표준에 없으면 확인하지 못한 조건 (조건에 넣지 않음: 틀린 ID 로 거르는 것보다 빼는 쪽)
        if (!hit.length && /^[a-z][a-z0-9.+#-]*$/.test(t)) resolved.push({ text: word, field: null, standardIds: [], status: 'unresolved' });
        prev = hit.length > 0 && t === word;  // 조사가 붙은 이름("개발자의") 뒤의 일반어는 펼칠 정보
      }
      // 시점·경력 (askedAt 기준)
      const mon = /(\d{1,2})월/.exec(raw), career = /(\d+)\s*년\s*(차\s*)?이상/.exec(raw);
      const at = mon ? month(TODAY, (+mon[1] - +TODAY.slice(5, 7) + 12) % 12 || 12) : /다음\s*달/.test(raw) ? month(TODAY, 1) : /이번\s*달/.test(raw) ? month(TODAY, 0) : null;
      if (at) { where.availability = { from: at, to: at }; resolved.push({ text: mon?.[0] ?? (/다음\s*달/.test(raw) ? '다음 달' : '이번 달'), field: 'availability', name: at, status: 'linked' }); }
      if (career) { where.minCareerYears = +career[1]; resolved.push({ text: career[0], field: 'minCareerYears', name: `${career[1]}년 이상`, status: 'linked' }); }

      // 목적: 키워드 + 규칙 보정 (분기 기준표 3번)
      const has = f => where[f]?.length > 0, person = has('employeeIds');
      const others = Object.keys(where).filter(f => f !== 'employeeIds' && f !== 'projectIds');
      const purpose = /정체|성장|평균/.test(raw) ? 'growth_check'
        : /구성|분포|비율|현황/.test(raw) ? 'skill_distribution'
        : /단기/.test(raw) || /우리\s*팀/.test(raw) ? 'short_term_support'
        : /투입|가용/.test(raw) || where.availability ? 'available_staff'
        : person && !others.length && !has('projectIds') ? 'employee_detail'
        : has('projectIds') && !others.length ? 'project_review'
        : has('clientIds') || has('projectIds') ? 'similar_experience'
        : others.length ? 'employee_search' : null;
      if (!purpose) return { type: 'notice', reason: expand.length || resolved.length || /다음\s*주/.test(raw) ? 'NOT_FOUND' : 'OUT_OF_SCOPE', resolved };
      if (purpose === 'short_term_support') { where.teamIds = ['my-team']; where.availability ||= { from: month(TODAY, 0), to: month(TODAY, 1) }; }
      const [defExpand, view] = DEFAULT[purpose];
      const q = { type: 'query', searchType: purpose, where, expand: uniq(expand.length ? expand : defExpand), view, limit: LIMIT, resolved };
      // 필수 조건 (분기 기준표 4-7번): 성장 점검 → 사람, 투입 가능 → 시점. "다음주"는 주 단위라 시점으로 못 풂
      if (purpose === 'growth_check' && !person) return { type: 'clarify', about: 'target', question: '어느 구성원을 볼까요? 사번으로 알려 주세요.', options: [], pending: q };
      if (purpose === 'available_staff' && !where.availability) return {
        type: 'clarify', about: 'time', question: '언제 투입할 사람을 찾으세요?', pending: q,
        options: [0, 1, 2].map(n => { const m = month(TODAY, n); return { label: `${m.slice(0, 4)}년 ${+m.slice(5)}월`, where: { availability: { from: m, to: m } } }; }),
      };
      return q;
    }

    // ---------- 검색 (BE 그래프 검색 + 후보 랭킹 목업) ----------
    // 조건 하나를 사람 하나가 어떻게 만족하는지: 근거 이력 목록 (없으면 불만족). 기술은 보유 기술도 근거
    function evidence(id, field, v) {
      const hs = H[id];
      if (field === 'skillIds') return adj[id].has(v) || hs.some(h => h.techs.includes(v)) ? hs.filter(h => h.techs.includes(v)) : null;
      if (field === 'jobIds') return STD.member[id]?.jobs.some(j => j[0] === N[v].l) ? [] : null;
      if (field === 'employeeIds') return id === v ? [] : null;
      const k = { roleIds: h => h.roles.includes(v.slice(5)), domainIds: h => h.domains.includes(v), clientIds: h => h.clients.includes(v), projectIds: h => h.proj === v }[field];
      const got = hs.filter(k);
      return got.length ? got : null;
    }
    const busy = (id, from, to) => H[id].find(h => h.start <= monthEnd(to) && `${from}-01` <= h.end);
    const ongoing = h => h.start <= TODAY && TODAY <= h.end;

    function search(q) {
      const { where, expand, view } = q;
      const conds = Object.entries(where).filter(([, v]) => Array.isArray(v) && v[0] !== 'my-team').flatMap(([f, ids]) => ids.map(v => [f, v]));
      const pool = where.teamIds ? MY_TEAM.filter(id => N[id]) : people;
      // 조건마다 근거를 모으고, 모든 조건을 만족한 사람만 (같은 종류 여러 개는 하나만 만족해도 됨: "금융" → 제1금융 또는 제2금융)
      const rows = pool.map(id => {
        const reasons = [];
        for (const [f, ids] of Object.entries(where)) {
          if (!Array.isArray(ids) || ids[0] === 'my-team') continue;
          const hit = ids.map(v => [v, evidence(id, f, v)]).filter(([, e]) => e);
          if (!hit.length) return null;
          hit.forEach(([v, e]) => reasons.push({ field: f, standardId: v, name: label(v), projectIds: uniq(e.map(h => h.proj)) }));
        }
        if (where.minCareerYears && Math.max(0, ...(STD.member[id]?.jobs || []).map(j => years(j[4]))) < where.minCareerYears) return null;
        const now = H[id].find(ongoing);
        if (where.availability) {
          const { from, to } = where.availability;
          if (busy(id, from, to)) return null;
          reasons.push({ field: 'availability', value: `${from} 투입 가능` });
        }
        return { employeeId: id, reasons, now, score: reasons.reduce((s, r) => s + (r.projectIds?.length || 0), 0) };
      }).filter(Boolean);
      // 정렬 (랭킹 목업): 근거 이력 많은 순 → 지금 투입 중이지만 시점 전에 끝나는 사람 → 사번 순
      rows.sort((a, b) => b.score - a.score || !!b.now - !!a.now || a.employeeId.localeCompare(b.employeeId));
      const total = rows.length;
      const res = { type: 'query', query: q, total, results: [], graph: { nodes: [], edges: [] } };

      if (view === 'aggregate') {  // 집계: 조건에 맞는 전원의 펼칠 정보 개수 (사람 10명 제한 없음)
        const kind = expand[0] || 'tech', count = {};
        rows.forEach(r => uniq(related(r.employeeId, kind, where, Infinity)).forEach(v => count[v] = (count[v] || 0) + 1));
        res.aggregates = [{ kind, field: FIELD[kind], name: EXPAND_NAME[kind], items: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v, n]) => ({ id: v, label: label(v), n, pct: n / (total || 1) })) }];
        return res;
      }
      const top = rows.slice(0, q.limit || LIMIT);
      const nodes = new Map(), edges = [];
      const put = (id, role, extra = {}) => { if (!nodes.has(id)) nodes.set(id, { id, type: node(id).t, label: label(id), role, ...extra }); return nodes.get(id); };
      conds.filter(([f]) => f !== 'employeeIds').forEach(([, v]) => put(v, 'condition'));
      // 투입 시점·팀도 조건이라 노드로 (사람이 그 조건을 만족한다는 선을 그림)
      const extra = [where.availability && 'time:' + where.availability.from, where.teamIds && 'team:my'].filter(Boolean);
      extra.forEach(v => put(v, 'condition'));
      top.forEach((r, i) => {
        const [j, g, s, l] = job(r.employeeId);
        put(r.employeeId, 'result', { rank: i + 1, tip: [j, g, s && `${s} Lv.${l}`].filter(Boolean).join(' · ') });
        // 조건 ↔ 사람: 만족한 조건마다 선 하나 (근거 프로젝트는 선에 담음)
        r.reasons.filter(x => x.standardId && nodes.get(x.standardId)?.role === 'condition')
          .forEach(x => edges.push({ source: r.employeeId, target: x.standardId, type: x.field, projectIds: x.projectIds }));
        extra.forEach(v => edges.push({ source: r.employeeId, target: v, type: v.split(':')[0] }));
        const [, grade] = job(r.employeeId);
        res.results.push({
          employeeId: r.employeeId, label: r.employeeId, sub: nodes.get(r.employeeId).tip, grade,
          reasons: r.reasons.map(x => x.value ?? `${FIELD_NAME[x.field]} ${x.name}${x.projectIds.length ? ` · ${x.projectIds.length}건` : ''}`),
          // 추천 근거: 만족한 조건마다 근거 프로젝트 (카드의 이력 펼치기 첫 칸)
          basis: r.reasons.map(x => ({ kind: x.value ? '투입 시점' : FIELD_NAME[x.field], name: x.value ?? x.name, n: x.projectIds?.length || 0, projects: (x.projectIds || []).slice(0, 3).map(label) })),
          state: r.now ? `투입 중 · ${r.now.end} 종료` : '대기 중', career: career(r.employeeId),
        });
      });
      // 사람 → 펼칠 정보: 후보를 모아 여러 사람이 공유하는 것부터 EXPAND_MAX 개만 노드로
      const want = top.flatMap(r => expand.flatMap(kind => related(r.employeeId, kind, where, PER).map(v => [r.employeeId, v, kind])))
        .filter(([, v]) => nodes.get(v)?.role !== 'condition');
      const shared = {};
      want.forEach(([, v]) => shared[v] = (shared[v] || 0) + 1);
      const keep = new Set(Object.keys(shared).sort((a, b) => shared[b] - shared[a]).slice(0, EXPAND_MAX));
      for (const [pid, v, kind] of want.filter(([, v]) => keep.has(v))) {
        const h = kind === 'proj' && H[pid].find(x => x.proj === v);
        put(v, 'expand', { badge: h ? (view === 'compare' ? h.start.slice(0, 4) : ongoing(h) ? '진행중' : null) : null });
        edges.push({ source: pid, target: v, type: kind });
      }
      res.graph = { nodes: [...nodes.values()], edges };
      if (view === 'compare' && top[0]) res.compare = compare(top[0].employeeId);
      return res;
    }
    // 사람의 펼칠 정보: 조건에 든 고객사·프로젝트·도메인 이력이 있으면 그 이력 안에서 먼저 (조건 맞는 것 먼저), 진행 중인 것 먼저
    function related(id, kind, where, n) {
      const fit = h => (!where.clientIds || where.clientIds.some(c => h.clients.includes(c))) && (!where.projectIds || where.projectIds.includes(h.proj));
      // 기술: 고객사·프로젝트 조건이 있으면 그 이력에서 쓴 기술, 없으면 보유 기술
      if (kind === 'tech' && !where.clientIds && !where.projectIds) return [...adj[id]].filter(x => N[x].t === 'tech').slice(0, n);
      const hs = [...H[id]].sort((a, b) => fit(b) - fit(a) || ongoing(b) - ongoing(a) || b.start.localeCompare(a.start))
        .filter(h => kind !== 'tech' || fit(h));
      const pick = { proj: h => [h.proj], tech: h => h.techs, role: h => h.roles.map(r => 'role:' + r), domain: h => h.domains, client: h => h.clients }[kind];
      return uniq(hs.flatMap(pick)).filter(v => node(v)).slice(0, n);
    }
    // 사람별 이력: 경력 입력 화면과 같은 섹션 구조(CareerEntries)로 → 채팅 패널이 이력서처럼 그림
    function career(id) {
      const rows = (list, key) => list.map((values, i) => ({ id: `${id}-${key}-${i}`, values }));
      const m = STD.member[id] || { jobs: [], skills: [] }, names = ids => ids.map(label).filter(Boolean).join(', ');
      return {
        jobs: rows(m.jobs.map(([j, g, sk, l, c]) => ({ 직무: j, 직무등급: g, 스킬셋: sk, '스킬셋 수준': `Lv.${l}`, '직무별 경력': c })), 'job'),
        projects: rows([...H[id]].sort((a, b) => b.start.localeCompare(a.start)).map(h => ({
          프로젝트명: h.name, 고객사: names(h.clients), 도메인: names(h.domains), '수행 역할': h.roles.join(', '), 시작일: h.start, 종료일: h.end, '프로젝트 사용 기술': names(h.techs),
        })), 'proj'),
        skills: rows(m.skills.map(([t, l]) => ({ '보유 기술': t, 숙련도: l })), 'skill'),
      };
    }
    // 성장 점검 비교 자료: 같은 스킬셋 보유자 (직무별 경력 × 스킬셋 수준). 계산·그림은 채팅 패널(SkillLevel)
    function compare(id) {
      const [jobName, grade, skillset, level, career] = job(id);
      return {
        skillset: { id: '', name: skillset, job: jobName }, target: { id, name: id, years: years(career), level, grade },
        holders: people.flatMap(p => (STD.member[p]?.jobs || []).filter(j => j[2] === skillset).map(j => ({ id: p, years: years(j[4]), level: j[3], grade: j[1] }))),
      };
    }

    // 질문 하나 → 응답 하나 (되묻기면 pending 을 돌려주고, 다음 요청에 option·pending 을 그대로 실어 보냄)
    function chat({ question, pending, option }) {
      const q = interpret(question, pending, option);
      return q.type === 'query' ? { ...search(q), resolved: q.resolved, label: PURPOSE[q.searchType] } : q;
    }
    return { chat, interpret, search, TODAY, PURPOSE };
  }
  window.JevApi = { build };
})();
