import hljs from 'highlight.js/lib/core'
import css from 'highlight.js/lib/languages/css'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import php from 'highlight.js/lib/languages/php'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import 'highlight.js/styles/atom-one-dark.min.css'
import { useMemo, useState } from 'react'
import { Markdown } from '@/components/markdown/Markdown'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/utils'

hljs.registerLanguage('php', php)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('css', css)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('json', json)
hljs.registerLanguage('python', python)
hljs.registerLanguage('sql', sql)

const LANG: Record<string, string> = {
  php: 'php', js: 'javascript', ts: 'typescript', css: 'css', scss: 'css', html: 'xml',
  xml: 'xml', json: 'json', py: 'python', sql: 'sql', java: 'java', c: 'c', cpp: 'cpp', cs: 'csharp',
}

export function FilePreview({
  name,
  extension,
  kind,
  size,
  text,
  mediaUrl,
}: {
  name: string
  extension: string | null
  kind: string
  size: number
  text: string | null
  mediaUrl: string | null
}) {
  const [query, setQuery] = useState('')
  const ext = (extension ?? '').toLowerCase()

  const highlighted = useMemo(() => {
    if (text === null || !['code', 'document'].includes(kind) || ['md', 'csv', 'txt'].includes(ext)) return null
    const language = LANG[ext]
    if (language && hljs.getLanguage(language)) return hljs.highlight(text, { language }).value
    return null
  }, [text, kind, ext])

  if (kind === 'image' && mediaUrl) {
    return <img src={mediaUrl} alt={name} className="max-h-[70vh] max-w-full rounded border border-slate-200 object-contain dark:border-slate-800" />
  }

  if (ext === 'pdf' && mediaUrl) {
    return <iframe title={name} src={mediaUrl} className="h-[70vh] w-full rounded border border-slate-200 dark:border-slate-800" />
  }

  if (kind === 'video' && mediaUrl) {
    return <video src={mediaUrl} controls className="max-h-[70vh] w-full rounded bg-black" />
  }

  if (ext === 'md' && text !== null) return <Markdown source={text} />

  if (ext === 'json' && text !== null) {
    let pretty = text
    try { pretty = JSON.stringify(JSON.parse(text), null, 2) } catch { /* keep raw */ }
    return <CodeBlock name={name} code={pretty} html={hljs.highlight(pretty, { language: 'json' }).value} query={query} onQuery={setQuery} />
  }

  if (ext === 'csv' && text !== null) {
    const rows = text.split(/\r?\n/).filter(Boolean).slice(0, 50).map((row) => row.split(','))
    return (
      <div className="overflow-auto rounded border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-slate-100 dark:border-slate-800">
                {row.map((cell, cellIndex) => <td key={cellIndex} className="px-2 py-1">{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (highlighted && text !== null) {
    return <CodeBlock name={name} code={text} html={highlighted} query={query} onQuery={setQuery} />
  }

  if (text !== null) {
    return <pre className="overflow-auto rounded border border-slate-200 bg-slate-50 p-3 text-xs whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-900">{text}</pre>
  }

  return (
    <div className="rounded border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700">
      <p className="font-medium text-slate-800 dark:text-slate-100">{name}</p>
      <p className="mt-1">{(extension ?? 'file').toUpperCase()} · {formatBytes(size)}</p>
      <p className="mt-2">Preview is not available for this file. Download it to open it locally.</p>
    </div>
  )
}

function CodeBlock({ name, code, html, query, onQuery }: { name: string; code: string; html: string; query: string; onQuery: (value: string) => void }) {
  const lines = code.split('\n')
  const copy = async () => { await navigator.clipboard.writeText(code) }

  return (
    <div className="overflow-hidden rounded border border-slate-800 bg-slate-950 text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2 text-xs">
        <span className="font-medium">{name}</span>
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search in file" className="ml-auto h-7 rounded border border-slate-700 bg-slate-900 px-2" />
        <Button size="xs" variant="ghost" onClick={() => void copy()}>Copy</Button>
      </div>
      <div className="max-h-[60vh] overflow-auto p-3 font-mono text-xs leading-5">
        {lines.map((line, index) => {
          const hit = query && line.toLowerCase().includes(query.toLowerCase())
          return (
            <div key={index} className={hit ? 'bg-amber-500/20' : undefined}>
              <span className="mr-3 inline-block w-8 text-right text-slate-500">{index + 1}</span>
              <span dangerouslySetInnerHTML={{ __html: html.split('\n')[index] ?? '' }} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
