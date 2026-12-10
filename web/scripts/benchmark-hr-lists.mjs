import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'

const [baseline, candidate] = process.argv.slice(2)
if (!baseline || !candidate) {
  throw new Error('Pass the baseline and candidate production preview URLs. See docs/jev-282-benchmark.md.')
}

const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--disable-background-networking'],
})

const user = { id: 1, email: 'fixture@example.invalid', name: '테스트 HR', role: 'HR', employeeId: null }
const files = Array.from({ length: 305 }, (_, index) => ({
  fileId: `file-${index + 1}`, submissionId: index % 2 ? `sub-${index + 1}` : null,
  employeeId: `FIX${String(index + 1).padStart(3, '0')}`, fileName: '경력.md', version: 1,
  status: index === 304 ? 'PROCESSING' : index < 16 || index % 9 === 0
    ? index % 2 ? 'FAILED' : 'REVIEW_REQUIRED' : 'COMPLETED',
  isActive: true, latestJobId: `job-${index + 1}`, autoRetryCount: 0,
  uploadedAt: new Date(Date.UTC(2026, 10, 1) - index * 60_000).toISOString(),
  approvedAt: null, graphSyncStatus: index >= 16 && index % 9 !== 0 && index !== 304 ? 'SYNCED' : 'NOT_REQUESTED',
}))
const clusters = Array.from({ length: 23 }, (_, index) => ({
  clusterId: `cluster-${index + 1}`, entityType: 'SKILL', representativeText: `기술 표기 ${index + 1}`,
  mentionCount: 23 - index, status: 'PENDING', resolvedStandardId: null, version: 1, resolvedAt: null,
  topSuggestions: [{ standardId: 'S01', name: '테스트 기술', probability: 0.6 }],
}))
const pageOf = (items, url) => {
  const page = Number(url.searchParams.get('page') ?? 0)
  const size = Number(url.searchParams.get('size') ?? 100)
  return { page, size, totalElements: items.length, items: items.slice(page * size, (page + 1) * size) }
}
const path = '/api/v1/profile-files'
const processingTable = 'section[aria-label="경력 처리 목록"] tbody tr'
const reviewTable = 'section[aria-label="검토 대상 목록"] tbody tr'
const fileDetailPath = /^\/api\/v1\/profile-files\/file-\d+$/

async function session(base, { failSummary = false, failDetailOnce = false, role = 'HR' } = {}) {
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 Electron/45.3.1' })
  const requests = []
  const abortedDetails = []
  const errors = []
  const origin = new URL(base).origin
  await context.addInitScript(({ processingTable, reviewTable }) => {
    if (window !== window.top) return
    sessionStorage.setItem('jevra.auth.refresh', 'fixture-refresh')
    const selector = location.hash.startsWith('#/hr/processing') ? processingTable : reviewTable
    const observer = new MutationObserver(() => {
      if (!document.querySelector(selector)) return
      window.listVisibleMs = performance.now()
      observer.disconnect()
    })
    observer.observe(document, { childList: true, subtree: true })
  }, { processingTable, reviewTable })

  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    const { pathname } = url
    if (url.origin !== origin) {
      // Record and block external traffic. Give baseline Pretendard a deterministic stylesheet response.
      if (/pretendard/i.test(url.href)) {
        requests.push({ externalFont: true })
        await delay(100)
        return route.fulfill({ contentType: 'text/css', body: '' })
      }
      return route.abort()
    }
    if (!pathname.startsWith('/api/')) {
      if (pathname.includes('/fonts/Pretendard')) requests.push({ localFont: true })
      return route.continue()
    }

    requests.push({ pathname, page: url.searchParams.get('page'), type: url.searchParams.get('type') })
    let response
    let status = 200
    let latency = 20
    if (pathname === '/api/v1/auth/refresh') response = { accessToken: 'fixture-access', refreshToken: 'fixture-refresh', user: { ...user, role } }
    else if (pathname === '/api/v1/users/me') response = { ...user, role }
    else if (pathname === path) {
      response = pageOf(files, url)
      latency = 180
      if (failSummary) { status = 403; response = { detail: 'fixture summary forbidden' } }
    } else if (fileDetailPath.test(pathname)) {
      const file = files.find(item => item.fileId === pathname.split('/').at(-1))
      response = { ...file, graphSync: { status: file.graphSyncStatus, updatedAt: null },
        summary: { autoConfirmed: 1, reviewRequired: 12, hrConfirmed: 0, excluded: 0 },
        failure: file.status === 'FAILED' ? { stage: 'PARSE', code: 'FIXTURE', message: '실패 상세 예시', retryable: true } : null }
      latency = 450
      if (failDetailOnce && file.fileId === 'file-1') {
        failDetailOnce = false
        status = 503
        response = { detail: 'fixture detail failure' }
      }
    } else if (pathname === '/api/v1/review-clusters') {
      response = pageOf(clusters, url)
      latency = 120
    } else if (pathname.startsWith('/api/v1/review-clusters/')) {
      response = { ...clusters.find(item => item.clusterId === pathname.split('/').at(-1)), mentions: [] }
    } else if (pathname === '/api/v1/decisions') response = pageOf([], url)
    else if (pathname.endsWith('/file-1/decisions')) {
      response = { items: [{
        decisionId: 'decision-1', fileId: 'file-1', employeeId: 'FIX001', reviewClusterId: 'cluster-1',
        entityType: 'SKILL', rawText: '파일별 기술 표기', status: 'REVIEW_REQUIRED', method: 'AI', confidence: 0.6,
        standardId: null, standardName: null, hrReason: 'NEW', suggestions: [], createdAt: files[0].uploadedAt,
      }] }
    } else if (pathname === '/api/v1/standard-entities') {
      response = pageOf([{ standardId: 'C01', name: '테스트 고객사', attributes: { legalName: '테스트 고객사' } }], url)
    } else if (pathname === '/api/v1/graph/overview') response = { nodes: [] }
    else if (pathname === '/api/v1/employees/search') response = { items: [] }
    else {
      status = 404
      response = { detail: 'fixture route not found' }
    }
    await delay(latency)
    await route.fulfill({ status, json: response })
  })

  const tab = await context.newPage()
  tab.on('pageerror', error => errors.push(error.message))
  tab.on('requestfailed', request => {
    if (fileDetailPath.test(new URL(request.url()).pathname)) abortedDetails.push(request.url())
  })
  const go = hash => tab.goto(new URL(`/#${hash}`, base).href, { waitUntil: 'domcontentloaded' })
  return { context, requests, errors, abortedDetails, tab, go }
}

