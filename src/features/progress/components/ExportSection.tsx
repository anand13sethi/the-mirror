import { Download } from 'lucide-react'
import { useState } from 'react'
import { FormAlert } from '@/components/common/FormAlert'
import { Button } from '@/components/ui/button'
import { istDay } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { checkinsCsv, exportFileName } from '../export-data'
import { useExportMyData } from '../hooks/use-progress'

/** Hands a text to the browser as a file. The object URL is released right after the click. */
function saveFile(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * "Export my data": your own posts, check-ins, body entries, the ratings you received and your goal
 * as one JSON file, and your daily check-ins as a CSV. The database builds it from the signed-in
 * person's rows only; other members appear by display name and never by email. Nothing is read
 * until a button is pressed, and the file is made in the browser, never sent anywhere.
 */
export function ExportSection() {
  const exporter = useExportMyData()
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState('')

  async function run(kind: 'json' | 'csv') {
    setProblem(null)
    setDone('')
    try {
      const data = await exporter.mutateAsync()
      const today = istDay()
      if (kind === 'json') {
        saveFile(exportFileName('json', today), 'application/json', data.json)
        setDone('Your data was saved as a JSON file.')
      } else {
        saveFile(exportFileName('csv', today), 'text/csv', checkinsCsv(data.checkins))
        setDone('Your check-ins were saved as a CSV file.')
      }
    } catch (error) {
      setProblem(toAppError(error).message)
    }
  }

  return (
    <section
      aria-labelledby="export-heading"
      className="grid content-start gap-4 surface p-5 sm:p-6"
    >
      <div className="grid gap-1">
        <h2 id="export-heading" className="mb-0">
          Export my data
        </h2>
        <p className="subtitle">
          Your posts, check-ins, body entries, goal and the ratings you received. Other members
          appear by display name only, and no email address is in the file.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={exporter.isPending} onClick={() => void run('json')}>
          <Download aria-hidden="true" />
          {exporter.isPending ? 'Preparing…' : 'Download everything (JSON)'}
        </Button>
        <Button variant="secondary" disabled={exporter.isPending} onClick={() => void run('csv')}>
          <Download aria-hidden="true" />
          Check-ins only (CSV)
        </Button>
      </div>
      {problem && <FormAlert message={problem} />}
      <p role="status" className="subtitle text-[13px]">
        {done}
      </p>
    </section>
  )
}
