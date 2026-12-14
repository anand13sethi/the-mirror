import { SupabaseNotConfigured } from '@/components/common/SupabaseNotConfigured'
import { useAuth } from '@/features/auth'
import { LoginForm } from '@/features/auth/forms'

export function Component() {
  const { isConfigured } = useAuth()
  return isConfigured ? <LoginForm /> : <SupabaseNotConfigured />
}
