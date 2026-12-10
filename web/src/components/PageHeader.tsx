import type { ReactNode } from 'react'

export function PageHeader({ title, description, breadcrumb, actions, spaced }: {
  title: string; description?: ReactNode; breadcrumb?: ReactNode; actions?: ReactNode; spaced?: boolean
}) {
  return <header className={spaced ? 'page-head page-head-spaced' : 'page-head'}>
    <div>
      {breadcrumb && <div className="crumb">{breadcrumb}</div>}
      <h1 className="page-title">{title}</h1>
      {description && <p className="page-sub">{description}</p>}
    </div>
    {actions && <div className="page-head-actions">{actions}</div>}
  </header>
}
