function finalConsonant(value: string) {
  const code = value.charCodeAt(value.length - 1) - 0xac00
  return code >= 0 && code < 11172 ? code % 28 : null
}

export function withObject(word: string) {
  return `${word}${finalConsonant(word) ? '을' : '를'}`
}

export function subjectParticle(name: string): '이' | '가' {
  const text = name.trim()
  const consonant = finalConsonant(text)
  if (consonant !== null) return consonant ? '이' : '가'
  const last = text.at(-1) ?? ''
  if (/[0-9]/.test(last)) return '2459'.includes(last) ? '가' : '이'
  return /(ng|[mnl])$/i.test(text) ? '이' : '가'
}

export function directionParticle(word: string, fallback: '으로' | '로' = '로'): '으로' | '로' {
  const consonant = finalConsonant(word)
  return consonant === null ? fallback : consonant && consonant !== 8 ? '으로' : '로'
}
