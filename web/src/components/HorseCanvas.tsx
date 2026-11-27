import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { AnimationMixer, type Mesh } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
// three.js 예제 모델(RO.ME 프로젝트, 질주 모프 애니메이션). Electron file:// 에서도 읽히도록 data URL로 번들
import horseUrl from '../assets/models/Horse.glb?inline'
import { STRIPE_MASK } from './zebraStripes'

/* 로그인 모션: 직무군별 인재 점 → 말 모양으로 모인 뒤, 그 자리에서 계속 질주한다. JEV-70
   motion_template/zebra-motion.js 의 군집 → 형성 연출을 유지하고, 목표 모양을 3D 말 모델 표면 점으로 바꿨다. */

const FAMILIES = [
  { count: 1099, c: [.13, .40] },
  { count: 2640, c: [.30, .22] },
  { count: 980, c: [.40, .70] },
  { count: 2140, c: [.57, .30] },
  { count: 2310, c: [.70, .68] },
  { count: 5120, c: [.86, .38] },
]
const INK = '11,11,11'
const N = 10000 // 말 표면에 뿌릴 점 개수. 프레임 비용이 점 수에 비례해서 줄무늬가 읽히는 선까지만 둔다
const START = 1.5, FLIGHT = 1.7
// 달리기 시작(모든 점 도착 후), 카메라 거리(말 길이 대비), 내려다보는 기울기
const RUN_AT = START + FLIGHT + 1.6, CAM = 1.6, TILT = .3
// 얼룩말 무늬: 목·머리·다리·꼬리의 말 길이당 줄 수, 다리가 시작되는 높이(로컬 y, 아래가 +), 흰 바탕에 남길 점 비율
const STRIPES = 42, LEG_Y = .07, WHITE_KEEP = .06
// 클릭 흩어짐: 영향 반경(px), 최대 밀려나는 거리(px), 최대가 되는 시점(초) — 이후 천천히 제자리로 돌아온다
const BURST_R = 240, BURST_PUSH = 130, BURST_PEAK = .18

function rng(s: number) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 } }
const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

async function loadHorse() {
  const gltf = await new GLTFLoader().loadAsync(horseUrl)
  const mesh = gltf.scene.getObjectByProperty('isMesh', true) as Mesh
  const mixer = new AnimationMixer(mesh)
  mixer.clipAction(gltf.animations[0]).play()
  mixer.update(0)
  return { mesh, mixer }
}

