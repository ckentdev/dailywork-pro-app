import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, GitBranch, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import type { GithubConnection, GithubRepoOption, RepoCheck, RepoCommit, RepoDeployment, RepoPullRequest, RepositoryRecord, Resource, SecretRef } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'
import { useProject } from './ProjectLayout'

const RETURN_KEY = 'dailywork.github.return'

export function ProjectRepository() {
  const { project } = useProject()
  const canManage = Boolean(project.abilities['repositories.manage'])
  const [params, setSearchParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [picking, setPicking] = useState(false)
  const openedConnection = useRef(false)
  const github = useQuery({
    queryKey: ['github'],
    queryFn: () => api.get<Resource<GithubConnection>>('/github').then((r) => r.data),
  })
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['repositories', project.id],
    queryFn: () => api.get<Resource<RepositoryRecord[]>>('/repositories', { project_id: project.id }).then((r) => r.data),
  })

  useEffect(() => {
    const result = params.get('github')
    if (!result || openedConnection.current) return
    openedConnection.current = true
    if (result === 'connected' && canManage) setPicking(true)
    if (result === 'cancelled') toast.message('GitHub connection was cancelled.')
    if (result === 'failed') toast.error('GitHub could not be connected. Start again from this page.')
    const next = new URLSearchParams(params)
    next.delete('github')
    setSearchParams(next, { replace: true })
  }, [canManage, params, setSearchParams])

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isLoading || !data) return <SkeletonRows />

  const connect = () => {
    if (!github.data?.install_url) return
    sessionStorage.setItem(RETURN_KEY, `/projects/${project.id}/repository`)
    window.location.assign(github.data.install_url)
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">GitHub</p>
            <p className="text-sm text-slate-500">
              {github.data?.connected
                ? `Connected to ${github.data.account}. Choose a repository to watch commits, deployments, and workflow runs.`
                : github.data?.install_url
                  ? 'Connect GitHub, then choose a repository.'
                  : 'Optional. Link a repository manually for signed webhooks.'}
            </p>
          </div>
          {canManage && github.data?.connected && (
            <Button size="sm" variant="ghost" onClick={() => setPicking(true)}>
              <GitBranch /> Link repository
            </Button>
          )}
          {canManage && github.data?.install_url && (
            <Button size="sm" variant="primary" onClick={connect}>
              {github.data.connected ? 'GitHub settings' : 'Connect GitHub'}
            </Button>
          )}
          {canManage && github.data && !github.data.configured && <Badge>App not configured</Badge>}
        </CardBody>
      </Card>
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Link manually
          </Button>
        </div>
      )}
      {data.length === 0 ? (
        <Card>
          <EmptyState icon={GitBranch} title="No repository linked" hint="Connect GitHub, or add a repository so signed webhooks can attach commits to tasks." />
        </Card>
      ) : (
        data.map((repository) => <RepositoryCard key={repository.id} repository={repository} projectId={project.id} canManage={canManage} />)
      )}
      {creating && <RepositoryDialog projectId={project.id} onClose={() => setCreating(false)} />}
      {picking && <GithubPicker projectId={project.id} onClose={() => setPicking(false)} />}
    </div>
  )
}

