import test from 'node:test'
import assert from 'node:assert/strict'
import { isBlockedKey } from '../electron/keys.ts'

const key = (code, mods = {}) => ({ type: 'keyDown', code, control: false, meta: false, shift: false, alt: false, ...mods })

test('배포 앱: 새로고침·개발자 도구 단축키는 막는다', () => {
  for (const input of [
    key('KeyR', { meta: true }), key('KeyR', { meta: true, shift: true }), key('KeyR', { control: true }), key('F5'), key('F12'),
    key('KeyI', { meta: true, alt: true }), key('KeyJ', { meta: true, alt: true }), key('KeyC', { meta: true, shift: true }),
    key('KeyI', { control: true, shift: true }), key('KeyJ', { control: true, shift: true }), key('KeyC', { control: true, shift: true }),
  ]) assert.equal(isBlockedKey(input), true, JSON.stringify(input))
})

test('배포 앱: 입력·복사·붙여넣기와 AltGr 문자 입력은 그대로 둔다', () => {
  for (const input of [
    key('KeyR'), key('KeyC', { meta: true }), key('KeyV', { control: true }), key('KeyI', { meta: true }),
    key('KeyC', { control: true, alt: true }), key('KeyR', { meta: true, type: 'keyUp' }),
  ]) assert.equal(isBlockedKey(input), false, JSON.stringify(input))
})
