import { useState } from 'react'

const MAX_URL_LENGTH = 4096

/** http(s), root-relative, blob, and image data URLs. Anything else is treated as missing. */
export function usableImageSrc(src?: string | null): string | null {
  if (typeof src !== 'string') return null
  const value = src.trim()
  if (!value || value.length > MAX_URL_LENGTH) return null
  if (value.startsWith('blob:') || value.startsWith('data:image/')) return value
  if (value.startsWith('/') && !value.startsWith('//')) return value

  try {
    const url = new URL(value)
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.hostname) return value
  } catch {
    return null
  }

  return null
}

/** Keeps a photo URL only while it is usable and has not failed to load. */
export function useResolvedImage(src?: string | null): { src: string | null; onError: () => void } {
  const candidate = usableImageSrc(src)
  const [failed, setFailed] = useState<string | null>(null)

  return {
    src: candidate && candidate !== failed ? candidate : null,
    onError: () => {
      if (candidate) setFailed(candidate)
    },
  }
}
