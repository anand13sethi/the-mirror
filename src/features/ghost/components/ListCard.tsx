import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { toAppError } from '@/lib/errors'
import { cn } from '@/lib/utils'

type ListCardProps<T> = {
  title: string
  emptyText: string
  query: UseQueryResult<T[]>
  getKey: (item: T) => string
  /** The row's text and buttons. The row itself is a list item. */
  renderItem: (item: T) => ReactNode
  className?: string
}

/** A card with one list: loading, safe error with retry, empty text, or the rows. */
export function ListCard<T>({
  title,
  emptyText,
  query,
  getKey,
  renderItem,
  className,
}: ListCardProps<T>) {
  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      {/* Decide on the data first: a failed background refresh keeps the last known rows. */}
      {query.data ? (
        query.data.length === 0 ? (
          <p className="subtitle">{emptyText}</p>
        ) : (
          <ul className="grid divide-y divide-border">
            {query.data.map((item) => (
              <li
                key={getKey(item)}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                {renderItem(item)}
              </li>
            ))}
          </ul>
        )
      ) : query.isError ? (
        <ErrorState
          as="h3"
          title="This list couldn't be loaded"
          message={toAppError(query.error).message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState label={`Loading ${title.toLowerCase()}…`} />
      )}
    </Card>
  )
}
