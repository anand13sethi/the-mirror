import { Link } from 'react-router'
import { SupabaseNotConfigured } from '@/components/common/SupabaseNotConfigured'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isSupabaseConfigured } from '@/config/env'

export function Component() {
  if (!isSupabaseConfigured) return <SupabaseNotConfigured />

  return (
    <Card className="w-full p-6 text-center sm:p-8">
      <h1>Register</h1>
      <p className="subtitle">
        Registration arrives in a later update. Invitation only, naturally.
      </p>
      <Button asChild variant="secondary" size="sm" className="mt-5">
        <Link to="/login">Already invited? Sign in</Link>
      </Button>
    </Card>
  )
}
