import test from 'node:test'
import assert from 'node:assert/strict'
import { watermarkTile, watermarkTime } from '../src/domain/watermark.ts'

const decode = url => decodeURIComponent(url.slice('url("data:image/svg+xml,'.length, -2))

test('워터마크: 이름·사번·시각 줄을 SVG 타일에 넣는다', () => {
  assert.equal(watermarkTime(new Date(2026, 11, 9, 5, 7)), '2026-12-09 05:07')
  const svg = decode(watermarkTile(['홍길동 V072', '2026-12-09 05:07']))
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.ok(svg.includes('>홍길동 V072</tspan>') && svg.includes('>2026-12-09 05:07</tspan>'))
})

test('워터마크: 이름에 & < " 가 있어도 SVG가 깨지지 않는다', () => {
  const svg = decode(watermarkTile(['A&B <script>"x"', 't']))
  assert.ok(!svg.includes('<script>') && !svg.includes('A&B'))
  assert.ok(svg.includes('A&#38;B &#60;script&#62;&#34;x&#34;'))
  assert.equal((svg.match(/</g) ?? []).length, (svg.match(/>/g) ?? []).length)
})
