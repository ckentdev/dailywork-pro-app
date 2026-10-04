import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'

const RETURN_KEY = 'dailywork.github.return'

function storedReturn(): string {
  const stored = sessionStorage.getItem(RETURN_KEY)
  return stored && stored.startsWith('/') && !stored.startsWith('//') ? stored : '/'
}

export function GithubSetupPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const started = useRef(false)
  const installationId = params.get('installation_id')
  const state = params.get('state')
  const action = params.get('setup_action')
  const connected = params.get('connected') === '1'
  const problem = params.get('github')
  const waiting = !connected && !problem && (action === 'request' || !installationId || !state)

  const connect = useMutation({
    mutationFn: () => api.post('/github/installation', { installation_id: Number(installationId), state }),
    onSuccess: () => {
      toast.success('GitHub connected')
      const stored = sessionStorage.getItem(RETURN_KEY)
      sessionStorage.removeItem(RETURN_KEY)
      void navigate(stored && stored.startsWith('/') ? stored : '/')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  useEffect(() => {
    if (!connected) return
    const stored = sessionStorage.getItem(RETURN_KEY)
    sessionStorage.removeItem(RETURN_KEY)
    const path = stored && stored.startsWith('/') && !stored.startsWith('//') ? stored : '/'
    const join = path.includes('?') ? '&' : '?'
    void navigate(`${path}${join}github=connected`, { replace: true })
  }, [connected, navigate])

  useEffect(() => {
    if (connected || problem || waiting || started.current) return
    started.current = true
    connect.mutate()
  }, [connected, problem, waiting, connect])

  return (
    <Page>
      <PageHeader title="GitHub" meta="Connecting a repository is optional." />
      <Card>
        <CardBody className="space-y-3">
          {connected ? (
            <p>Opening your repositories…</p>
          ) : problem === 'cancelled' ? (
            <>
              <p>The GitHub connection was cancelled. Start again from the project repository page.</p>
              <Button onClick={() => void navigate(storedReturn())}>Back to the project</Button>
            </>
          ) : problem ? (
            <>
              <p>Dailywork could not connect GitHub. Start again from the project repository page.</p>
              <Button onClick={() => void navigate(storedReturn())}>Back to the project</Button>
            </>
          ) : waiting ? (
            <>
              <p>GitHub has not finished installing the app. Ask a GitHub admin to approve it, then start again from the project repository page.</p>
              <Button onClick={() => void navigate('/')}>Back to Dailywork</Button>
            </>
          ) : connect.isError ? (
            <>
              <p>Dailywork could not save this GitHub connection.</p>
              <Button onClick={() => connect.mutate()} loading={connect.isPending}>
                Try again
              </Button>
            </>
          ) : (
            <p>Saving the GitHub connection…</p>
          )}
        </CardBody>
      </Card>
    </Page>
  )
}
