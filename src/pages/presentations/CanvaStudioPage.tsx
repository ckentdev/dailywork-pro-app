import { useCallback, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { goToCanva, openCanvaWindow } from '@/components/presentations/CanvaButton'
import { CanvaLibrary } from '@/components/presentations/CanvaPreview'
import { StudioViewToggle, useStudioView } from '@/components/studio/view'
import { Button } from '@/components/ui/button'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'

export function CanvaStudioPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const status = useQuery({
    queryKey: ['canva'],
    queryFn: () => api.get<{ configured: boolean; connected: boolean }>('/canva'),
  })
  const [pending, setPending] = useState(false)
  const [createSlides, setCreateSlides] = useState<{ run: () => void; pending: boolean } | null>(null)
  const registerCreate = useCallback((action: { run: () => void; pending: boolean } | null) => {
    setCreateSlides(action)
  }, [])
  const canEdit = can('presentations.edit')
  const [view, setView] = useStudioView()
  const connected = Boolean(status.data?.connected)

  async function connect() {
    const tab = openCanvaWindow()
    setPending(true)
    try {
      const start = await api.post<{ url: string }>('/canva/connect', { return_to: '/presentations/canva' })
      goToCanva(tab, start.url)
    } catch (error) {
      tab?.close()
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  async function disconnect() {
    setPending(true)
    try {
      await api.delete('/canva')
      await queryClient.invalidateQueries({ queryKey: ['canva'] })
      await queryClient.invalidateQueries({ queryKey: ['canva-designs'] })
      toast.success('Canva disconnected')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        title="Canva"
        meta={connected ? 'Designs connected for this organization.' : 'Connect Canva for this organization.'}
        actions={connected ? (
          <div className="flex flex-wrap items-center gap-2">
            <StudioViewToggle value={view} onChange={setView} />
            {canEdit ? (
              <>
                <span className="inline-flex h-control items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-label-md text-text">
                  <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
                  Connected
                </span>
                <Button variant="danger" loading={pending} onClick={() => void disconnect()}>
                  <Unplug />
                  Disconnect
                </Button>
                {createSlides ? (
                  <Button variant="primary" loading={createSlides.pending} onClick={createSlides.run}>
                    <Plus />
                    New slides
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : undefined}
      />
      <CanvaLibrary
        layout={view}
        onRegisterCreate={registerCreate}
        connect={{
          configured: status.data?.configured,
          connected: status.data?.connected,
          pending,
          canEdit,
          onConnect: () => void connect(),
        }}
      />
    </Page>
  )
}
