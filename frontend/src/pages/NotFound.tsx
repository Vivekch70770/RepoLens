import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'

export function NotFound() {
  return (
    <div className="py-12">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={<Link className="btn btn-primary" to="/">Back to start</Link>}
      />
    </div>
  )
}