const detailRequests = requests => requests.filter(item => fileDetailPath.test(item.pathname))
const filePages = requests => requests.filter(item => item.pathname === path).map(item => item.page)
const fontCounts = requests => ({
  external: requests.filter(item => item.externalFont).length,
  local: requests.filter(item => item.localFont).length,
})
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

async function measure(base, hash, rows, isCandidate) {
  const { context, requests, errors, tab, go } = await session(base)
  try {
    await go(hash)
    await tab.locator(rows).first().waitFor()
    const visibleMs = Math.round(await tab.evaluate(() => window.listVisibleMs))
    assert.ok(visibleMs > 0)
    assert.equal(await tab.locator(rows).count(), rows === processingTable ? 8 : 10)
    await tab.waitForLoadState('networkidle')
    assert.deepEqual(errors, [])
    assert.deepEqual(filePages(requests).sort(), ['0', '1', '2', '3'])
    const details = detailRequests(requests).map(item => item.pathname.split('/').at(-1))
    if (isCandidate) {
      assert.deepEqual(fontCounts(requests), { external: 0, local: 1 })
      assert.deepEqual(details.sort(), rows === processingTable ? files.slice(0, 8).map(file => file.fileId).sort() : [])
    } else {
      assert.deepEqual(fontCounts(requests), { external: 1, local: 0 })
      assert.equal(details.length, rows === processingTable ? 49 : 48)
    }
    return { visibleMs, details: details.length, font: fontCounts(requests) }
  } finally {
    await context.close()
  }
}

