import { Pause, Square, Volume2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { WikiArticle } from './wiki'

type Status = 'idle' | 'playing' | 'paused'

interface Chunk {
  text: string
  paragraph: number
}

let generation = 0

function supported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function stopWikiSpeech() {
  generation += 1
  if (supported()) window.speechSynthesis.cancel()
}

function splitSentences(text: string) {
  const raw = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text]
  const sentences: string[] = []
  for (const piece of raw) {
    const sentence = piece.replace(/\s+/g, ' ').trim()
    if (!sentence) continue
    if (sentence.length <= 180) {
      sentences.push(sentence)
      continue
    }
    let buffer = ''
    for (const word of sentence.split(' ')) {
      const next = buffer ? `${buffer} ${word}` : word
      if (next.length > 160 && buffer) {
        sentences.push(buffer)
        buffer = word
      } else {
        buffer = next
      }
    }
    if (buffer) sentences.push(buffer)
  }
  return sentences
}

function chunksFor(article: WikiArticle): Chunk[] {
  return [article.summary, ...article.paragraphs].flatMap((paragraph, paragraphIndex) =>
    splitSentences(paragraph).map((text) => ({ text, paragraph: paragraphIndex })),
  )
}

const FEMALE_VOICE = /zira|aria|jenny|sonia|libby|hazel|susan|samantha|victoria|karen|moira|fiona|catherine|natasha|emma|michelle|heather|linda|eva|female/i

function pickVoice() {
  const voices = window.speechSynthesis.getVoices()
  const english = voices.filter((voice) => /^en(-|$)/i.test(voice.lang))
  const female = english.filter((voice) => FEMALE_VOICE.test(voice.name))
  return female.find((voice) => /natural|neural/i.test(voice.name)) ?? female[0] ?? null
}

if (supported()) window.speechSynthesis.getVoices()

export function WikiReading({ article }: { article: WikiArticle }) {
  const chunks = useMemo(() => chunksFor(article), [article])
  const [status, setStatus] = useState<Status>('idle')
  const [index, setIndex] = useState(-1)
  const [seen, setSeen] = useState(article.slug)

  if (seen !== article.slug) {
    setSeen(article.slug)
    setStatus('idle')
    setIndex(-1)
  }

  useEffect(() => {
    return () => stopWikiSpeech()
  }, [article.slug])

  function play(from: number) {
    if (!supported() || chunks.length === 0) return
    const token = ++generation
    window.speechSynthesis.cancel()
    const voice = pickVoice()
    window.speechSynthesis.resume()
    chunks.slice(from).forEach((chunk, offset) => {
      const utterance = new SpeechSynthesisUtterance(chunk.text)
      utterance.lang = voice?.lang ?? 'en-US'
      utterance.rate = 0.96
      utterance.pitch = 1
      if (voice) utterance.voice = voice
      utterance.onstart = () => {
        if (token !== generation) return
        setIndex(from + offset)
        setStatus('playing')
      }
      utterance.onend = () => {
        if (token !== generation) return
        if (from + offset === chunks.length - 1) {
          setStatus('idle')
          setIndex(-1)
        }
      }
      utterance.onerror = (event) => {
        if (token !== generation) return
        if (event.error === 'interrupted' || event.error === 'canceled') return
        setStatus('idle')
        setIndex(-1)
      }
      window.speechSynthesis.speak(utterance)
    })
  }

  function pause() {
    if (!supported()) return
    window.speechSynthesis.pause()
    setStatus('paused')
  }

  function resume() {
    if (!supported()) return
    window.speechSynthesis.resume()
    setStatus('playing')
  }

  function stop() {
    stopWikiSpeech()
    setStatus('idle')
    setIndex(-1)
  }

  const groups = chunks.reduce<Chunk[][]>((rows, chunk) => {
    const group = rows[chunk.paragraph] ?? []
    group.push(chunk)
    rows[chunk.paragraph] = group
    return rows
  }, [])

  return (
    <div className="grid gap-3">
      {supported() && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (status === 'playing') pause()
              else if (status === 'paused') resume()
              else play(0)
            }}
            aria-pressed={status === 'playing'}
          >
            {status === 'playing' ? <Pause /> : <Volume2 />}
            {status === 'playing' ? 'Pause' : status === 'paused' ? 'Resume' : 'Listen'}
          </Button>
          {status !== 'idle' && (
            <Button type="button" size="sm" onClick={stop} aria-label="Stop reading">
              <Square />
              Stop
            </Button>
          )}
        </div>
      )}
      {groups.map((group, groupIndex) => (
        <p key={groupIndex} className={groupIndex === 0 ? 'text-body-md font-semibold' : 'text-body-md'}>
          {group.map((chunk) => {
            const chunkIndex = chunks.indexOf(chunk)
            const active = chunkIndex === index
            return (
              <span
                key={`${groupIndex}-${chunkIndex}`}
                className={cn('rounded-sm transition-colors duration-200', active && 'bg-accent-soft')}
              >
                {chunk.text}{' '}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}
