'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface Rezultat {
  id: string
  name: string
  mimeType: string
  modifiedTime: string | null
  size: number | null
  section: string | null
  viewable: boolean
}

function iconFor(mime: string): string {
  if (mime.startsWith('image/')) return '🖼️'
  if (mime.startsWith('video/')) return '🎬'
  if (mime.startsWith('audio/')) return '🎧'
  if (mime === 'application/pdf') return '📕'
  if (mime.includes('spreadsheet') || mime.includes('excel')) return '📊'
  if (mime.includes('presentation')) return '📽️'
  if (mime.includes('document') || mime.startsWith('text/')) return '📄'
  return '📎'
}

function marime(bytes: number | null): string {
  if (!bytes) return ''
  const mb = bytes / 1024 / 1024
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export default function CautareResurse() {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const [rezultate, setRezultate] = useState<Rezultat[]>([])
  const [incarca, setIncarca] = useState(false)
  const [eroare, setEroare] = useState<string | null>(null)
  const [deschis, setDeschis] = useState<Rezultat | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Cmd/Ctrl+K de oriunde din pagină.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
      if (e.key === 'Escape') {
        if (deschis) setDeschis(null)
        else setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deschis])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30)
  }, [open])

  const cauta = useCallback(async (q: string) => {
    abortRef.current?.abort()
    if (q.trim().length < 2) {
      setRezultate([]); setEroare(null); setIncarca(false)
      return
    }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setIncarca(true); setEroare(null)
    try {
      const res = await fetch(`/api/resurse/cauta?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
      const json = await res.json()
      if (!res.ok) {
        setEroare(json.error ?? 'Căutarea a eșuat.')
        setRezultate([])
      } else {
        setRezultate(json.results ?? [])
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setEroare('Căutarea a eșuat. Încearcă din nou.')
    } finally {
      if (!ctrl.signal.aborted) setIncarca(false)
    }
  }, [])

  // Debounce: nu lovim Drive la fiecare tastă.
  useEffect(() => {
    const t = setTimeout(() => cauta(term), 350)
    return () => clearTimeout(t)
  }, [term, cauta])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-gray-500 hover:border-brand-300 hover:shadow-sm transition"
      >
        <span className="text-lg" aria-hidden>🔎</span>
        <span className="flex-1 text-sm">Caută în toate resursele programului…</span>
        <kbd className="hidden sm:inline text-[11px] text-gray-400 border border-gray-200 rounded px-1.5 py-0.5">⌘K</kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-start justify-center p-4 sm:p-8"
          onMouseDown={e => { if (e.target === e.currentTarget) setOpen(false) }}
          role="dialog"
          aria-modal="true"
          aria-label="Căutare în resurse"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl overflow-hidden mt-4 sm:mt-12 flex flex-col max-h-[80vh]">
            <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
              <span className="text-lg" aria-hidden>🔎</span>
              <input
                ref={inputRef}
                value={term}
                onChange={e => setTerm(e.target.value)}
                placeholder="Scrie un cuvânt: somn, seleniu, mic dejun…"
                className="flex-1 outline-none text-[15px] placeholder:text-gray-400"
              />
              {incarca && <span className="text-xs text-gray-400">caut…</span>}
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-xl leading-none px-1"
                aria-label="Închide"
              >×</button>
            </div>

            <div className="overflow-y-auto">
              {eroare && (
                <p className="px-4 py-6 text-sm text-red-600">{eroare}</p>
              )}

              {!eroare && term.trim().length < 2 && (
                <p className="px-4 py-6 text-sm text-gray-500">
                  Caută după numele fișierului sau după text din interiorul lui.
                  Vezi numai resursele programului tău.
                </p>
              )}

              {!eroare && term.trim().length >= 2 && !incarca && rezultate.length === 0 && (
                <p className="px-4 py-6 text-sm text-gray-500">
                  Nimic pentru „{term}&rdquo;. Încearcă un cuvânt mai scurt.
                </p>
              )}

              <ul>
                {rezultate.map(r => (
                  <li key={r.id}>
                    <a
                      href={`/api/resurse/fisier/${r.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => {
                        // Pe ecran lat deschidem vizualizatorul din pagină. Pe telefon lăsăm
                        // browserul: iOS afișează doar prima pagină a unui PDF pus în iframe.
                        if (window.innerWidth >= 768 && r.viewable) {
                          e.preventDefault()
                          setDeschis(r)
                        }
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-50 flex items-start gap-3"
                    >
                      <span className="text-lg mt-0.5" aria-hidden>{iconFor(r.mimeType)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-800 truncate">{r.name}</span>
                        <span className="block text-xs text-gray-500 mt-0.5">
                          {[r.section, marime(r.size)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {deschis && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 flex flex-col"
          onMouseDown={e => { if (e.target === e.currentTarget) setDeschis(null) }}
        >
          <div className="flex items-center gap-3 px-4 py-3 text-white">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{deschis.name}</span>
            <a
              href={`/api/resurse/fisier/${deschis.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs underline underline-offset-2 hover:text-brand-200"
            >Deschide în filă nouă</a>
            <a
              href={`/api/resurse/fisier/${deschis.id}?descarca=1`}
              className="text-xs underline underline-offset-2 hover:text-brand-200"
            >Descarcă</a>
            <button
              onClick={() => setDeschis(null)}
              className="text-2xl leading-none px-2 hover:text-gray-300"
              aria-label="Închide"
            >×</button>
          </div>
          <div className="flex-1 bg-white m-2 sm:m-4 mt-0 rounded-xl overflow-hidden">
            {deschis.viewable ? (
              <iframe
                src={`/api/resurse/fisier/${deschis.id}`}
                title={deschis.name}
                className="w-full h-full border-0"
              />
            ) : (
              <div className={cn('h-full flex flex-col items-center justify-center gap-3 text-center p-8')}>
                <span className="text-4xl" aria-hidden>{iconFor(deschis.mimeType)}</span>
                <p className="text-sm text-gray-600">
                  Formatul ăsta nu se poate vedea în pagină.
                </p>
                <a
                  href={`/api/resurse/fisier/${deschis.id}?descarca=1`}
                  className="btn-primary text-sm"
                >Descarcă fișierul</a>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