async function verifyCandidate() {
  const { context, tab, go, requests, abortedDetails, errors } = await session(candidate)
  try {
    await tab.clock.install()
    await go('/hr/processing?fileId=file-2')
    await tab.locator(processingTable).first().waitFor()
    const next = tab.getByRole('button', { name: '다음', exact: true })
    await next.click()
    await tab.getByText('2 / 39 페이지 · 최신 접수 순').waitFor()
    await tab.locator('section[aria-label="선택한 경력 처리 상세"] h2').getByText(/FIX009/).waitFor()
    assert.ok(abortedDetails.length > 0)
    assert.deepEqual(detailRequests(requests).slice(-8).map(item => item.pathname).sort(),
      files.slice(8, 16).map(file => `${path}/${file.fileId}`).sort())
    const waitForDetails = () => files.slice(0, 8).map(file =>
      tab.waitForResponse(response => new URL(response.url()).pathname === `${path}/${file.fileId}`))
    const restored = waitForDetails()
    await tab.goBack({ waitUntil: 'domcontentloaded' })
    await Promise.all(restored)
    await tab.waitForFunction(selector => [...document.querySelectorAll(selector)]
      .every(row => row.textContent.includes('HR 검토 대기 12개') || row.textContent.includes('추출 실패')), processingTable)
    await tab.locator('section[aria-label="선택한 경력 처리 상세"] h2').getByText(/FIX002/).waitFor()
    assert.deepEqual(errors, [])

    // Wait for the fresh batch, since networkidle can still refer to the previous hash route.
    const refreshedPages = [0, 1, 2, 3].map(page => tab.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === path && url.searchParams.get('page') === String(page)
    }))
    const refreshedDetails = waitForDetails()
    const beforePoll = requests.length
    await tab.clock.fastForward(11_000)
    await Promise.all([...refreshedPages, ...refreshedDetails])
    const pollRequests = requests.slice(beforePoll)
    assert.deepEqual(filePages(pollRequests).sort(), ['0', '1', '2', '3'])
    assert.deepEqual(detailRequests(pollRequests).map(item => item.pathname).sort(),
      files.slice(0, 8).map(file => `${path}/${file.fileId}`).sort())
    await tab.locator('section[aria-label="선택한 경력 처리 상세"] h2').getByText(/FIX002/).waitFor()

    await tab.evaluate(() => { location.hash = '/hr/review?group=c%3Acluster-12' })
    await tab.locator(reviewTable).getByRole('link', { name: '기술 표기 12', exact: true }).waitFor()
    await tab.getByText('2 / 3 페이지').waitFor()
    await tab.getByRole('button', { name: '다음', exact: true }).click()
    await tab.locator(reviewTable).getByRole('link', { name: '기술 표기 21', exact: true }).waitFor()
    await tab.goBack()
    await tab.locator(reviewTable).getByRole('link', { name: '기술 표기 12', exact: true }).waitFor()
    assert.equal(await tab.locator(reviewTable).getByRole('link', { name: '기술 표기 12', exact: true }).getAttribute('aria-current'), 'true')
  } finally {
    await context.close()
  }

  const failure = await session(candidate, { failDetailOnce: true })
  try {
    await failure.go('/hr/processing')
    await failure.tab.getByText('처리 상세를 불러오지 못했습니다.').waitFor()
    assert.equal(await failure.tab.locator(processingTable).count(), 8)
    await failure.tab.getByRole('button', { name: '다시 시도' }).click()
    await failure.tab.locator('section[aria-label="선택한 경력 처리 상세"] h2').getByText(/FIX001/).waitFor()
    assert.equal(detailRequests(failure.requests).filter(item => item.pathname.endsWith('/file-1')).length, 2)
    assert.deepEqual(filePages(failure.requests).sort(), ['0', '1', '2', '3'])
  } finally {
    await failure.context.close()
  }

  const summary = await session(candidate, { failSummary: true })
  try {
    await summary.go('/hr/review?fileId=file-1')
    await summary.tab.locator(reviewTable).getByText('파일별 기술 표기').waitFor()
    await summary.tab.getByRole('button', { name: '파일 처리 현황 다시 불러오기' }).waitFor()
    assert.ok(summary.requests.some(item => item.pathname === `${path}/file-1/decisions`))
    assert.ok(!summary.requests.some(item => item.pathname === '/api/v1/review-clusters'))
  } finally {
    await summary.context.close()
  }

  const unauthorized = await session(candidate, { role: 'PM' })
  try {
    await unauthorized.go('/hr/review')
    await unauthorized.tab.waitForURL('**/#/login')
    assert.ok(!unauthorized.requests.some(item => item.pathname === path || item.pathname === '/api/v1/review-clusters'))
  } finally {
    await unauthorized.context.close()
  }
}

async function standardNavigation(base) {
  const { context, tab, go, requests } = await session(base)
  try {
    await go('/hr/standards?type=company')
    const customer = tab.getByRole('cell', { name: '테스트 고객사', exact: true }).first()
    await customer.waitFor()
    await tab.evaluate(() => { location.hash = '/hr/graph' })
    await tab.locator('iframe[title="인재 관계 그래프"]').waitFor()
    await tab.evaluate(() => { location.hash = '/hr/standards?type=company' })
    await customer.waitFor()
    return requests.filter(item => item.pathname === '/api/v1/standard-entities' && item.type === 'CLIENT').length
  } finally {
    await context.close()
  }
}

try {
  for (const [label, hash, rows] of [['career', '/hr/processing', processingTable], ['review', '/hr/review', reviewTable]]) {
    const before = []
    const after = []
    for (let sample = 0; sample < 5; sample++) {
      before.push(await measure(baseline, hash, rows, false))
      after.push(await measure(candidate, hash, rows, true))
    }
    const timings = runs => runs.map(run => run.visibleMs)
    console.log(JSON.stringify({ label,
      baseline: { ...before[0], visibleMs: timings(before), medianMs: median(timings(before)) },
      candidate: { ...after[0], visibleMs: timings(after), medianMs: median(timings(after)) },
    }))
    assert.ok(median(timings(after)) < median(timings(before)))
  }
  await verifyCandidate()
  const standardReads = { baseline: await standardNavigation(baseline), candidate: await standardNavigation(candidate) }
  assert.equal(standardReads.candidate, 1)
  console.log(JSON.stringify({ standardReads, candidateChecks: 'page switch, cancel, back, poll, review paging, detail retry, optional summary 403, HR permission' }))
} finally {
  await browser.close()
}