function RepositoryCard({ repository, projectId, canManage }: { repository: RepositoryRecord; projectId: number; canManage: boolean }) {
  const queryClient = useQueryClient()
  const detail = useQuery({
    queryKey: ['repository', repository.id],
    queryFn: () => api.get<Resource<RepositoryRecord>>(`/repositories/${repository.id}`).then((r) => r.data),
  })
  const commits = useQuery({
    queryKey: ['repository', repository.id, 'commits'],
    queryFn: () => api.get<Resource<RepoCommit[]>>(`/repositories/${repository.id}/commits`).then((r) => r.data),
  })
  const pulls = useQuery({
    queryKey: ['repository', repository.id, 'pulls'],
    queryFn: () => api.get<Resource<RepoPullRequest[]>>(`/repositories/${repository.id}/pull-requests`).then((r) => r.data),
  })
  const deployments = useQuery({
    queryKey: ['repository', repository.id, 'deployments'],
    queryFn: () => api.get<Resource<RepoDeployment[]>>(`/repositories/${repository.id}/deployments`).then((r) => r.data),
    enabled: repository.provider === 'github',
  })
  const checks = useQuery({
    queryKey: ['repository', repository.id, 'checks'],
    queryFn: () => api.get<Resource<RepoCheck[]>>(`/repositories/${repository.id}/checks`).then((r) => r.data),
    enabled: repository.provider === 'github',
  })
  const refresh = useMutation({
    mutationFn: () => api.post(`/repositories/${repository.id}/sync`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repository', repository.id] })
      void queryClient.invalidateQueries({ queryKey: ['github', 'checks', projectId] })
      toast.success('Repository refreshed')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const webhook = detail.data?.webhook_path

  return (
    <Card>
      <CardHeader
        title={
          repository.html_url ? (
            <a href={repository.html_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono">
              {repository.full_name} <ExternalLink className="size-3.5" />
            </a>
          ) : (
            <span className="font-mono">{repository.full_name}</span>
          )
        }
        meta={`${repository.provider} · ${repository.default_branch}`}
        actions={
          <span className="flex items-center gap-2">
            {repository.provider === 'github' && canManage && (
              <Button size="sm" onClick={() => refresh.mutate()} loading={refresh.isPending}>
                <RefreshCw /> Refresh
              </Button>
            )}
            {repository.webhook_secret && <Badge>{repository.webhook_secret.key_path}</Badge>}
          </span>
        }
      />
      <CardBody className="space-y-4">
        {webhook && (
          <p className="text-xs text-slate-500">
            Webhook <span className="font-mono text-slate-700 dark:text-slate-300">{webhook}</span>. Sign the raw body with HMAC-SHA256 and send it as <span className="font-mono">X-Dailywork-Signature: sha256=…</span>. The secret is the value of {detail.data?.webhook_secret?.key_path ?? 'the referenced variable'}, which is never stored here.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <section>
            <h3 className="mb-1 text-xs font-medium text-slate-500">Commits</h3>
            {(commits.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">None yet.</p>
            ) : (
              <ul className="space-y-2">
                {(commits.data ?? []).map((commit) => (
                  <li key={commit.id}>
                    <p className="font-mono text-xs">
                      {commit.url ? (
                        <a href={commit.url} target="_blank" rel="noreferrer" className="underline">
                          {commit.sha.slice(0, 7)}
                        </a>
                      ) : (
                        commit.sha.slice(0, 7)
                      )}{' '}
                      <span className="font-sans text-slate-700 dark:text-slate-300">{commit.message}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {commit.author_name} · {formatDateTime(commit.committed_at)}{' '}
                      {commit.tasks.map((task) => (
                        <Link key={task.id} to={`/tasks/${task.id}`} className="ml-1 underline">
                          {task.key}
                        </Link>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-1 text-xs font-medium text-slate-500">Pull requests</h3>
            {(pulls.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">None yet.</p>
            ) : (
              <ul className="space-y-2">
                {(pulls.data ?? []).map((pull) => (
                  <li key={pull.id} className="text-sm">
                    <Badge tone={pull.state === 'merged' ? 'success' : pull.state === 'closed' ? 'neutral' : 'info'}>{pull.state}</Badge>
                    <span className="ml-2">
                      #{pull.number} {pull.title}
                    </span>
                    {pull.tasks.map((task) => (
                      <Link key={task.id} to={`/tasks/${task.id}`} className="ml-1 text-xs underline">
                        {task.key}
                      </Link>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {repository.provider === 'github' && (
            <section>
              <h3 className="mb-1 text-xs font-medium text-slate-500">Deployments</h3>
              {(deployments.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">None from GitHub yet.</p>
              ) : (
                <ul className="space-y-2">
                  {(deployments.data ?? []).map((deployment) => (
                    <li key={deployment.id} className="text-sm">
                      <Badge tone={deployment.status === 'success' ? 'success' : deployment.status === 'failure' || deployment.status === 'error' ? 'danger' : 'info'}>{deployment.status}</Badge>
                      <span className="ml-2">{deployment.environment}</span>
                      <span className="ml-2 font-mono text-xs text-slate-500">{deployment.sha.slice(0, 7)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {repository.provider === 'github' && (
            <section>
              <h3 className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
                Repository tests
                <Link to={`/projects/${projectId}/qa`} className="underline">
                  Quality
                </Link>
              </h3>
              {(checks.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No workflow runs yet. Manual suites stay in Quality.</p>
              ) : (
                <ul className="space-y-2">
                  {(checks.data ?? []).map((check) => (
                    <li key={check.id} className="text-sm">
                      <Badge tone={check.conclusion === 'success' ? 'success' : check.conclusion === 'failure' ? 'danger' : 'info'}>{check.conclusion ?? check.status}</Badge>
                      {check.url ? (
                        <a href={check.url} target="_blank" rel="noreferrer" className="ml-2 underline">
                          {check.name}
                        </a>
                      ) : (
                        <span className="ml-2">{check.name}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </CardBody>
    </Card>
  )
}

function GithubPicker({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const options = useQuery({
    queryKey: ['github', 'repositories'],
    queryFn: () => api.get<Resource<GithubRepoOption[]>>('/github/repositories').then((r) => r.data),
  })
  const [fullName, setFullName] = useState('')
  const [query, setQuery] = useState('')
  const save = useMutation({
    mutationFn: () => {
      const repo = options.data?.find((item) => item.full_name === fullName)
      return api.post('/repositories', { project_id: projectId, provider: 'github', full_name: fullName, default_branch: repo?.default_branch || 'main' })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['github', 'checks', projectId] })
      toast.success('Repository linked')
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Link a GitHub repository"
      description="Choose a repository from the connected GitHub account. Dailywork reads commits, deployments, and workflow runs."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!fullName} loading={save.isPending} onClick={() => save.mutate()}>
            Link
          </Button>
        </>
      }
    >
      {options.error ? (
        <ErrorState error={options.error} onRetry={() => void options.refetch()} />
      ) : !options.data ? (
        <SkeletonRows rows={3} />
      ) : options.data.length === 0 ? (
        <p className="text-sm text-slate-500">GitHub has not shared any repositories yet. Grant access in GitHub, then try again.</p>
      ) : (
        <div className="space-y-3">
          <Field label="Search">
            {(id) => <Input id={id} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="owner/repository" autoFocus />}
          </Field>
          <Field label="Repository">
            {(id) => {
              const needle = query.trim().toLowerCase()
              const repos = options.data.filter((repo) => !needle || repo.full_name.toLowerCase().includes(needle))
              return repos.length === 0 ? (
                <p id={id} className="text-sm text-slate-500">No repositories match.</p>
              ) : (
                <Select id={id} value={fullName} onChange={(event) => setFullName(event.target.value)}>
                  <option value="">Choose a repository…</option>
                  {repos.map((repo) => (
                    <option key={repo.full_name} value={repo.full_name}>
                      {repo.full_name}
                    </option>
                  ))}
                </Select>
              )
            }}
          </Field>
        </div>
      )}
    </Dialog>
  )
}

function RepositoryDialog({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [fullName, setFullName] = useState('')
  const [provider, setProvider] = useState('fake')
  const [branch, setBranch] = useState('main')
  const [keyPath, setKeyPath] = useState('')
  const save = useMutation({
    mutationFn: async () => {
      let webhook_secret_ref_id: number | null = null
      if (keyPath.trim()) {
        const secret = await api.post<Resource<SecretRef>>('/secret-references', { key_path: keyPath.trim(), description: `${fullName} webhook` })
        webhook_secret_ref_id = secret.data.id
      }
      return api.post('/repositories', { project_id: projectId, provider, full_name: fullName.trim(), default_branch: branch || 'main', webhook_secret_ref_id })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories', projectId] })
      toast.success('Repository linked')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Link a repository manually"
      description="Use this when the GitHub App is not connected. The webhook secret is the name of an environment variable, never the secret itself."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!fullName.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Link
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Full name">{(id) => <Input id={id} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="northwind/cms" className="font-mono" autoFocus />}</Field>
        <Field label="Provider">
          {(id) => (
            <Select id={id} value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="fake">Fake (development)</option>
              <option value="github">GitHub</option>
              <option value="gitlab">GitLab</option>
            </Select>
          )}
        </Field>
        <Field label="Default branch">{(id) => <Input id={id} value={branch} onChange={(e) => setBranch(e.target.value)} />}</Field>
        <Field label="Webhook secret reference" hint="Environment variable name, for example GITHUB_WEBHOOK_SECRET.">
          {(id) => <Input id={id} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} className="font-mono" />}
        </Field>
      </div>
    </Dialog>
  )
}
