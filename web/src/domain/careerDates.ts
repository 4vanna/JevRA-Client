// 제출과 보완 요청 화면의 MM.DD 날짜.
export function formatCareerDay(value: string): string {
  return new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' })
    .format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')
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
