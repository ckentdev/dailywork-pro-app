/** Renders a small markdown subset after escaping HTML, so page bodies cannot inject markup. */
export function Markdown({ source }: { source: string }) {
  return (
    <div
      className="space-y-2 text-sm leading-relaxed [&_a]:underline [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-medium [&_li>ul]:mt-1 [&_li>ol]:mt-1 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-slate-100 [&_pre]:p-2 [&_ul]:list-disc [&_ul]:space-y-0.5 [&_ul]:pl-5 dark:[&_code]:bg-slate-800 dark:[&_pre]:bg-slate-800"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(source) }}
    />
  )
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inline(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
}

function listMarker(line: string): { indent: number; ordered: boolean; text: string } | null {
  const match = /^(\s*)(?:(\d+)\.|[-*])\s+(.+)$/.exec(line)
  if (!match) return null
  return { indent: match[1].length, ordered: Boolean(match[2]), text: match[3] }
}

function renderList(lines: string[]): string {
  type Item = { ordered: boolean; text: string; children: Item[] }
  const root: Item[] = []
  const stack: { indent: number; items: Item[] }[] = [{ indent: -1, items: root }]

  for (const line of lines) {
    const marker = listMarker(line)
    if (!marker) continue
    while (stack.length > 1 && marker.indent <= stack[stack.length - 1].indent) stack.pop()
    const item: Item = { ordered: marker.ordered, text: marker.text, children: [] }
    stack[stack.length - 1].items.push(item)
    stack.push({ indent: marker.indent, items: item.children })
  }

  const html = (items: Item[]): string => {
    if (items.length === 0) return ''
    const tag = items[0].ordered ? 'ol' : 'ul'
    return `<${tag}>${items.map((item) => `<li>${inline(item.text)}${html(item.children)}</li>`).join('')}</${tag}>`
  }

  return html(root)
}

function renderMarkdown(source: string): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const html: string[] = []
  let index = 0

  while (index < lines.length) {
    if (lines[index].trim() === '') {
      index += 1
      continue
    }

    if (lines[index].startsWith('```')) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !lines[index].startsWith('```')) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }

    if (listMarker(lines[index])) {
      const items: string[] = []
      while (index < lines.length) {
        if (lines[index].trim() === '') {
          let look = index + 1
          while (look < lines.length && lines[look].trim() === '') look += 1
          if (!listMarker(lines[look] ?? '')) break
          index = look
          continue
        }
        if (!listMarker(lines[index])) break
        items.push(lines[index])
        index += 1
      }
      html.push(renderList(items))
      continue
    }

    const heading = /^(#{1,3}) (.+)$/.exec(lines[index])
    if (heading) {
      const level = heading[1].length
      html.push(`<h${level}>${inline(heading[2] ?? '')}</h${level}>`)
      index += 1
      continue
    }

    const paragraph: string[] = []
    while (
      index < lines.length
      && lines[index].trim() !== ''
      && !lines[index].startsWith('```')
      && !listMarker(lines[index])
      && !/^(#{1,3}) /.test(lines[index])
    ) {
      paragraph.push(lines[index])
      index += 1
    }
    if (paragraph.length > 0) html.push(`<p>${paragraph.map(inline).join('<br />')}</p>`)
  }

  return html.join('')
}
