import { Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { CareerDirectForm } from './CareerDirectForm'

export function CareerUploadPage() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  if (!user) return <Navigate to="/login" replace />
  return <CareerDirectForm key={`${user.id}-${params.get('revision') ?? ''}`} userId={user.id} revisionId={params.get('revision') ?? undefined} />
}
