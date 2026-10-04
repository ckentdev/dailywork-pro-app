import { ApiError, api } from '@/lib/api'
import type { ManagedFile } from '@/components/files/types'

export interface UploadResult {
  file?: ManagedFile
  duplicate?: ManagedFile
}

export async function uploadManagedFile(
  file: File,
  options: {
    folderId?: number | null
    fileId?: number | null
    relativePath?: string
    changeNote?: string
    visibility?: string
    link?: { type: string; id: number }
    duplicate?: 'upload_anyway'
    onProgress?: (percent: number) => void
    signal?: AbortSignal
  } = {},
): Promise<UploadResult> {
  const started = await api.post<{ data: { id: number; chunk_size: number } }>('/file-uploads', {
    name: file.name,
    size: file.size,
    folder_id: options.folderId ?? null,
    file_id: options.fileId ?? null,
    relative_path: options.relativePath,
    change_note: options.changeNote,
  })
  const session = started.data
  const chunkSize = session.chunk_size || 4 * 1024 * 1024
  let offset = 0
  let index = 0

  while (offset < file.size) {
    if (options.signal?.aborted) {
      await api.delete(`/file-uploads/${session.id}`)
      throw new DOMException('Upload cancelled', 'AbortError')
    }
    const slice = file.slice(offset, Math.min(file.size, offset + chunkSize))
    await api.putRaw(`/file-uploads/${session.id}/chunks/${index}`, slice, options.signal)
    offset += chunkSize
    index += 1
    options.onProgress?.(Math.min(99, Math.round((Math.min(offset, file.size) / file.size) * 100)))
  }

  try {
    const done = await api.post<{ data: ManagedFile }>(`/file-uploads/${session.id}/complete`, {
      duplicate: options.duplicate,
      visibility: options.visibility,
      change_note: options.changeNote,
      link: options.link,
    })
    options.onProgress?.(100)
    return { file: done.data }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const body = error.data as { existing?: { data?: ManagedFile } | ManagedFile }
      const existing = body.existing && 'data' in body.existing ? body.existing.data : (body.existing as ManagedFile | undefined)
      return { duplicate: existing }
    }
    throw error
  }
}
