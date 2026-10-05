import { toJpeg, toPng, toSvg } from 'html-to-image'
import { jsPDF } from 'jspdf'
import PptxGenJS from 'pptxgenjs'
import type { PresentationDocument, SlideElement } from './model'

export interface ExportOptions {
  format: 'png' | 'jpg' | 'svg' | 'pdf' | 'pptx'
  nodes: HTMLElement[]
  document: PresentationDocument
  name: string
  quality?: number
}

export async function exportDeck(options: ExportOptions): Promise<void> {
  const { format, nodes, document, name } = options
  if (format === 'pptx') {
    await writePptx(document, name)
    return
  }
  const images: string[] = []
  for (const node of nodes) {
    const pixelRatio = options.quality === 0.6 ? 1 : 2
    if (format === 'svg') {
      const svg = await toSvg(node)
      download(svg, `${name}.svg`)
      return
    }
    images.push(format === 'jpg' ? await toJpeg(node, { quality: options.quality ?? 0.92, pixelRatio }) : await toPng(node, { pixelRatio }))
  }
  if (format === 'pdf') {
    const pdf = new jsPDF({ orientation: document.size.width >= document.size.height ? 'landscape' : 'portrait', unit: 'px', format: [document.size.width, document.size.height] })
    images.forEach((image, index) => {
      if (index > 0) pdf.addPage([document.size.width, document.size.height], document.size.width >= document.size.height ? 'landscape' : 'portrait')
      pdf.addImage(image, 'PNG', 0, 0, document.size.width, document.size.height)
    })
    pdf.save(`${name}.pdf`)
    return
  }
  images.forEach((image, index) => download(image, `${name}-${index + 1}.${format === 'jpg' ? 'jpg' : 'png'}`))
}

function download(href: string, filename: string) {
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.click()
}

async function writePptx(document: PresentationDocument, name: string) {
  const pptx = new PptxGenJS()
  const width = 13.333
  const height = width * (document.size.height / document.size.width)
  pptx.defineLayout({ name: 'DECK', width, height })
  pptx.layout = 'DECK'
  const sx = width / document.size.width
  const sy = height / document.size.height

  for (const slide of document.slides.filter((item) => !item.hidden)) {
    const page = pptx.addSlide()
    if (slide.background.type === 'solid') page.background = { color: slide.background.color.replace('#', '') }
    for (const element of slide.elements.filter((item) => !item.hidden && item.audience !== 'internal')) {
      place(page, element, sx, sy)
    }
  }
  await pptx.writeFile({ fileName: `${name}.pptx` })
}

function place(page: PptxGenJS.Slide, element: SlideElement, sx: number, sy: number) {
  const box = { x: element.x * sx, y: element.y * sy, w: element.width * sx, h: element.height * sy }
  if (element.type === 'image' && element.src) {
    page.addImage({ ...box, data: element.src })
    return
  }
  if (element.type === 'shape') {
    page.addShape('rect', { ...box, fill: { color: (element.fill?.color ?? '#e2e8f0').replace('#', '') } })
  }
  if (element.type === 'table' && element.table) {
    page.addTable(element.table.rows.map((row) => row.map((cell) => ({ text: cell }))), box)
    return
  }
  if (element.type === 'chart' && element.chart) {
    page.addChart('bar', [{ name: element.chart.series[0]?.name ?? 'Series', labels: element.chart.labels, values: element.chart.series[0]?.values ?? [] }], box)
    return
  }
  if (element.content) {
    page.addText(element.content, {
      ...box,
      fontSize: Math.max(8, element.style.fontSize * 0.55),
      color: element.style.color.replace('#', ''),
      fontFace: element.style.fontFamily === 'ui-monospace' ? 'Courier New' : element.style.fontFamily,
      bold: element.style.fontWeight >= 600,
    })
  }
}
