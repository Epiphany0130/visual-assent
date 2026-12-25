import type { Board } from './curation'

function lines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const result: string[] = []
  let line = ''
  for (const character of text) {
    if (line && ctx.measureText(line + character).width > width) {
      result.push(line)
      line = ''
    }
    line += character
  }
  if (line) result.push(line)
  return result
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  return image
}

export async function exportCuration(board: Board): Promise<void> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器无法导出 PNG')
  const photos = await Promise.all(board.matches.map(tile => tile.imageUrl ? loadImage(tile.imageUrl) : null))
  const columns = Math.min(3, board.matches.length)
  const gutter = 24
  const width = 400
  const imageHeight = 260
  canvas.width = columns * (width + gutter) + gutter
  ctx.font = '28px sans-serif'
  const heading = lines(ctx, board.prompt, canvas.width - gutter * 2)
  ctx.font = '18px sans-serif'
  const captions = board.matches.map(tile => lines(ctx,
    tile.difference ? `${tile.note} · 相似图：${tile.difference}` : tile.note, width - 28))
  const header = heading.length * 36 + gutter * 2
  const rowHeights: number[] = []
  captions.forEach((caption, index) => {
    const row = Math.floor(index / columns)
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, imageHeight + caption.length * 24 + 28)
  })
  canvas.height = header + rowHeights.reduce((sum, height) => sum + height + gutter, 0)
  ctx.fillStyle = '#151719'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#ffffff'
  ctx.font = '28px sans-serif'
  heading.forEach((line, index) => ctx.fillText(line, gutter, 46 + index * 36))
  photos.forEach((photo, index) => {
    const x = gutter + (index % columns) * (width + gutter)
    const row = Math.floor(index / columns)
    const y = header + rowHeights.slice(0, row).reduce((sum, height) => sum + height + gutter, 0)
    ctx.fillStyle = '#282b30'
    ctx.fillRect(x, y, width, rowHeights[row] ?? imageHeight)
    if (photo) {
      const scale = Math.min(width / photo.naturalWidth, imageHeight / photo.naturalHeight)
      const w = photo.naturalWidth * scale
      const h = photo.naturalHeight * scale
      ctx.drawImage(photo, x + (width - w) / 2, y + (imageHeight - h) / 2, w, h)
    } else {
      ctx.fillStyle = '#ffffff'
      ctx.font = '18px sans-serif'
      ctx.fillText('图片已不可用', x + 14, y + 32)
    }
    ctx.font = '18px sans-serif'
    ctx.fillStyle = '#ffffff'
    captions[index]?.forEach((line, lineIndex) => ctx.fillText(line, x + 14, y + imageHeight + 24 + lineIndex * 24))
  })
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('未能创建 PNG')
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = '策展看板.png'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
