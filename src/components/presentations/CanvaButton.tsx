import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api, ApiError, errorMessage } from '@/lib/api'

/** Reserve the new tab during the click, before any await, so the browser allows it. */
export function openCanvaWindow(): Window | null {
  return window.open('about:blank', '_blank')
}

export function goToCanva(tab: Window | null, url: string) {
  if (tab && !tab.closed) {
    tab.location.replace(url)
    tab.focus()
    return
  }
  const opened = window.open(url, '_blank', 'noopener,noreferrer')
  if (!opened) window.location.assign(url)
}

export function CanvaButton({ presentationId }: { presentationId: number }) {
  const [pending, setPending] = useState(false)

  async function open() {
    const tab = openCanvaWindow()
    setPending(true)
    try {
      const edit = await api.post<{ url: string }>(`/presentations/${presentationId}/canva`)
      goToCanva(tab, edit.url)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const start = await api.post<{ url: string }>('/canva/connect', { return_to: `/presentations/canva/${presentationId}?canva=edit` })
          goToCanva(tab, start.url)
          return
        } catch (connectError) {
          tab?.close()
          toast.error(errorMessage(connectError))
        }
      } else {
        tab?.close()
        toast.error(errorMessage(error))
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <Button type="button" variant="secondary" loading={pending} onClick={() => void open()}>
      <ExternalLink />
      Edit in Canva
    </Button>
  )
}
