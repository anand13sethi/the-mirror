// Dev-only design-system preview at /design (the route is only registered when
// `import.meta.env.DEV` is true, so it is not part of production builds). It exists so tokens and
// components can be compared with the wireframe; see docs/visual-review.md.
import { Inbox, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { FormField } from '@/components/common/FormField'
import { LoadingState } from '@/components/common/LoadingState'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { Skeleton } from '@/components/ui/skeleton'

const SWATCHES = [
  'background',
  'card',
  'muted',
  'foreground',
  'muted-foreground',
  'border',
  'primary',
  'accent',
  'destructive',
  'success',
  'warning',
  'sidebar',
  'sidebar-accent',
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  )
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">{children}</div>
)

export function Component() {
  return (
    <main className="mx-auto grid max-w-[1120px] gap-4 px-[15px] pt-6 pb-24 sm:px-[clamp(18px,4vw,48px)] sm:pt-[34px]">
      <header>
        <div className="eyebrow">Design system · Temporary preview</div>
        <h1>The Mirror</h1>
        <p className="subtitle">A private space for accountability among friends.</p>
      </header>

      <Section title="Colours">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SWATCHES.map((name) => (
            <div key={name} className="grid gap-1.5">
              <div
                className="h-10 rounded-lg border border-border"
                style={{ background: `var(--${name})` }}
              />
              <span className="text-xs text-muted-foreground">{name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type scale">
        <div>
          <div className="eyebrow">Eyebrow label</div>
          <h1>Heading one, 30px</h1>
          <h2>Heading two, 18px</h2>
          <h3>Heading three, 15px</h3>
          <p>Body text, 15px. A little progress beats another elaborate excuse.</p>
          <p className="subtitle">Subtitle, 13px muted.</p>
        </div>
      </Section>

      <Section title="Buttons">
        <Row>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button disabled>Disabled</Button>
        </Row>
        <Row>
          <Button size="sm">Small</Button>
          <Button size="sm" variant="secondary">
            Small secondary
          </Button>
          <Button size="icon" variant="secondary" aria-label="Add">
            <Plus />
          </Button>
          <Button
            variant="ghost"
            onClick={() => toast('Reaction added. Your standards remain low.')}
          >
            Preview toast
          </Button>
        </Row>
      </Section>

      <Section title="Badges and tags">
        <Row>
          <Badge>Latest first</Badge>
          <Badge variant="success">On track</Badge>
          <Badge variant="warning">Needs a nudge</Badge>
          <Badge variant="destructive">Overdue</Badge>
          <Badge variant="tag">Activity</Badge>
          <Badge variant="tag">Peer review</Badge>
        </Row>
      </Section>

      <Section title="Avatars">
        <Row>
          <Avatar name="Member A" />
          <Avatar name="Member B" />
          <Avatar name="You" />
          <Avatar name="Member C" />
          <Avatar name="Your Name" size="lg" />
        </Row>
      </Section>

      <Section title="Notice">
        <Notice>Missing data is shown as missing, never silently treated as zero.</Notice>
      </Section>

      <Section title="Card">
        <Card>
          <CardHeader>
            <CardTitle>Group pulse</CardTitle>
            <Badge variant="success">On track</Badge>
          </CardHeader>
          <CardContent>
            <CardDescription>
              Ranked by consistency, not by who can destroy their knees fastest.
            </CardDescription>
          </CardContent>
          <CardFooter>
            <Button size="sm" variant="secondary">
              View group
            </Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Form fields">
        <div className="grid max-w-sm gap-4">
          <FormField label="Email" type="email" placeholder="you@example.com" />
          <FormField
            label="Password"
            type="password"
            hint="At least 8 characters."
            placeholder="Hint text sits below"
          />
          <FormField label="With an error" defaultValue="nope" error="That doesn’t look right." />
        </div>
      </Section>

      <Section title="Skeleton">
        <div className="grid gap-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-[170px] w-full rounded-[13px]" />
        </div>
      </Section>

      <Section title="States">
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="shadow-none">
            <LoadingState />
          </Card>
          <Card className="shadow-none">
            <EmptyState
              icon={Inbox}
              title="Nothing here yet"
              description="Suspiciously peaceful. Post an update and ruin it."
              action={<Button size="sm">Add update</Button>}
            />
          </Card>
          <Card className="shadow-none">
            <ErrorState
              message="The feed did not load. Not your fault, probably."
              onRetry={() => toast('Retrying. Allegedly.')}
            />
          </Card>
        </div>
      </Section>
    </main>
  )
}
