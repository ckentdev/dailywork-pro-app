import { useState } from 'react'
import { ElementView, SlideSurface } from '@/components/presentations/ElementView'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import { usePageDocumentTitle } from '@/lib/page-meta'
import type { PresentationDocument } from '@/lib/presentation/model'
import { useParams } from 'react-router-dom'

export function SharedPresentationPage() {
  const { token } = useParams()
  const [password, setPassword] = useState('')
  const [deck, setDeck] = useState<{ name: string; document: PresentationDocument; allow_download: boolean } | null>(null)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  usePageDocumentTitle(deck?.name ?? 'Shared presentation')

  async function open() {
    try {
      const response = await api.post<{ data: { name: string; document: PresentationDocument; allow_download: boolean } }>(`/shared/presentations/${token}`, { password })
      setDeck(response.data)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  if (!deck) {
    return (
      <div className="mx-auto mt-24 max-w-sm space-y-3">
        <h1 className="text-lg font-semibold">Shared presentation</h1>
        <Field label="Password" optional><Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button onClick={() => void open()}>Open</Button>
      </div>
    )
  }

  const slide = deck.document.slides.filter((item) => !item.hidden)[index]
  return (
    <div className="min-h-dvh bg-slate-950 p-6 text-white">
      <h1 className="mb-4 text-lg">{deck.name}</h1>
      {slide && (
        <div className="relative mx-auto aspect-video max-w-5xl overflow-hidden bg-white">
          <SlideSurface slide={slide} className="relative h-full w-full">
            {slide.elements.filter((element) => !element.hidden && element.audience !== 'internal').map((element) => (
              <div key={element.id} className="absolute" style={{ left: `${(element.x / deck.document.size.width) * 100}%`, top: `${(element.y / deck.document.size.height) * 100}%`, width: `${(element.width / deck.document.size.width) * 100}%`, height: `${(element.height / deck.document.size.height) * 100}%` }}>
                <ElementView element={element} />
              </div>
            ))}
          </SlideSurface>
        </div>
      )}
      <div className="mt-4 flex gap-3">
        <Button variant="ghost" onClick={() => setIndex((value) => Math.max(0, value - 1))}>Previous</Button>
        <Button variant="ghost" onClick={() => setIndex((value) => value + 1)}>Next</Button>
      </div>
    </div>
  )
}
