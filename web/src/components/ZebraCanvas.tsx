import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { ZEBRA } from './zebraPoints'

/* 로그인 모션: 직무군별 인재 점 → 얼룩말 별자리. motion_template/zebra-motion.js 이식.
   달라진 점: React 언마운트 시 rAF·리스너 해제, 반복 재생(loop)·고정 시점(fixedT) 옵션 제거. */

const FAMILIES = [
  { count: 1099, c: [.13, .40] },
  { count: 2640, c: [.30, .22] },
  { count: 980, c: [.40, .70] },
  { count: 2140, c: [.57, .30] },
  { count: 2310, c: [.70, .68] },
  { count: 5120, c: [.86, .38] },
]
const INK = '11,11,11'
const START = 1.5, FLIGHT = 1.7

function rng(s: number) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 } }
const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function mountZebra(canvas: HTMLCanvasElement) {
  const P = ZEBRA.pts, n = P.length, r = rng(42)
  const total = FAMILIES.reduce((s, f) => s + f.count, 0)

  // 얼룩말을 x 구간으로 나눠 직무군마다 자기 부위로 날아가게 한다 (꼬리 → 머리)
  const order = [...Array(n).keys()].sort((a, b) => P[a][0] - P[b][0])
  const grp = new Uint8Array(n); let k = 0
  FAMILIES.forEach((f, gi) => { const cnt = Math.round(f.count / total * n); for (let j = 0; j < cnt && k < n; j++) grp[order[k++]] = gi })
  while (k < n) grp[order[k++]] = FAMILIES.length - 1

  const gx = new Float32Array(n), gy = new Float32Array(n), dl = new Float32Array(n), cv = new Float32Array(n), ph = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const g = () => (r() + r() + r() + r() + r() + r() - 3) / 3
    gx[i] = g(); gy[i] = g()
    dl[i] = (1 - P[i][0]) * .9 + r() * .35
    cv[i] = (r() - .5) * 2
    ph[i] = r() * 6.283
  }
  // 얼룩말 안의 이웃 쌍(격자 해시): 거리가 짧을 때만 선을 그린다
  const pairs: number[] = []
  {
    const cs = .014, grid = new Map<string, number[]>()
    for (let i = 0; i < n; i++) { const key = ((P[i][0] / cs) | 0) + ',' + ((P[i][1] / cs) | 0); if (!grid.has(key)) grid.set(key, []); grid.get(key)!.push(i) }
    for (let i = 0; i < n; i++) {
      const cx = (P[i][0] / cs) | 0, cy = (P[i][1] / cs) | 0; let best = -1, bd = 1e9, second = -1, sd = 1e9
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const b = grid.get((cx + dx) + ',' + (cy + dy)); if (!b) continue
        for (const j of b) {
          if (j <= i) continue
          const d = (P[i][0] - P[j][0]) ** 2 + (P[i][1] - P[j][1]) ** 2
          if (d < bd) { second = best; sd = bd; best = j; bd = d } else if (d < sd) { second = j; sd = d }
        }
      }
      if (best >= 0) pairs.push(i, best)
      if (second >= 0 && r() < .45) pairs.push(i, second)
    }
  }
  // 군집 단계의 중심 연결선
  const spokes: number[] = []
  FAMILIES.forEach((_, gi) => { let c = 0; for (let i = 0; i < n && c < 22; i++) if (grp[i] === gi && r() < .06) { spokes.push(gi, i); c++ } })

  const ctx = canvas.getContext('2d')!
  let W = 0, H = 0, dpr = 1
  const sx = new Float32Array(n), sy = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n)
  const cx = new Float32Array(n), cy = new Float32Array(n)
  let mouse: [number, number] | null = null

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight
    canvas.width = W * dpr; canvas.height = H * dpr
    const zh = Math.min(H * .78, W * .86 * ZEBRA.aspect), zw = zh / ZEBRA.aspect, zx = (W - zw) / 2, zy = (H - zh) / 2 - H * .03
    const spread = Math.min(W, H) * .085
    for (let i = 0; i < n; i++) {
      const f = FAMILIES[grp[i]], s = spread * Math.sqrt(f.count / 2400)
      sx[i] = f.c[0] * W + gx[i] * s * 1.9; sy[i] = f.c[1] * H + gy[i] * s * 1.9
      tx[i] = zx + P[i][0] * zw; ty[i] = zy + P[i][1] * zw
    }
  }
  const onMove = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); mouse = [e.clientX - b.left, e.clientY - b.top] }
  const onLeave = () => { mouse = null }
  layout()
  window.addEventListener('resize', layout)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)

  const progress = (t: number, i: number) => ease(clamp((t - START - dl[i]) / FLIGHT, 0, 1)) // 0 군집 → 1 얼룩말

  function frame(t: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
    for (let i = 0; i < n; i++) {
      const e = progress(t, i)
      const ax = sx[i] + Math.sin(t * .7 + ph[i]) * 2.2 * (1 - e), ay = sy[i] + Math.cos(t * .6 + ph[i]) * 2.2 * (1 - e)
      const dx = tx[i] - ax, dy = ty[i] - ay, len = Math.hypot(dx, dy) || 1
      const bow = Math.sin(Math.PI * e) * cv[i] * Math.min(140, len * .35)
      let x = ax + dx * e - dy / len * bow, y = ay + dy * e + dx / len * bow
      x += Math.sin(t * 1.4 + ph[i]) * .45 * e; y += Math.cos(t * 1.2 + ph[i]) * .45 * e
      if (mouse) { const mx = x - mouse[0], my = y - mouse[1], d = Math.hypot(mx, my); if (d < 90) { const f = (1 - d / 90) ** 2 * 14; x += mx / (d || 1) * f; y += my / (d || 1) * f } }
      cx[i] = x; cy[i] = y
    }
    const hubA = clamp(1 - (t - START + .2) / .7, 0, 1)
    if (hubA > 0) {
      ctx.lineWidth = .7; ctx.strokeStyle = `rgba(${INK},${.16 * hubA})`; ctx.beginPath()
      for (let s = 0; s < spokes.length; s += 2) { const f = FAMILIES[spokes[s]], i = spokes[s + 1]; ctx.moveTo(f.c[0] * W, f.c[1] * H); ctx.lineTo(cx[i], cy[i]) }
      ctx.stroke()
    }
    ctx.lineWidth = .6; ctx.strokeStyle = `rgba(${INK},.22)`; ctx.beginPath()
    for (let p = 0; p < pairs.length; p += 2) { const a = pairs[p], b = pairs[p + 1]; const d = Math.hypot(cx[a] - cx[b], cy[a] - cy[b]); if (d < 15 && d > .5) { ctx.moveTo(cx[a], cy[a]); ctx.lineTo(cx[b], cy[b]) } }
    ctx.stroke()
    for (let i = 0; i < n; i++) { const w = P[i][2], s = 1.05 + w * .95; ctx.fillStyle = `rgba(${INK},${.5 + w * .45})`; ctx.fillRect(cx[i] - s / 2, cy[i] - s / 2, s, s) }
    if (hubA > 0) {
      ctx.fillStyle = `rgba(${INK},${hubA})`
      FAMILIES.forEach(({ c }) => {
        ctx.beginPath()
        ctx.arc(c[0] * W, c[1] * H, 4.5, 0, 2 * Math.PI)
        ctx.fill()
      })
    }
  }

  let reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let t0 = performance.now()
  const loop = (now: number) => {
    frame(reduce ? START + FLIGHT + 2 : (now - t0) / 1000)
    raf = requestAnimationFrame(loop)
  }
  let raf = requestAnimationFrame(loop)

  return {
    replay() { reduce = false; t0 = performance.now() },
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', layout)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
    },
  }
}

export type ZebraHandle = { replay: () => void }

export const ZebraCanvas = forwardRef<ZebraHandle, { className?: string }>(
  function ZebraCanvas({ className }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const zebra = useRef<ReturnType<typeof mountZebra> | null>(null)

    useEffect(() => {
      const z = mountZebra(canvasRef.current!)
      zebra.current = z
      return () => z.destroy()
    }, [])

    useImperativeHandle(ref, () => ({ replay: () => zebra.current?.replay() }), [])

    return (
      <canvas
        ref={canvasRef}
        className={className}
        role="img"
        aria-label="사내 인재 14,289명의 점이 직무군별로 모여 있다가 얼룩말 모양으로 이어지는 애니메이션"
      />
    )
  },
)
