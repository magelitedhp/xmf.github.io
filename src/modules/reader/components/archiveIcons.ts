export interface ArchiveStroke { d: string; fill?: boolean; opacity?: number; width?: number; transform?: string }
const path = (d: string, options: Omit<ArchiveStroke, 'd'> = {}): ArchiveStroke => ({ d, ...options })
const rect = (x: number, y: number, w: number, h: number, options: Omit<ArchiveStroke, 'd'> = {}) => path(`M${x} ${y}h${w}v${h}h${-w}Z`, options)
const mark = (x: number, y: number, size: number, angle = 0) => rect(x, y, size, size, { fill: true, transform: angle ? `rotate(${angle} ${x + size / 2} ${y + size / 2})` : undefined })
function card(x: number, y: number, w: number, h: number, fold: number, shade: number): ArchiveStroke[] {
  const f = Math.min(fold, Math.min(w, h) * .48)
  const d = `M${x} ${y}H${x + w - f}L${x + w} ${y + f}V${y + h}H${x}Z`
  return [path(d, { fill: true, opacity: shade }), path(d), path(`M${x + w - f} ${y}V${y + f}H${x + w}`, { opacity: .7 })]
}
function arc(x: number, y: number, radius: number, start: number, sweep: number) {
  let d = `M${x + radius * Math.cos(start)} ${y + radius * Math.sin(start)}`
  const n = Math.ceil(Math.abs(sweep) / (Math.PI / 4)), step = sweep / n
  for (let i = 0; i < n; i++) {
    const a = start + step * i, b = a + step, k = 4 / 3 * Math.tan(step / 4)
    d += `C${x + radius * (Math.cos(a) - k * Math.sin(a))} ${y + radius * (Math.sin(a) + k * Math.cos(a))} ${x + radius * (Math.cos(b) + k * Math.sin(b))} ${y + radius * (Math.sin(b) - k * Math.cos(b))} ${x + radius * Math.cos(b)} ${y + radius * Math.sin(b)}`
  }
  return path(d)
}
const book = 'M3.1 6Q7.5 4.1 12 7Q16 4.3 20.9 6L20.3 18.6Q16.1 17.8 12 20Q7.9 17.8 3.7 18.6Z'
const folder = 'M3 8.4H8L10.4 10H21.5L19.7 20.2H4.4Z'
const moon = 'M17.8 15.2C10.1 17.2 7 10.2 9.5 3.6C3.5 5.4 2.6 13 6.4 17.5C10.4 21.8 17 21.1 20 15Q18.8 15.8 17.8 15.2Z'
const forward = [path('M8.4 5.6L15.4 12 8.4 18.4'), mark(5.4, 11.4, 1.25)]
export const archiveIcons: Record<string, ArchiveStroke[]> = {
  discover: [...card(3.6, 3.1, 16.8, 17.8, 3.6, .09), path('M15.9 7.8L13.6 13.6 7.5 16.7 10.5 10.5Z'), path('M15.9 7.8L13.6 13.6 10.5 10.5Z', { fill: true, opacity: .65 }), mark(6.6, 17.8, 1.15)],
  shelf: [path('M2.5 19.6V21H21.5'), ...card(3.6, 6, 4.8, 13.6, 1.5, .19), mark(5.2, 9, 1.3), ...card(10, 3.9, 4.5, 15.7, 1.5, .09), path('M11.6 7H12.8'), ...card(17.1, 6.2, 4.1, 13.4, 1.3, .08).map(p => ({ ...p, transform: `rotate(${- .12 * 180 / Math.PI} 19 20)` }))],
  book: [path(book, { fill: true, opacity: .06 }), path(book), path('M3.5 21L8.1 20.3 12 21.5 15.9 20.3 20.5 21', { opacity: .5 }), path('M12 7V20M12 7Q16.6 2.3 19.6 4.7L19.5 16.9Q15 16.6 12 20M5.7 9.5L8.8 10.1')],
  folder: [...card(6, 4.6, 12.6, 13.3, 2.8, .12), path(folder, { fill: true, opacity: .11 }), path(folder), mark(6.2, 16.7, 1.5), path('M9.2 17.4H12.5')],
  next: forward,
  back: forward.map(p => ({ ...p, transform: 'rotate(180 12 12)' })),
  down: forward.map(p => ({ ...p, transform: 'rotate(90 12 12)' })),
  close: [path('M6.6 6.6L17.4 17.4M17.4 6.6L6.6 17.4')],
  more: [mark(4.3, 11, 1.8), mark(11, 11, 1.8, 45), mark(17.7, 11, 1.8)],
  list: [0, 1, 2].flatMap(i => [mark(3.4, 5.3 + i * 6.5, 1.8), path(`M8.2 ${6.2 + i * 6.5}H${i === 1 ? 17 : 20.3}`)]),
  type: [path('M3.4 7.5L4 4.8H16.2L16.8 7.5'), path('M10.1 5V19.8', { width: 1.35 }), path('M6.6 20H14.1M17.6 12H21M17.6 16H20.2'), mark(17.6, 19.2, 1.3)],
  settings: [0, 1, 2].flatMap(i => { const x = 5.5 + 6.5 * i, y = [8, 15, 7][i]; return [path(`M${x} 3V${y - 2.1}M${x} ${y + 2.1}V21`), path(`M${x - 2.1} ${y - 1.6}H${x + .9}L${x + 2.1} ${y - .4}V${y + 1.6}H${x - 2.1}Z`)] }),
  search: [arc(10.3, 10.3, 6.5, -.65, Math.PI * 1.83), mark(13.8, 4.1, 1.3, 45), path('M14.8 16L16 14.8 21 19.8 19.8 21Z', { fill: true })],
  filter: [0, 1, 2].flatMap(i => { const y = 5.5 + i * 6.5, x = [8, 16, 10][i]; return [path(`M3.5 ${y}H${x - 2.5}M${x + 2.5} ${y}H20.5`, { width: .82 }), rect(x - 1.3, y - 2, 2.6, 4, { fill: true })] }),
  grid: [rect(4, 4, 6, 6, { fill: true, opacity: .14 }), ...[0, 1, 2, 3].map(i => rect(4 + i % 2 * 10, 4 + Math.floor(i / 2) * 10, 6, 6))],
  plus: [path('M5.6 12H18.4'), path('M12 5.6V18.4', { width: 1.13 })],
  download: [path('M3.5 16.8V18.9L5.5 20.7H20.5V16.8M12 3.2V14.5M7.5 10L12 14.5 16.5 10')],
  moon: [path(moon, { fill: true, opacity: .13 }), path(moon), path('M17.5 4.5Q17.77 6.03 19.3 6.3Q17.77 6.57 17.5 8.1Q17.23 6.57 15.7 6.3Q17.23 6.03 17.5 4.5Z')],
  sun: [arc(12, 12, 3.8, 0, Math.PI * 2), path('M12 8.2C6.9 8.2 6.9 15.8 12 15.8Z', { fill: true, opacity: .22 }), ...Array.from({ length: 8 }, (_, i) => { const t = i * Math.PI / 4; return path(`M${12 + 6.7 * Math.cos(t)} ${12 + 6.7 * Math.sin(t)}L${12 + 9.2 * Math.cos(t)} ${12 + 9.2 * Math.sin(t)}`) })],
  check: [path('M4.4 12.5L9.4 17.4 20.2 6.3'), mark(18.9, 5.8, 1.2, 45)],
  // H5-specific website exit and chrome visibility controls.
  home: [path('M3 10L12 3 21 10M5 9V21H10V14H14V21H19V9')],
  expand: [path('M8 3H3V8M16 3H21V8M3 16V21H8M21 16V21H16')],
}
