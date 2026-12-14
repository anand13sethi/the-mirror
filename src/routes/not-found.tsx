import { Link } from 'react-router'
import { CenteredPage } from '@/components/layout/CenteredPage'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export function Component() {
  return (
    <CenteredPage>
      <Card className="w-full p-6 text-center sm:p-8">
        <h1>Nothing at this address</h1>
        <p className="subtitle">The page has moved, or never existed. Both are plausible.</p>
        <Button asChild variant="secondary" size="sm" className="mt-5">
          <Link to="/home">Back to home</Link>
        </Button>
      </Card>
    </CenteredPage>
  )
}
