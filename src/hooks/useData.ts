import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthProvider'
import { api } from '@/lib/api'
import type { AiAgent, Client, Member, Project, ProjectMember, ProjectRole, Resource, Role, Team } from '@/lib/types'

/** Shared, cached lookups used by forms and filters across the app. */

export function useProjectOptions(enabled = true) {
  return useQuery({
    queryKey: ['projects', 'options'],
    queryFn: () => api.get<Resource<Project[]>>('/projects', { status: 'live' }).then((r) => r.data),
    staleTime: 60_000,
    enabled,
  })
}

export function useClientOptions() {
  const { can } = useAuth()
  return useQuery({
    queryKey: ['clients', 'options'],
    queryFn: () => api.get<Resource<Client[]>>('/clients').then((r) => r.data),
    staleTime: 60_000,
    enabled: can('clients.view'),
  })
}

export function useMemberOptions() {
  const { can } = useAuth()
  return useQuery({
    queryKey: ['members', 'options'],
    queryFn: () => api.get<Resource<Member[]>>('/members', { status: 'active' }).then((r) => r.data),
    staleTime: 60_000,
    enabled: can('users.view'),
  })
}

export function useProjectMembers(projectId: number | null | undefined) {
  return useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => api.get<Resource<ProjectMember[]>>(`/projects/${projectId}/members`).then((r) => r.data),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  })
}

export function useAiAgents() {
  return useQuery({
    queryKey: ['ai-agents'],
    queryFn: () => api.get<Resource<AiAgent[]>>('/ai-agents').then((r) => r.data),
    staleTime: 10 * 60_000,
  })
}

export function useRoles(enabled = true) {
  return useQuery({
    queryKey: ['roles'],
    queryFn: () => api.get<Resource<Role[]>>('/roles').then((r) => r.data),
    staleTime: 60_000,
    enabled,
  })
}

export function useProjectRoles() {
  return useQuery({
    queryKey: ['project-roles'],
    queryFn: () => api.get<Resource<ProjectRole[]>>('/project-roles').then((r) => r.data),
    staleTime: 10 * 60_000,
  })
}

export function useTeams(enabled = true) {
  return useQuery({
    queryKey: ['teams'],
    queryFn: () => api.get<Resource<Team[]>>('/teams').then((r) => r.data),
    staleTime: 60_000,
    enabled,
  })
}
