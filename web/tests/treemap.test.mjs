import test from 'node:test'
import assert from 'node:assert/strict'
import { squarify } from '../src/pages/hr/treemapLayout.ts'

// 트리맵 배치: 타일 면적 = 값 비율, 상자를 빈틈·겹침 없이 채움
test('squarify fills the box with areas proportional to values', () => {
  const box = { x: 0, y: 0, w: 16, h: 9 }, vals = [42, 38, 36, 34, 31, 30, 27, 26, 23, 19, 17, 16, 12, 10, 9, 8]
  const rs = squarify(vals, box), total = vals.reduce((a, b) => a + b, 0)
  rs.forEach((r, i) => assert.ok(Math.abs(r.w * r.h - vals[i] / total * 144) < 1e-9))
  rs.forEach(r => assert.ok(r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 16 + 1e-9 && r.y + r.h <= 9 + 1e-9))
  assert.ok(Math.max(...rs.map(r => Math.max(r.w / r.h, r.h / r.w))) < 4)   // 가늘고 긴 타일 없음
  assert.deepEqual(squarify([0, 0], box).map(r => r.w), [0, 0])
})
