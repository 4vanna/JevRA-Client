import styles from './FilterTabs.module.css'

export function FilterTabs<Value extends string>({ label, options, value, onChange }: {
  label: string; options: readonly (readonly [Value, string])[]; value: Value; onChange: (value: Value) => void
}) {
  return <nav className={styles.tabs} aria-label={label}>
    {options.map(([key, text]) => <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>)}
  </nav>
}
