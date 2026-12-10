// Flaticon UIcons Regular Rounded (Figma 디자인 시스템 아이콘). 이름 목록: https://www.flaticon.com/uicons
export function Icon({ name, size }: { name: string; size?: number }) {
  return <i className={`fi fi-rr-${name}`} style={size ? { fontSize: size } : undefined} aria-hidden />
}
