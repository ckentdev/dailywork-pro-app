import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage } from '@/lib/api'
import { usePageDocumentTitle } from '@/lib/page-meta'

const exchanges = new Map<string, Promise<{ return_to: string }>>()

function exchangeCanvaCode(code: string, state: string) {
  const key = `${state}:${code}`
  const existing = exchanges.get(key)
  if (existing) return existing
  const pending = api.post<{ return_to: string }>('/canva/callback', { code, state })
  exchanges.set(key, pending)
  pending.finally(() => exchanges.delete(key))
  return pending
}

export function CanvaCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [message, setMessage] = useState('Connecting Canva...')
  usePageDocumentTitle('Connecting Canva')

  useEffect(() => {
    const code = params.get('code')
    const state = params.get('state')
    const denied = params.get('error')
    if (denied || !code || !state) {
      setMessage('Canva did not authorize Dailywork. In the Canva developer portal, enable design:meta:read, design:content:read, design:content:write, and profile:read, and set the redirect URL to this page.')
      return
    }

    let cancel = false
    exchangeCanvaCode(code, state)
      .then(async (result) => {
        if (cancel) return
        const target = new URL(result.return_to || '/presentations', window.location.origin)
        if (target.origin !== window.location.origin) {
          navigate('/presentations', { replace: true })
          return
        }
        const presentationId = target.pathname.match(/^\/presentations\/canva\/(\d+)/)?.[1]
        if (target.searchParams.get('canva') === 'edit' && presentationId) {
          try {
            const edit = await api.post<{ url: string }>(`/presentations/${presentationId}/canva`)
            if (window.opener) window.location.replace(edit.url)
            else {
              window.open(edit.url, '_blank', 'noopener,noreferrer')
              navigate(`${target.pathname}`, { replace: true })
            }
            return
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
              setMessage('Canva is connected. Sign in at http://127.0.0.1:5173, then choose Edit in Canva again.')
              return
            }
            throw error
          }
        }
        target.searchParams.delete('canva')
        navigate(`${target.pathname}${target.search}`, { replace: true })
      })
      .catch((error) => {
        if (!cancel) setMessage(error instanceof ApiError ? error.message : errorMessage(error))
      })

    return () => {
      cancel = true
    }
  }, [navigate, params])

  return <p className="p-8 text-sm text-text-muted">{message}</p>
}
