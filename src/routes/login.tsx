import { Link } from 'react-router'
import { SupabaseNotConfigured } from '@/components/common/SupabaseNotConfigured'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isSupabaseConfigured } from '@/config/env'

export function Component() {
  if (!isSupabaseConfigured) return <SupabaseNotConfigured />

  return (
    <Card className="w-full p-6 text-center sm:p-8">
      <h1>Sign in</h1>
      <p className="subtitle">Sign-in arrives in a later update. The velvet rope is on order.</p>
      <Button asChild variant="secondary" size="sm" className="mt-5">
        <Link to="/register">New here? Register</Link>
      </Button>
    </Card>
  )
}
