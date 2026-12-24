import { ChevronDown, Search, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  categoryValue,
  isFiltered,
  isPersonalBests,
  parseCategory,
  PERSONAL_BESTS,
} from '../filters'
import { SHOWING_OFF_CATEGORY_LABELS, UPDATE_CATEGORY_LABELS } from '../labels'
import { NO_FILTERS, type FeedFilters } from '../types'

/** How long typing pauses before the search is sent, so each keystroke is not a request. */
const SEARCH_PAUSE_MS = 350

const SELECT_CLASS =
  'min-h-11 w-full appearance-none rounded-md border border-input bg-surface py-2.5 pr-10 pl-3.5 text-[16px] text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid sm:text-[15px]'

type FeedFilterBarProps = {
  filters: FeedFilters
  onChange: (filters: FeedFilters) => void
  /** Display names to filter by. Empty until they are read, and the member filter hides itself. */
  members: { id: string; displayName: string }[]
}

/**
 * Narrows the feed: text search, one category (or Personal bests), one member. All of it is asked of
 * the database, so it finds posts from further back than the ones loaded. Filters are not kept
 * between visits.
 */
export function FeedFilterBar({ filters, onChange, members }: FeedFilterBarProps) {
  const ids = useId()
  const [text, setText] = useState(filters.search)

  // The search waits for a pause in typing. Everything else applies at once.
  useEffect(() => {
    if (text.trim() === filters.search.trim()) return
    const timer = setTimeout(() => onChange({ ...filters, search: text }), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text, filters, onChange])

  const personalBests = isPersonalBests(filters.category)
  const active = isFiltered(filters) || text !== ''

  return (
    <form
      role="search"
      aria-label="Filter the feed"
      onSubmit={(event) => {
        event.preventDefault()
        onChange({ ...filters, search: text })
      }}
      className="grid gap-3"
    >
      <div className="relative">
        <Label htmlFor={`${ids}-search`} className="sr-only">
          Search posts
        </Label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={`${ids}-search`}
          type="search"
          value={text}
          maxLength={100}
          placeholder="Search posts"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setText(event.target.value)}
          className="min-h-11 pl-10"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <div className="relative grid">
          <Label htmlFor={`${ids}-category`} className="sr-only">
            Category
          </Label>
          <select
            id={`${ids}-category`}
            value={categoryValue(filters.category)}
            onChange={(event) =>
              onChange({ ...filters, category: parseCategory(event.target.value) })
            }
            className={SELECT_CLASS}
          >
            <option value="">All posts</option>
            <optgroup label="Updates">
              {Object.entries(UPDATE_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={`update:${value}`}>
                  {label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Showing Off">
              {Object.entries(SHOWING_OFF_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={`showing_off:${value}`}>
                  {label}
                </option>
              ))}
            </optgroup>
            <option value="poll">Polls</option>
            <option value="checkin">Daily check-ins</option>
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
        </div>

        {members.length > 0 && (
          <div className="relative grid">
            <Label htmlFor={`${ids}-member`} className="sr-only">
              Member
            </Label>
            <select
              id={`${ids}-member`}
              value={filters.authorId ?? ''}
              onChange={(event) => onChange({ ...filters, authorId: event.target.value || null })}
              className={SELECT_CLASS}
            >
              <option value="">Everyone</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        )}

        <Button
          type="button"
          variant={personalBests ? 'default' : 'secondary'}
          aria-pressed={personalBests}
          className="col-span-2 sm:col-span-1"
          onClick={() => onChange({ ...filters, category: personalBests ? null : PERSONAL_BESTS })}
        >
          Personal bests
        </Button>
      </div>

      {active && (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setText('')
              onChange(NO_FILTERS)
            }}
          >
            <X aria-hidden="true" />
            Clear filters
          </Button>
        </div>
      )}
    </form>
  )
}
