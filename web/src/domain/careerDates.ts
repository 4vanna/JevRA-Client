// 제출과 보완 요청 화면의 MM.DD 날짜.
export function formatCareerDay(value: string): string {
  return new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' })
    .format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')
}

export function formatCareerDateTime(value: string): string {
  return new Date(value).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  })
}
