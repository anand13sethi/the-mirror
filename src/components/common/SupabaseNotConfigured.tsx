import { DatabaseZap, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { env } from '@/config/env'
import type { EnvResult, EnvVarName } from '@/config/env-validation'

const SETUP_DOC = 'docs/environment-setup.md'

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-pill px-1 py-0.5 font-mono text-[12px]">{children}</code>
}

function VariableList({ names }: { names: readonly EnvVarName[] }) {
  return (
    <>
      {names.map((name, index) => (
        <span key={name}>
          {index > 0 && ' and '}
          <Code>{name}</Code>
        </span>
      ))}
    </>
  )
}

type Props = {
  /** Defaults to this build's environment; tests pass a result directly. */
  result?: EnvResult
}

/**
 * Shown where the app needs Supabase but the build has none. Names the variables to fix and
 * points at the setup guide. It never prints configuration values (they might be secrets).
 */
export function SupabaseNotConfigured({ result = env }: Props) {
  if (result.configured) return null

  const { reason, variables } = result
  const isSecret = reason === 'secret'

  return (
    <Card className="w-full p-6 text-center sm:p-8">
      <span
        aria-hidden="true"
        className={
          isSecret
            ? 'mx-auto mb-3 grid size-12 place-items-center rounded-full bg-destructive-soft text-destructive'
            : 'mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground'
        }
      >
        {isSecret ? <ShieldAlert className="size-5" /> : <DatabaseZap className="size-5" />}
      </span>

      {reason === 'missing' && (
        <>
          <Badge variant="warning" className="mb-2">
            Setup needed
          </Badge>
          <h1>Supabase isn&rsquo;t configured</h1>
          <p className="subtitle">
            This copy of The Mirror has no backend to talk to. Set{' '}
            <VariableList names={variables} />, then restart the dev server or rebuild.
          </p>
        </>
      )}

      {reason === 'invalid' && (
        <>
          <Badge variant="warning" className="mb-2">
            Check configuration
          </Badge>
          <h1>Supabase configuration looks wrong</h1>
          <p className="subtitle">
            <VariableList names={variables} /> is set, but the value isn&rsquo;t usable. The URL
            must be https (plain http only for localhost) with no path, and the key must be a
            publishable key starting with <Code>sb_publishable_</Code>.
          </p>
        </>
      )}

      {isSecret && (
        <>
          <Badge variant="destructive" className="mb-2">
            Secret key detected
          </Badge>
          <h1>That looks like a secret key</h1>
          <p className="subtitle" role="alert">
            <VariableList names={variables} /> holds what looks like a secret or service_role key.
            Those must never go in the browser, where anyone can read them. Remove it, use the
            publishable key instead, and rotate the secret key in the Supabase dashboard if it was
            ever shared. Builds with such a key fail, and this app will not use it.
          </p>
        </>
      )}

      <p className="subtitle mt-4">
        Setup steps live in <Code>{SETUP_DOC}</Code>.
      </p>
    </Card>
  )
}
