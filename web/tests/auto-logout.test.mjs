import test from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITY_EVENT, IDLE_LIMIT_MS, LOCK_EVENT, startAutoLogout } from '../src/services/autoLogout.ts'

function setup() {
  const target = new EventTarget()
  const clock = { t: 0 }
  const calls = []
  const stop = startAutoLogout(reason => calls.push(reason), { target, now: () => clock.t })
  const fire = type => target.dispatchEvent(new Event(type))
  return { clock, calls, stop, fire }
}

test('자동 로그아웃: 입력이 이어지면 1시간이 넘게 켜 둬도 유지한다', () => {
  const { clock, calls, stop, fire } = setup()
  for (let i = 0; i < 5; i++) { clock.t += IDLE_LIMIT_MS - 1; fire('pointermove') }
  clock.t += IDLE_LIMIT_MS - 1; fire(ACTIVITY_EVENT) // 그래프 iframe 입력
  fire('focus')
  assert.deepEqual(calls, [])
  stop()
})

test('자동 로그아웃: 1시간 입력이 없으면 창으로 돌아오거나 첫 입력 때 로그아웃한다', () => {
  const a = setup()
  a.clock.t += IDLE_LIMIT_MS; a.fire('focus')
  assert.deepEqual(a.calls, ['idle'])

  // 절전에서 깨어나 첫 입력이 시간을 새로 시작하지 않는다
  const b = setup()
  b.clock.t += IDLE_LIMIT_MS * 3; b.fire('keydown'); b.fire('keydown')
  assert.deepEqual(b.calls, ['idle'])
})

test('자동 로그아웃: 절전·화면 잠금은 바로, 한 번만 로그아웃하고 감시를 멈춘다', () => {
  const { clock, calls, fire } = setup()
  fire(LOCK_EVENT); fire(LOCK_EVENT)
  clock.t += IDLE_LIMIT_MS; fire('focus')
  assert.deepEqual(calls, ['lock'])
})

test('자동 로그아웃: 멈추면 더 부르지 않는다', () => {
  const { clock, calls, stop, fire } = setup()
  stop()
  fire(LOCK_EVENT); clock.t += IDLE_LIMIT_MS; fire('focus')
  assert.deepEqual(calls, [])
})
