'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Vizualizator PDF care desenează TOATE paginile, una sub alta.
 *
 * De ce nu un <iframe>: pe iPhone, Safari afișează din PDF-ul dintr-un iframe
 * doar prima pagină, fără nicio indicație că mai urmează ceva. Și dacă deschizi
 * fișierul într-o filă nouă dintr-o aplicație instalată pe ecran (PWA), iOS o
 * deschide într-o fereastră fără buton de întoarcere — omul rămâne blocat și
 * trebuie să închidă aplicația. Aici documentul rămâne în aplicație: se derulează
 * tot, iar butonul de închidere e mereu la vedere.
 */
export default function VizualizatorPdf({
  url,
  onEroare,
}: {
  url: string
  onEroare?: () => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [stare, setStare] = useState<'incarca' | 'gata' | 'eroare'>('incarca')
  const [pagini, setPagini] = useState(0)

  useEffect(() => {
    let anulat = false
    const gazda = container.current
    if (!gazda) return
    gazda.innerHTML = ''
    setStare('incarca')
    setPagini(0)

    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

        const doc = await pdfjs.getDocument({ url, withCredentials: true }).promise
        if (anulat) return
        setPagini(doc.numPages)
        setStare('gata')

        // lățimea disponibilă, limitată ca să nu desenăm inutil de mare
        const latime = Math.min(gazda.clientWidth || 800, 1100)
        const dpr = Math.min(window.devicePixelRatio || 1, 2)

        for (let n = 1; n <= doc.numPages; n++) {
          if (anulat) return
          const pagina = await doc.getPage(n)
          const baza = pagina.getViewport({ scale: 1 })
          const scara = latime / baza.width
          const viewport = pagina.getViewport({ scale: scara * dpr })

          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          canvas.style.width = '100%'
          canvas.style.height = 'auto'
          canvas.style.display = 'block'
          canvas.style.marginBottom = '12px'
          canvas.style.borderRadius = '8px'
          canvas.style.background = '#fff'
          canvas.setAttribute('aria-label', `Pagina ${n}`)

          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          gazda.appendChild(canvas)
          await pagina.render({ canvasContext: ctx, viewport }).promise
        }
      } catch {
        if (anulat) return
        setStare('eroare')
        onEroare?.()
      }
    })()

    return () => { anulat = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  return (
    <div className="w-full">
      {stare === 'incarca' && (
        <p className="text-center text-white/70 text-sm py-10">Se încarcă documentul…</p>
      )}
      {stare === 'eroare' && (
        <div className="text-center text-white/80 space-y-3 py-10">
          <p className="text-sm">Nu am putut afișa documentul aici.</p>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block bg-white text-gray-900 text-sm font-medium px-5 py-2.5 rounded-xl"
          >
            Descarcă fișierul →
          </a>
        </div>
      )}
      <div ref={container} className="w-full" />
      {stare === 'gata' && pagini > 1 && (
        <p className="text-center text-white/40 text-xs pb-4">{pagini} pagini</p>
      )}
    </div>
  )
}
