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
import { Field, Input, SearchInput, Select } from '@/components/ui/form'
import { Tabs } from '@/components/ui/menu'
import { Pagination } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { GithubConnection, GithubRepoOption, RepoCommit, RepositoryRecord, Resource, SecretRef } from '@/lib/types'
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

  const selectRepository = (id: number) => {
    const next = new URLSearchParams(params)
    next.set('repo', String(id))
    setSearchParams(next, { replace: true })
  }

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
                ? `Connected to ${github.data.account}. Choose a repository to watch commits.`
                : github.data?.install_url
                  ? 'Connect GitHub, then choose a repository.'
                  : 'Optional. Link a repository manually for signed webhooks.'}
            </p>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus /> Link manually
            </Button>
          )}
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
      {data.length === 0 ? (
        <Card>
          <EmptyState icon={GitBranch} title="No repository linked" hint="Connect GitHub, or add a repository so signed webhooks can attach commits to tasks." />
        </Card>
      ) : (
        <RepositoryTabs repositories={data} canManage={canManage} />
      )}
      {creating && <RepositoryDialog projectId={project.id} onClose={() => setCreating(false)} onLinked={selectRepository} />}
      {picking && <GithubPicker projectId={project.id} onClose={() => setPicking(false)} onLinked={selectRepository} />}
    </div>
  )
}

const COMMIT_PAGE_SIZE = 10

function RepositoryTabs({ repositories, canManage }: { repositories: RepositoryRecord[]; canManage: boolean }) {
  const [params, setSearchParams] = useSearchParams()
  const requested = Number(params.get('repo'))
  const active = repositories.find((repository) => repository.id === requested) ?? repositories[0]

  return (
    <Card className="overflow-hidden">
      <Tabs
        value={String(active.id)}
        onValueChange={(value) => {
          const next = new URLSearchParams(params)
          next.set('repo', value)
          setSearchParams(next, { replace: true })
        }}
        tabs={repositories.map((repository) => ({
          value: String(repository.id),
          label: <span title={repository.full_name}>{repository.full_name}</span>,
        }))}
      />
      <RepositoryPanel key={active.id} repository={active} canManage={canManage} />
    </Card>
  )
}

