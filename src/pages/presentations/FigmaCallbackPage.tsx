import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage } from '@/lib/api'
import { usePageDocumentTitle } from '@/lib/page-meta'

const exchanges = new Map<string, Promise<{ return_to: string }>>()

function exchangeFigmaCode(code: string, state: string) {
  const key = `${state}:${code}`
  const existing = exchanges.get(key)
  if (existing) return existing
  const pending = api.post<{ return_to: string }>('/figma/callback', { code, state })
  exchanges.set(key, pending)
  pending.finally(() => exchanges.delete(key))
  return pending
}

export function FigmaCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [message, setMessage] = useState('Connecting Figma...')
  usePageDocumentTitle('Connecting Figma')

  useEffect(() => {
    const code = params.get('code')
    const state = params.get('state')
    const denied = params.get('error')
    if (denied || !code || !state) {
      setMessage('Figma did not authorize Dailywork. In the Figma developer app, enable current_user:read and file_metadata:read, and set the redirect URL to this page.')
      return
    }

    let cancel = false
    exchangeFigmaCode(code, state)
      .then((result) => {
        if (cancel) return
        const target = new URL(result.return_to || '/presentations/figma', window.location.origin)
        if (target.origin !== window.location.origin || !target.pathname.startsWith('/presentations/figma')) {
          navigate('/presentations/figma', { replace: true })
          return
        }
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
