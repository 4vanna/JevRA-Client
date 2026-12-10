import { useId, useState } from 'react'
import { getThemePreference, saveTheme, type ThemePreference } from '../services/preferences'
import { Icon } from './Icon'
import styles from './ThemeSwitch.module.css'

const OPTIONS = [
  { value: 'light', label: '라이트 모드' },
  { value: 'system', label: '시스템 설정 따르기', icon: 'computer' },
  { value: 'dark', label: '다크 모드', icon: 'moon' },
] as const

export function ThemeSwitch() {
  const group = useId()
  const [preference, setPreference] = useState(getThemePreference)

  function selectTheme(theme: ThemePreference) {
    saveTheme(theme)
    setPreference(theme)
  }

  return (
    <div className={styles.themeSwitch} role="radiogroup" aria-label="화면 테마" data-preference={preference}>
      {OPTIONS.map(option => {
        const id = `${group}-${option.value}`
        return (
          <div className={styles.option} key={option.value}>
            <input type="radio" id={id} name={group} value={option.value} aria-label={option.label}
              checked={preference === option.value} onChange={() => selectTheme(option.value)} />
            <label htmlFor={id} title={option.label}>
              {'icon' in option ? <Icon name={option.icon} size={14} /> : (
                <span className={styles.sun} aria-hidden="true"><span /><span /><span /><span /></span>
              )}
            </label>
          </div>
        )
      })}
    </div>
  )
}
