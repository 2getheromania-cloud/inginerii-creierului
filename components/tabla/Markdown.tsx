import { Fragment, type ReactNode } from 'react'

// Markdown minimal, ca în descrierile Trello: titluri, liste, bold, italic,
// cod, linkuri. Construiește elemente React — nu injectează HTML.

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>()]+|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g

function inline(text: string, k: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of Array.from(text.matchAll(INLINE))) {
    const t = m[0]
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const key = `${k}-${i++}`
    if (t.startsWith('**') || t.startsWith('__')) out.push(<strong key={key}>{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) out.push(<code key={key} className="px-1 rounded bg-gray-100 text-[0.9em]">{t.slice(1, -1)}</code>)
    else if (t.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\((.+)\)$/.exec(t)!
      out.push(<a key={key} href={mm[2]} target="_blank" rel="noreferrer" className="text-sky-700 underline break-all">{mm[1]}</a>)
    } else if (t.startsWith('http')) {
      const curat = t.replace(/[.,;:!?]+$/, '')
      out.push(<a key={key} href={curat} target="_blank" rel="noreferrer" className="text-sky-700 underline break-all">{curat}</a>)
      if (curat.length < t.length) out.push(t.slice(curat.length))
    } else out.push(<em key={key}>{t.slice(1, -1)}</em>)
    last = at + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export default function Markdown({ text }: { text: string }) {
  const linii = text.replace(/\r\n/g, '\n').split('\n')
  const blocuri: ReactNode[] = []
  let lista: { ord: boolean; items: string[] } | null = null
  let para: string[] = []

  const golesteLista = () => {
    if (!lista) return
    const k = `l${blocuri.length}`
    const items = lista.items.map((it, j) => <li key={j}>{inline(it, `${k}-${j}`)}</li>)
    blocuri.push(lista.ord
      ? <ol key={k} className="list-decimal pl-5 space-y-0.5">{items}</ol>
      : <ul key={k} className="list-disc pl-5 space-y-0.5">{items}</ul>)
    lista = null
  }
  const golestePara = () => {
    if (!para.length) return
    const k = `p${blocuri.length}`
    blocuri.push(<p key={k}>{para.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l, `${k}-${j}`)}</Fragment>)}</p>)
    para = []
  }

  for (const brut of linii) {
    const l = brut.trimEnd()
    const h = /^(#{1,6})\s+(.*)$/.exec(l)
    const ul = /^\s*[-*+•]\s+(.*)$/.exec(l)
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(l)
    if (!l.trim()) { golesteLista(); golestePara(); continue }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { golesteLista(); golestePara(); blocuri.push(<hr key={`h${blocuri.length}`} className="my-2" />); continue }
    if (h) {
      golesteLista(); golestePara()
      const cls = h[1].length <= 2 ? 'text-base font-bold' : 'text-sm font-bold'
      blocuri.push(<p key={`t${blocuri.length}`} className={cls}>{inline(h[2].replace(/\*\*/g, ''), `t${blocuri.length}`)}</p>)
      continue
    }
    if (ul || ol) {
      golestePara()
      const ord = !!ol
      if (lista && lista.ord !== ord) golesteLista()
      if (!lista) lista = { ord, items: [] }
      lista.items.push((ul ?? ol)![1])
      continue
    }
    golesteLista()
    para.push(l)
  }
  golesteLista(); golestePara()
  return <div className="space-y-2 text-sm text-gray-800 leading-relaxed break-words">{blocuri}</div>
}
