export interface FileActor {
  type: string
  id: number
  name: string
  persona?: string | null
}

export interface FileRevision {
  id: number
  version: number
  name: string
  mime: string
  size: number
  change_note: string | null
  uploaded_at: string | null
  uploader: FileActor | null
}

export interface ManagedFile {
  id: number
  name: string
  description: string | null
  extension: string | null
  mime: string | null
  kind: string
  size: number
  visibility: 'private' | 'internal' | 'shared'
  status: string
  source: string
  scan_status: string
  owner: FileActor | null
  project: { id: number; code: string; name: string } | null
  client: { id: number; name: string } | null
  module: { id: number; name: string } | null
  folder: { id: number; name: string } | null
  location: string | null
  current_version: FileRevision | null
  versions?: FileRevision[]
  tags?: { id: number; name: string; color: string }[]
  locked: { note: string | null; at: string | null; by: FileActor | { id: number } } | null
  starred: boolean
  shares?: { id: number; permission: string; grantee_type: string | null; grantee: { type: string; id: number; name: string } | null; project: { id: number; name: string } | null }[]
  links?: { id: number; type: string; linkable_id: number }[]
  sharing_count: number
  approved_by: FileActor | null
  approved_at: string | null
  approval_note: string | null
  created_at: string | null
  updated_at: string | null
  deleted_at: string | null
  abilities: { view: boolean; comment: boolean; edit: boolean; manage: boolean }
}

export interface ManagedFolder {
  id: number
  name: string
  parent_id: number | null
  is_system: boolean
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
  team?: { id: number; name: string } | null
  updated_at?: string | null
}

export interface StorageSummary {
  used: number
  total: number
  available: number
  percent: number
  warning: string | null
}

export interface FileBrowse {
  data: ManagedFile[]
  folders: ManagedFolder[]
  folder: ManagedFolder | null
  breadcrumb: { id: number; name: string }[]
  preferences: { view: 'list' | 'grid'; sort: string; direction: 'asc' | 'desc' }
  storage: StorageSummary
}
