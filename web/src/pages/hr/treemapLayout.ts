// squarified 트리맵 배치 (Bruls 외 2000): 줄마다 타일 가로세로 비가 1에 가깝게
export type Rect = { x: number; y: number; w: number; h: number }

export const W = 16, H = 9   // 차트 가로세로 비 (CSS aspect-ratio 와 같게). 분포 답은 채팅창을 넓혀서 보므로 가로로 긴 비

// 값들(내림차순) → 사각형 안 타일들. worst = 줄 안 타일의 가장 나쁜 가로세로 비
export function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0)
  if (!total) return values.map(() => ({ ...box, w: 0, h: 0 }))
  const areas = values.map(v => v / total * box.w * box.h)
  const out: Rect[] = []
  let { x, y, w, h } = box, row: number[] = []
  const worst = (r: number[], side: number) => {
    const s = r.reduce((a, b) => a + b, 0)
    return Math.max(...r.map(a => Math.max(side * side * a / (s * s), s * s / (side * side * a))))
  }
  const place = (r: number[]) => {
    const s = r.reduce((a, b) => a + b, 0)
    if (w >= h) {             // 왼쪽에 세로 한 줄
      const cw = s / h
      let cy = y
      for (const a of r) { out.push({ x, y: cy, w: cw, h: a / cw }); cy += a / cw }
      x += cw; w -= cw
    } else {                  // 위쪽에 가로 한 줄
      const rh = s / w
      let cx = x
      for (const a of r) { out.push({ x: cx, y, w: a / rh, h: rh }); cx += a / rh }
      y += rh; h -= rh
    }
  }
  for (const a of areas) {
    const side = Math.min(w, h)
    if (row.length && worst([...row, a], side) > worst(row, side)) { place(row); row = [] }
    row.push(a)
  }
  if (row.length) place(row)
  return out
}
