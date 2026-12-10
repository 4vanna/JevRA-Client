const koreanCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** 날짜 문자열과 사전순으로 비교할 수 있는 한국 달력의 오늘 날짜. */
export function koreaToday(now = new Date()): string {
  const parts = koreanCalendar.formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}