function mountHorse(canvas: HTMLCanvasElement, { mesh, mixer }: Awaited<ReturnType<typeof loadHorse>>) {
  const r = rng(42), n = N
  const geo = mesh.geometry, base = geo.attributes.position, morphs = geo.morphAttributes.position ?? [], idx = geo.index!
  const inf = mesh.morphTargetInfluences!, vc = base.count
  const V = new Float32Array(vc * 3) // 현재 자세의 정점 좌표(모프 반영)
  const pose = () => {
    for (let v = 0; v < vc; v++) {
      let x = base.getX(v), y = base.getY(v), z = base.getZ(v)
      for (let m = 0; m < morphs.length; m++) { const w = inf[m]; if (w) { x += morphs[m].getX(v) * w; y += morphs[m].getY(v) * w; z += morphs[m].getZ(v) * w } }
      V[v * 3] = x; V[v * 3 + 1] = y; V[v * 3 + 2] = z
    }
  }
  pose()

  // 모델 좌표(y 위, z 머리 방향, x 폭) → 화면 기준 로컬 좌표(X 머리 방향, Y 아래, Z 깊이), 말 길이 = 1
  const lx = new Float32Array(n), ly = new Float32Array(n), lz = new Float32Array(n)
  let cxm = 0, cym = 0, czm = 0, len = 1
  { // 모프 전 기본 좌표는 의미가 없어 첫 자세로 중심·길이를 잡는다
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
    for (let v = 0; v < vc; v++) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], V[v * 3 + a]); mx[a] = Math.max(mx[a], V[v * 3 + a]) }
    cxm = (mn[0] + mx[0]) / 2; cym = (mn[1] + mx[1]) / 2; czm = (mn[2] + mx[2]) / 2; len = mx[2] - mn[2]
  }

  // 얼룩말 무늬(첫 자세 기준이라 달려도 무늬가 몸에 붙어 다닌다). x: 꼬리 -.5 → 머리 .5, y: 아래가 +
  // 몸통·엉덩이는 실제 얼룩말 그림(PSF)의 줄무늬 비트맵을 그대로 입힌다.
  // 말 몸통 상자(엉덩이 x -.33 ~ 가슴 .22, 등 y -.16 ~ 배 .05) ↔ 그림 몸통 상자(표시 좌표 x 255~1530, y 640~1190)
  const mask = Uint8Array.from(atob(STRIPE_MASK.bits), c => c.charCodeAt(0))
  const fromImage = (x: number, y: number) => {
    const c = Math.round((255 + (x + .33) / .55 * 1275 - 230.3) / 5), r = Math.round((640 + (y + .16) / .21 * 550 - 590.2) / 5)
    if (c < 0 || r < 0 || c >= STRIPE_MASK.w || r >= STRIPE_MASK.h) return false
    const k = r * STRIPE_MASK.w + c
    return (mask[k >> 3] >> (k & 7) & 1) === 1
  }
  // 그림이 맞지 않는 목·다리·꼬리(질주 자세가 그림과 달라서)는 부위별 절차 무늬:
  // 목 사선 · 다리 가로, 저주파 물결로 휘게 하고 굵기도 위치마다 달리한다
  const isStripe = (x: number, y: number) => {
    if (x > -.37 && x < .23 && y < .06) return fromImage(x, y)
    const leg = clamp((y - LEG_Y) / .05, 0, 1)
    const rump = clamp((-.1 - x) / .12, 0, 1) * (1 - leg), neck = clamp((x - .2) / .1, 0, 1) * (1 - leg)
    let f = (x + .12 * y + .9 * y * y) * (1 - rump - neck) + Math.hypot(x + .44, y + .06) * rump + (x - .55 * y) * neck
    f = f * (1 - leg) + y * 1.5 * leg
    // 몸통 그림 줄과 비슷하게: 간격 촘촘히, 물결 두 겹으로 휘게, 굵기를 크고 작게 흔들어 끊기거나 갈라지게
    f += .02 * Math.sin(9 * x + 5 * y) + .012 * Math.sin(19 * y - 7 * x + 1.3) + .006 * Math.sin(41 * x + 29 * y)
    const width = .3 + .22 * Math.sin(6 * x + 4 * y + .7) + .14 * Math.sin(23 * x - 17 * y + 2.1) // 줄이 바탕보다 가늘게
    return Math.sin(f * STRIPES * 2 * Math.PI) > width
  }
  // 표면 점: 면적 비례로 삼각형을 골라 무게중심 좌표를 고정 → 자세가 바뀌어도 같은 표면 위치를 따라간다
  // 줄무늬 위 점은 모두, 흰 바탕 점은 일부만 남겨 점 밀도로 무늬를 그린다
  const tri = new Uint16Array(n * 3), bar = new Float32Array(n * 3), dark = new Uint8Array(n)
  {
    const tc = idx.count / 3, cum = new Float32Array(tc); let acc = 0
    for (let t = 0; t < tc; t++) {
      const [a, b, c] = [idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2)]
      const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2]
      const wx = V[c * 3] - V[a * 3], wy = V[c * 3 + 1] - V[a * 3 + 1], wz = V[c * 3 + 2] - V[a * 3 + 2]
      acc += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; cum[t] = acc
    }
    for (let i = 0; i < n;) {
      let lo = 0, hi = tc - 1; const pick = r() * acc
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < pick) lo = mid + 1; else hi = mid }
      let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v }
      const vs = [idx.getX(lo * 3), idx.getX(lo * 3 + 1), idx.getX(lo * 3 + 2)], bs = [1 - u - v, u, v]
      let y = 0, z = 0; for (let j = 0; j < 3; j++) { y += V[vs[j] * 3 + 1] * bs[j]; z += V[vs[j] * 3 + 2] * bs[j] }
      const d = isStripe((z - czm) / len, -(y - cym) / len)
      if (!d && r() > WHITE_KEEP) continue
      for (let j = 0; j < 3; j++) { tri[i * 3 + j] = vs[j]; bar[i * 3 + j] = bs[j] }
      dark[i++] = +d
    }
  }
  const sample = () => {
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0
      for (let j = 0; j < 3; j++) { const v = tri[i * 3 + j] * 3, b = bar[i * 3 + j]; x += V[v] * b; y += V[v + 1] * b; z += V[v + 2] * b }
      lx[i] = (z - czm) / len; ly[i] = -(y - cym) / len; lz[i] = (x - cxm) / len
    }
  }
  sample()
  const HEIGHT = (() => { let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, ly[i]); b = Math.max(b, ly[i]) } return b - a })()

  // 말을 꼬리 → 머리 구간으로 나눠 직무군마다 자기 부위로 날아가게 한다
  const order = [...Array(n).keys()].sort((a, b) => lx[a] - lx[b])
  const grp = new Uint8Array(n); let k = 0
  const total = FAMILIES.reduce((s, f) => s + f.count, 0)
  FAMILIES.forEach((f, gi) => { const cnt = Math.round(f.count / total * n); for (let j = 0; j < cnt && k < n; j++) grp[order[k++]] = gi })
  while (k < n) grp[order[k++]] = FAMILIES.length - 1

  const gx = new Float32Array(n), gy = new Float32Array(n), dl = new Float32Array(n), cv = new Float32Array(n), ph = new Float32Array(n), wt = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const g = () => (r() + r() + r() + r() + r() + r() - 3) / 3
    gx[i] = g(); gy[i] = g()
    dl[i] = (.5 - lx[i]) * .9 + r() * .35
    cv[i] = (r() - .5) * 2
    ph[i] = r() * 6.283
    wt[i] = dark[i] ? .6 + r() * .4 : .1 + r() * .15
  }
  // 말 표면의 이웃 쌍(3D 격자 해시): 화면에서 가까울 때만 선을 그린다
  const pairs: number[] = []
  {
    const cs = .02, cell = (i: number) => [(lx[i] / cs) | 0, (ly[i] / cs) | 0, (lz[i] / cs) | 0]
    const grid = new Map<string, number[]>()
    for (let i = 0; i < n; i++) { const key = cell(i).join(); if (!grid.has(key)) grid.set(key, []); grid.get(key)!.push(i) }
    for (let i = 0; i < n; i++) {
      const [ca, cb, cc] = cell(i); let best = -1, bd = 1e9, second = -1, sd = 1e9
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        for (const j of grid.get(`${ca + a},${cb + b},${cc + c}`) ?? []) {
          if (j <= i) continue
          const d = (lx[i] - lx[j]) ** 2 + (ly[i] - ly[j]) ** 2 + (lz[i] - lz[j]) ** 2
          if (d < bd) { second = best; sd = bd; best = j; bd = d } else if (d < sd) { second = j; sd = d }
        }
      }
      if (best >= 0) pairs.push(i, best)
      if (second >= 0 && r() < .15) pairs.push(i, second)
    }
  }
  // 군집 단계의 중심 연결선
  const spokes: number[] = []
  FAMILIES.forEach((_, gi) => { let c = 0; for (let i = 0; i < n && c < 22; i++) if (grp[i] === gi && r() < .06) { spokes.push(gi, i); c++ } })

  const ctx = canvas.getContext('2d')!
  let W = 0, H = 0, dpr = 1, ox = 0, oy = 0, unit = 1
  const sx = new Float32Array(n), sy = new Float32Array(n), cx = new Float32Array(n), cy = new Float32Array(n), sc = new Float32Array(n), al = new Uint8Array(n)
  let mouse: [number, number] | null = null
  let burst: [number, number, number] | null = null // 클릭 x, y, 시각(초)

  function layout() {
    // 1.5배처럼 정수가 아닌 배율로 줄이면 브라우저가 늘려 그려 점이 흐려진다
    dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight
    canvas.width = W * dpr; canvas.height = H * dpr
    unit = Math.min(W * .78, H * .75 / HEIGHT); ox = W / 2; oy = H / 2 - H * .03
    const spread = Math.min(W, H) * .085
    for (let i = 0; i < n; i++) {
      const f = FAMILIES[grp[i]], s = spread * Math.sqrt(f.count / 2400)
      sx[i] = f.c[0] * W + gx[i] * s * 1.9; sy[i] = f.c[1] * H + gy[i] * s * 1.9
    }
  }
  const onMove = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); mouse = [e.clientX - b.left, e.clientY - b.top] }
  const onLeave = () => { mouse = null }
  const onDown = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); burst = [e.clientX - b.left, e.clientY - b.top, performance.now() / 1000] }
  layout()
  window.addEventListener('resize', layout)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointerdown', onDown)

  const progress = (t: number, i: number) => ease(clamp((t - START - dl[i]) / FLIGHT, 0, 1)) // 0 군집 → 1 말
  let last = 0, tick = 0

  function frame(t: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
    // 달리기: 질주 동작·원근을 1초에 걸쳐 서서히 올려 형성 → 달리기가 끊기지 않게
    const u = Math.max(0, t - RUN_AT), k = u < 1 ? u * u * (3 - 2 * u) : 1
    const S = unit, F = CAM * unit
    // 자세 재계산(정점 모프 + 점 위치)이 질주 비용의 대부분이라 2프레임에 한 번만 한다
    if (k > 0) { mixer.update(Math.max(0, t - last) * k); if (!(tick++ & 1)) { pose(); sample() } }
    last = t
    // 클릭 후 a초: (a/peak)·e^(1-a/peak) → 빠르게 튀어 나갔다가 천천히 돌아온다. 점마다 세기를 달리해 흩뿌린 느낌을 낸다
    const age = burst ? performance.now() / 1000 - burst[2] : 0
    if (burst && age > BURST_PEAK * 12) burst = null
    const bAmp = burst && !reduce ? BURST_PUSH * (age / BURST_PEAK) * Math.exp(1 - age / BURST_PEAK) : 0
    for (let i = 0; i < n; i++) {
      const e = progress(t, i)
      const X = lx[i] * S, Y = ly[i] * S, Z = lz[i] * S * k, s3 = F / (F + Z)
      const tx = ox + X * s3, ty = oy + (Y - Z * TILT * k) * s3
      sc[i] = s3
      const ax = sx[i] + Math.sin(t * .7 + ph[i]) * 2.2 * (1 - e), ay = sy[i] + Math.cos(t * .6 + ph[i]) * 2.2 * (1 - e)
      const dx = tx - ax, dy = ty - ay, dd = Math.hypot(dx, dy) || 1
      const bow = Math.sin(Math.PI * e) * cv[i] * Math.min(140, dd * .35)
      let x = ax + dx * e - dy / dd * bow, y = ay + dy * e + dx / dd * bow
      x += Math.sin(t * 1.4 + ph[i]) * .45 * e * (1 - k); y += Math.cos(t * 1.2 + ph[i]) * .45 * e * (1 - k)
      if (mouse) { const mx = x - mouse[0], my = y - mouse[1], d = Math.hypot(mx, my); if (d < 90) { const f = (1 - d / 90) ** 2 * 14; x += mx / (d || 1) * f; y += my / (d || 1) * f } }
      if (bAmp) { const bx = x - burst![0], by = y - burst![1], d = Math.hypot(bx, by); if (d < BURST_R) { const f = (1 - d / BURST_R) ** 2 * bAmp * (.4 + 1.2 * (ph[i] / 6.283)); x += bx / (d || 1) * f; y += by / (d || 1) * f } }
      cx[i] = x; cy[i] = y
    }
    const hubA = clamp(1 - (t - START + .2) / .7, 0, 1)
    if (hubA > 0) {
      ctx.lineWidth = .7; ctx.strokeStyle = `rgba(${INK},${.16 * hubA})`; ctx.beginPath()
      for (let s = 0; s < spokes.length; s += 2) { const f = FAMILIES[spokes[s]], i = spokes[s + 1]; ctx.moveTo(f.c[0] * W, f.c[1] * H); ctx.lineTo(cx[i], cy[i]) }
      ctx.stroke()
    }
    ctx.lineWidth = .6; ctx.strokeStyle = `rgba(${INK},.18)`; ctx.beginPath()
    for (let p = 0; p < pairs.length; p += 2) { const a = pairs[p], b = pairs[p + 1]; const d = Math.hypot(cx[a] - cx[b], cy[a] - cy[b]); if (d < 15 && d > .5) { ctx.moveTo(cx[a], cy[a]); ctx.lineTo(cx[b], cy[b]) } }
    ctx.stroke()
    // 점이 많아 색 문자열을 점마다 만들지 않고 진하기를 8단계로 묶어 그린다
    for (let i = 0; i < n; i++) al[i] = Math.min(7, ((.25 + wt[i] * .7) * Math.min(1, sc[i] ** 1.5) * 8) | 0)
    for (let b = 0; b < 8; b++) {
      ctx.fillStyle = `rgba(${INK},${(b + .5) / 8})`; ctx.beginPath()
      for (let i = 0; i < n; i++) if (al[i] === b) { const s = (1.05 + wt[i] * .9) * sc[i]; ctx.rect(cx[i] - s / 2, cy[i] - s / 2, s, s) }
      ctx.fill()
    }
    if (hubA > 0) {
      ctx.fillStyle = `rgba(${INK},${hubA})`
      FAMILIES.forEach(({ c }) => { ctx.beginPath(); ctx.arc(c[0] * W, c[1] * H, 4.5, 0, 2 * Math.PI); ctx.fill() })
    }
  }

  let reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let t0 = performance.now()
  const loop = (now: number) => {
    frame(reduce ? START + FLIGHT + 1.3 : (now - t0) / 1000)
    raf = requestAnimationFrame(loop)
  }
  let raf = requestAnimationFrame(loop)

  return {
    replay() {
      reduce = false; t0 = performance.now(); last = 0
      mixer.setTime(0); pose(); sample()
    },
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', layout)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointerdown', onDown)
    },
  }
}

export type HorseHandle = { replay: () => void }

export const HorseCanvas = forwardRef<HorseHandle, { className?: string }>(
  function HorseCanvas({ className }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const horse = useRef<ReturnType<typeof mountHorse> | null>(null)

    useEffect(() => {
      let alive = true
      loadHorse().then(h => { if (alive) horse.current = mountHorse(canvasRef.current!, h) }).catch(console.error) // 모델을 못 읽으면 빈 배경으로 둔다
      return () => { alive = false; horse.current?.destroy(); horse.current = null }
    }, [])

    useImperativeHandle(ref, () => ({ replay: () => horse.current?.replay() }), [])

    return (
      <canvas
        ref={canvasRef}
        className={className}
        role="img"
        aria-label="점이 모여 얼룩말 무늬의 말 모양으로 이어진 뒤 제자리에서 달리는 장식 애니메이션"
      />
    )
  },
)
