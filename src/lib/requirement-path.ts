export function requirementPath(requirementId: number, projectId?: number | null) {
  return projectId ? `/projects/${projectId}/requirements/${requirementId}` : `/requirements/${requirementId}`
}
