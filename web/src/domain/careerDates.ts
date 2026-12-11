// 제출과 보완 요청 화면의 MM.DD 날짜.
// 읽을 수 없는 날짜는 Intl이 오류를 던져 화면 전체가 깨지므로 대체 문구로 보여 준다.
export function formatCareerDay(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '날짜 미상'
  return new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' })
    .format(date).replace(/\.$/, '').replace(/\. /g, '.')
}

type CareerDateTimeStyle = 'numeric' | 'medium' | 'full'

export function formatCareerDateTime(value: string | null | undefined, style: CareerDateTimeStyle = 'numeric', fallback?: string): string {
  const date = new Date(value || NaN)
  if (Number.isNaN(date.getTime())) return fallback ?? date.toLocaleString('ko-KR')
  if (style === 'medium') return date.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
  if (style === 'full') return date.toLocaleString('ko-KR')
  return date.toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  })
}
