import test from 'node:test'
import assert from 'node:assert/strict'
import { LINK_EVENT, parseDeepLink, setPendingPath, takeLinks, takePendingPath, watchLinks } from '../src/services/deepLink.ts'

test('딥링크: Slack 로그인 콜백과 화면 열기 주소만 받는다', () => {
  const callback = 'jevra://auth/slack/callback?code=abc&state=s1'
  assert.deepEqual(parseDeepLink(callback), { kind: 'slack-callback', url: callback })
  assert.equal(parseDeepLink('jevra://auth/slack/callback/?error=access_denied&state=s1').kind, 'slack-callback')   // Windows 끝 /
  assert.deepEqual(parseDeepLink('jevra://open/hr/review'), { kind: 'open', path: '/hr/review' })
  assert.deepEqual(parseDeepLink('jevra://open/career/upload/'), { kind: 'open', path: '/career/upload' })
  // URL 이 먼저 정리한 경로(.. 처리, 쿼리·해시 제거)도 허용 형식 안에서만 쓴다
  assert.deepEqual(parseDeepLink('jevra://open/hr/../me'), { kind: 'open', path: '/me' })
  assert.deepEqual(parseDeepLink('jevra://open/hr?x=1#y'), { kind: 'open', path: '/hr' })

  for (const bad of [
    'https://p3-4.skala-ai.com/auth/slack/callback?code=x', 'jevra://evil/slack/callback?code=x', 'jevra://auth/other',
    'jevra://open', 'jevra://open/', 'jevra://open/..', 'jevra://open//evil.com', 'jevra://open/%2F%2Fevil',
    'jevra://open/javascript:alert(1)', 'jevra://open/hr review', 'JEVRA://open/hr'.replace('JEVRA', 'http'), `jevra://open/${'a'.repeat(5000)}`,
    'not a url', 42, null,
  ]) assert.equal(parseDeepLink(bad), null, String(bad))
})

test('딥링크: 쌓인 주소를 종류별로 꺼내고, 잘못된 주소는 버린다', () => {
  globalThis.window = new EventTarget()
  window.__jevraLinks = ['jevra://open/hr/review', 'jevra://evil', 'jevra://auth/slack/callback?code=a&state=b', 'jevra://open/me']
  assert.deepEqual(takeLinks('open').map(l => l.path), ['/hr/review', '/me'])
  assert.deepEqual(window.__jevraLinks, ['jevra://auth/slack/callback?code=a&state=b'])
  assert.equal(takeLinks('slack-callback').length, 1)
  assert.deepEqual(window.__jevraLinks, [])
})

test('딥링크: 화면이 준비되기 전에 온 주소와 나중에 온 주소를 모두 처리한다', () => {
  globalThis.window = new EventTarget()
  window.__jevraLinks = ['jevra://open/hr']   // main 이 화면 준비 전에 쌓아 둔 것
  const seen = []
  const stop = watchLinks('open', link => seen.push(link.path))
  window.__jevraLinks.push('jevra://open/me'); window.dispatchEvent(new Event(LINK_EVENT))
  stop()
  window.__jevraLinks.push('jevra://open/pm/graph'); window.dispatchEvent(new Event(LINK_EVENT))
  assert.deepEqual(seen, ['/hr', '/me'])
})

test('딥링크: 로그인 전에 받은 화면은 한 번만 꺼낸다', () => {
  setPendingPath('/hr/review')
  assert.equal(takePendingPath(), '/hr/review')
  assert.equal(takePendingPath(), null)
})