function RepositoryPanel({ repository, canManage }: { repository: RepositoryRecord; canManage: boolean }) {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [author, setAuthor] = useState('')
  const [page, setPage] = useState(1)
  const detail = useQuery({
    queryKey: ['repository', repository.id],
    queryFn: () => api.get<Resource<RepositoryRecord>>(`/repositories/${repository.id}`).then((r) => r.data),
  })
  const commits = useQuery({
    queryKey: ['repository', repository.id, 'commits'],
    queryFn: () => api.get<Resource<RepoCommit[]>>(`/repositories/${repository.id}/commits`).then((r) => r.data),
  })
  const refresh = useMutation({
    mutationFn: () => api.post(`/repositories/${repository.id}/sync`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repository', repository.id] })
      toast.success('Repository refreshed')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const webhook = detail.data?.webhook_path
  const rows = commits.data ?? []
  const authors = [...new Set(rows.map((commit) => commit.author_name).filter((name): name is string => Boolean(name)))].sort()
  const needle = query.trim().toLowerCase()
  const filtered = rows.filter((commit) => {
    if (author && commit.author_name !== author) return false
    if (!needle) return true
    const haystack = [commit.message, commit.author_name, commit.sha, ...commit.tasks.map((task) => task.key)].filter(Boolean).join(' ').toLowerCase()
    return haystack.includes(needle)
  })
  const lastPage = Math.max(1, Math.ceil(filtered.length / COMMIT_PAGE_SIZE))
  const currentPage = Math.min(page, lastPage)
  if (currentPage !== page) setPage(currentPage)
  const pageStart = (currentPage - 1) * COMMIT_PAGE_SIZE
  const pageRows = filtered.slice(pageStart, pageStart + COMMIT_PAGE_SIZE)

  return (
    <>
      <CardHeader
        title={
          repository.html_url ? (
            <a href={repository.html_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
              {repository.full_name} <ExternalLink className="size-3.5" />
            </a>
          ) : (
            repository.full_name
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
          <p className="text-sm text-text-muted">
            Webhook <span className="font-mono text-text">{webhook}</span>. Sign the raw body with HMAC-SHA256 and send it as <span className="font-mono">X-Dailywork-Signature: sha256=…</span>. The secret is the value of {detail.data?.webhook_secret?.key_path ?? 'the referenced variable'}, which is never stored here.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={query} onChange={(value) => { setQuery(value); setPage(1) }} placeholder="Search commits" className="w-full sm:w-72" />
          <Select value={author} onChange={(event) => { setAuthor(event.target.value); setPage(1) }} aria-label="Filter by author" className="w-full sm:w-52">
            <option value="">All authors</option>
            {authors.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </Select>
        </div>
        {commits.isLoading ? (
          <SkeletonRows rows={4} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-text-muted">No commits yet.</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-text-muted">No commits match.</p>
        ) : (
          <ul className="divide-y divide-border">
            {pageRows.map((commit) => (
              <CommitRow key={commit.id} commit={commit} />
            ))}
          </ul>
        )}
        <Pagination
          meta={{
            current_page: currentPage,
            last_page: lastPage,
            total: filtered.length,
            from: filtered.length === 0 ? null : pageStart + 1,
            to: filtered.length === 0 ? null : Math.min(pageStart + COMMIT_PAGE_SIZE, filtered.length),
          }}
          onPage={setPage}
        />
      </CardBody>
    </>
  )
}

function CommitRow({ commit }: { commit: RepoCommit }) {
  const normalized = commit.message.replace(/\r\n/g, '\n').trim()
  const [subject, ...rest] = normalized.split('\n')
  const body = rest.join('\n').trim()

  return (
    <li className="py-3">
      <div className="flex min-w-0 items-start gap-3">
        {commit.url ? (
          <a href={commit.url} target="_blank" rel="noreferrer" className="mt-0.5 shrink-0 font-mono text-sm text-primary underline">
            {commit.sha.slice(0, 7)}
          </a>
        ) : (
          <span className="mt-0.5 shrink-0 font-mono text-sm text-text-muted">{commit.sha.slice(0, 7)}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug font-medium">{subject}</p>
          {body && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-text-muted">{body}</p>}
          <p className="mt-1 text-sm text-text-muted">
            {commit.author_name ?? 'Unknown author'} · {formatDateTime(commit.committed_at)}
            {commit.tasks.map((task) => (
              <Link key={task.id} to={`/tasks/${task.id}`} className="ml-2 text-primary underline">
                {task.key}
              </Link>
            ))}
          </p>
        </div>
      </div>
    </li>
  )
}

function GithubPicker({ projectId, onClose, onLinked }: { projectId: number; onClose: () => void; onLinked: (id: number) => void }) {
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
      return api.post<Resource<RepositoryRecord>>('/repositories', { project_id: projectId, provider: 'github', full_name: fullName, default_branch: repo?.default_branch || 'main' })
    },
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['repositories', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['github', 'checks', projectId] })
      toast.success('Repository linked')
      onLinked(response.data.id)
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Link a GitHub repository"
      description="Choose a repository from the connected GitHub account. Dailywork reads its commits."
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

function RepositoryDialog({ projectId, onClose, onLinked }: { projectId: number; onClose: () => void; onLinked: (id: number) => void }) {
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
      return api.post<Resource<RepositoryRecord>>('/repositories', { project_id: projectId, provider, full_name: fullName.trim(), default_branch: branch || 'main', webhook_secret_ref_id })
    },
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['repositories', projectId] })
      toast.success('Repository linked')
      onLinked(response.data.id)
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
