// Agent messages arrive as Markdown. Scene labels understand only <b> and <i> (PBUiText: "tag <b> and <i> are
// supported"), so the chat shows Markdown as that: bold, italics, headings as bold lines, bullets, numbered lists,
// quotes and code kept as text, links as their words. Everything else is plain text.

type Tag = 'b' | 'i'

/** Text that only looks like a tag would be swallowed by the label: swap its bracket for a look-alike. */
const escapeTags = (s: string): string => s.replace(/<(?=\/?[A-Za-z])/g, '‹')

function inline(s: string): string {
  const code: string[] = []
  let out = s.replace(/`([^`\n]+)`/g, (_, c: string) => `\u0000${code.push(c) - 1}\u0000`)
  out = escapeTags(out)
    .replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w])__([^_\n]+)__(?=[^\w]|$)/g, '$1<b>$2</b>')
    .replace(/(^|[^*\w])\*([^*\n\s][^*\n]*?)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/(^|[^\w])_([^_\n\s][^_\n]*?)_(?=[^\w]|$)/g, '$1<i>$2</i>')
    .replace(/~~([^~\n]+)~~/g, '$1')
  return out.replace(/\u0000(\d+)\u0000/g, (_, i: string) => escapeTags(code[Number(i)]))
}

/** Markdown as label rich text, one output line per paragraph, list item or heading. */
export function richText(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let fence = false
  for (const raw of lines) {
    if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; continue }
    if (fence) { out.push(escapeTags(raw.replace(/\s+$/, ''))); continue }
    const line = raw.replace(/\s+$/, '')
    let m: RegExpMatchArray | null
    if (!line.trim()) out.push('')
    else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) out.push('')
    else if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) continue // a table's divider row
    else if ((m = line.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/))) out.push(`<b>${inline(m[1])}</b>`)
    else if ((m = line.match(/^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/))) out.push(`${indent(m[1])}${m[2] === ' ' ? '☐' : '☑'} ${inline(m[3])}`)
    else if ((m = line.match(/^(\s*)[-*+]\s+(.*)$/))) out.push(`${indent(m[1])}• ${inline(m[2])}`)
    else if ((m = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) out.push(`${indent(m[1])}${m[2]}. ${inline(m[3])}`)
    else if ((m = line.match(/^\s*>\s?(.*)$/))) out.push(`<i>${inline(m[1])}</i>`)
    else if (/^\s*\|.*\|\s*$/.test(line)) out.push(inline(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).join('  ·  ')))
    else {
      // A soft-wrapped paragraph continues the line before it
      const text = inline(line.trim())
      const prev = out.length ? out[out.length - 1] : ''
      if (prev && !/^(\s*(•|☐|☑|\d+\.)\s|<b>.*<\/b>$|<i>.*<\/i>$)/.test(prev) && !/^\s/.test(raw)) out[out.length - 1] = `${prev} ${text}`
      else out.push(text)
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

const indent = (spaces: string): string => '   '.repeat(Math.min(3, Math.floor(spaces.replace(/\t/g, '  ').length / 2)))

const TAG = /<\/?([bi])>/g

/** What a reader sees: the text without its tags. */
export const visible = (rich: string): string => rich.replace(TAG, '')

/**
 * Cut rich text to at most `max` visible characters and `maxLines` lines, at a word where it can, closing any tags
 * left open, with an ellipsis. Text that fits comes back unchanged.
 */
export function cutRich(rich: string, max: number, maxLines = Infinity): string {
  const lines = rich.split('\n')
  const src = lines.length > maxLines ? lines.slice(0, maxLines).join('\n') : rich
  const cutLines = src !== rich
  if (!cutLines && visible(src).length <= max) return src
  // Walk to the cut point counting only visible characters
  const open: Tag[] = []
  let seen = 0
  let i = 0
  let lastSpace = -1
  let stackAtSpace: Tag[] = []
  const limit = Math.min(max - 1, visible(src).length)
  while (i < src.length && seen < limit) {
    const tag = /^<(\/?)([bi])>/.exec(src.slice(i))
    if (tag) {
      if (tag[1]) open.pop(); else open.push(tag[2] as Tag)
      i += tag[0].length
      continue
    }
    if (/\s/.test(src[i])) { lastSpace = i; stackAtSpace = [...open] }
    seen++
    i++
  }
  const atWord = visible(src).length > limit && lastSpace > 0 && seen - visibleLen(src.slice(0, lastSpace)) < max * 0.5
  let head = atWord ? src.slice(0, lastSpace) : src.slice(0, i)
  const stack = atWord ? stackAtSpace : open
  head = head.replace(/[\s,;:.\-–—]+$/, '')
  return `${head}…${[...stack].reverse().map((t) => `</${t}>`).join('')}`
}

const visibleLen = (s: string): number => visible(s).length
