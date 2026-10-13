import { useEffect, useRef } from 'react'

const ORIGIN = 'https://embed.diagrams.net'

function readMessage(data: unknown): Record<string, unknown> | null {
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data) as unknown
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
    } catch {
      return null
    }
  }
  return data && typeof data === 'object' ? data as Record<string, unknown> : null
}

export function DrawioFrame({
  xml,
  title,
  onSave,
  onPreview,
  sketch = false,
}: {
  xml: string
  title: string
  onSave: (xml: string, checkpoint: boolean) => void
  onPreview: (dataUrl: string) => void
  sketch?: boolean
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const xmlRef = useRef(xml)
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const ui = sketch ? 'ui=sketch&rough=1' : 'ui=atlas&libraries=1'
  const src = `${ORIGIN}/?embed=1&${ui}&spin=1&proto=json&saveAndExit=0&noExitBtn=1${dark ? '&dark=1' : ''}`

  useEffect(() => {
    function post(message: Record<string, unknown>) {
      frame.current?.contentWindow?.postMessage(JSON.stringify(message), ORIGIN)
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== ORIGIN || event.source !== frame.current?.contentWindow) return
      const message = readMessage(event.data)
      if (!message) return
      if (message.event === 'init' || message.event === 'configure') {
        post({ action: 'load', xml: xmlRef.current, autosave: 1, title })
        return
      }
      if ((message.event === 'save' || message.event === 'autosave') && typeof message.xml === 'string') {
        onSave(message.xml, message.event === 'save')
        post({ action: 'status', message: message.event === 'save' ? 'Saved in Dailywork' : '', modified: false })
        if (message.event === 'save') post({ action: 'export', format: 'png', scale: 0.4, border: 8 })
        return
      }
      if (message.event === 'export' && typeof message.data === 'string' && message.data.startsWith('data:image/')) {
        onPreview(message.data)
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [onPreview, onSave, title])

  return <iframe ref={frame} title={title} src={src} className="absolute inset-0 size-full border-0 bg-surface" />
}
