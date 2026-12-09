// 사용자 워터마크 (#108): 화면을 촬영해 유출해도 누가 언제 봤는지 알 수 있게 이름·사번·시각을 비스듬히 반복한다.

const pad = (n: number) => String(n).padStart(2, '0')

/** 워터마크에 넣을 시각 (분 단위, 이 PC 시간대) */
export const watermarkTime = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`

const escapeXml = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/** 한 칸짜리 SVG 타일을 CSS background-image 로 쓸 data URI. 이름에 & < 같은 문자가 있어도 SVG가 깨지지 않게 이스케이프한다. */
export function watermarkTile(lines: string[]): string {
  const text = lines.map((line, i) => `<tspan x="0" dy="${i ? 18 : 0}">${escapeXml(line)}</tspan>`).join('')
  // 회색은 밝은 화면·어두운 그래프 위 모두에서 보인다
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">`
    + `<text transform="translate(40 130) rotate(-24)" fill="#808080" fill-opacity="0.14" font-size="13" font-family="sans-serif">${text}</text></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
