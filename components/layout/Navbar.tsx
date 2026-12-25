'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { Profile } from '@/lib/types'
import { areAccesLaCarte } from '@/lib/books'
import { areAccesLaAtelier } from '@/lib/atelier/acces'

const CURSANT_NAV = [
  { href: '/dashboard',  label: 'Dashboard' },
  { href: '/curs',       label: 'Cursul' },
  { href: '/chat',       label: 'Comunitate' },
  { href: '/mesaje',     label: 'Mesaje' },
  { href: '/intalniri',  label: 'Întâlniri' },
  { href: '/atelier',    label: 'Atelierul de luni' },
  { href: '/biblioteca', label: 'Bibliotecă' },
  { href: '/documente',  label: 'Documente' },
  { href: '/istoric',    label: 'Istoric' },
  { href: '/progres',    label: 'Progres' },
  { href: '/resurse',    label: 'Resurse' },
  { href: '/profil',     label: 'Profil' },
]

const ADMIN_NAV = [
  { href: '/admin',              label: 'Cursanți' },
  { href: '/admin/tabla',        label: 'Tabla' },
  { href: '/admin/verificari',   label: 'Verificări' },
  { href: '/admin/cercetare',    label: 'Cercetare' },
  { href: '/admin/traseu',       label: 'Traseu' },
  { href: '/admin/plan-actiune', label: 'Plan acțiune' },
  { href: '/curs',               label: 'Cursul' },
  { href: '/chat',               label: 'Comunitate' },
  { href: '/mesaje',             label: 'Mesaje' },
  { href: '/intalniri',          label: 'Întâlniri' },
  { href: '/atelier',            label: 'Atelierul de luni' },
  { href: '/biblioteca',         label: 'Bibliotecă' },
  { href: '/documente',          label: 'Documente' },
  { href: '/resurse',            label: 'Resurse' },
  { href: '/progres',            label: 'Progres' },
  { href: '/admin/notificari',   label: 'Notificări' },
  { href: '/admin/rapoarte',     label: 'Rapoarte' },
  { href: '/admin/setari',       label: 'Setări' },
]

// Meniul ajunsese la cincisprezece file și se întindea peste tot ecranul.
// Filele se strâng acum în câteva grupuri, după lucrul pe care îl faci:
// un grup se deschide la clic, sub bară. Cheia e eticheta filei, pentru că
// unele apar sau dispar în funcție de cont (Cartea, Somnul, Atelierul).
const GRUPURI: { titlu: string; file: string[] }[] = [
  { titlu: 'Clienți',      file: ['Tabla', 'Verificări', 'Cercetare', 'Traseu', 'Plan acțiune'] },
  { titlu: 'Program',      file: ['Cursul', 'Cele 7 Etape', 'Resetarea Somnului', 'Atelierul de luni', 'Cartea'] },
  { titlu: 'Comunicare',   file: ['Comunitate', 'Mesaje', 'Întâlniri'] },
  { titlu: 'Materiale',    file: ['Bibliotecă', 'Documente', 'Resurse'] },
  { titlu: 'Al meu',       file: ['Istoric', 'Progres', 'Profil'] },
  { titlu: 'Administrare', file: ['Notificări', 'Rapoarte', 'Setări'] },
]

const PAGINA_VANZARE_7_ETAPE = 'https://ingineriicreierului.ro/cele-7-etape/'
// Tab-ul „Cartea" deschide PDF-ul cărții „Corpul nu citește Facebook", în tab
// nou, prin ruta /cartea (verifică sesiunea, apoi dă un link semnat).
const PAGINA_CARTII = 'https://app.ingineriicreierului.ro/cartea'

interface ToastItem {
  id: string
  title: string
  body?: string
  href: string
}

interface UnreadData {
  privateCount: number
  communityCount: number
  latestPrivate: {
    messageId: string
    senderName: string
    preview: string
    conversationId: string
  } | null
  latestCommunity: {
    messageId: string
    isAdmin: boolean
    isAnnouncement: boolean
    preview: string
  } | null
}

function ToastBubble({
  t,
  onDismiss,
  onGo,
}: {
  t: ToastItem
  onDismiss: () => void
  onGo: () => void
}) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div
      className={cn(
        'pointer-events-auto flex items-start gap-3 bg-white shadow-lg border border-gray-100',
        'rounded-2xl px-4 py-3 w-64 sm:w-72 transition-all duration-300 ease-out',
        visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-6',
      )}
    >
      <div className="flex-1 min-w-0 cursor-pointer" onClick={onGo}>
        <p className="text-sm font-semibold text-gray-900 truncate">{t.title}</p>
        {t.body && (
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.body}</p>
        )}
      </div>
      <button
        onClick={onDismiss}
        className="flex-shrink-0 text-gray-300 hover:text-gray-500 transition-colors mt-0.5"
        aria-label="Închide notificarea"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}

export default function Navbar({ profile }: { profile: Profile }) {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()
  const isAdmin  = profile.role === 'admin'

  // Tab-ul „Cele 7 Etape" e vizibil tuturor. Adminul și cursanții cu înscriere
  // activă intră în platformă; ceilalți ajung pe pagina de vânzare a programului.
  const [are7Etape, setAre7Etape] = useState(false)
  useEffect(() => {
    if (isAdmin) return
    supabase
      .from('enrollments')
      .select('id, programs!inner(slug)')
      .eq('programs.slug', 'cele-7-etape')
      .eq('status', 'active')
      .limit(1)
      .then(({ data }) => setAre7Etape(!!data && data.length > 0), () => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin])

  // „Resetarea Somnului" apare doar celor înscriși la program (și adminului,
  // dacă are o înscriere de test).
  const [areSomn, setAreSomn] = useState(false)
  useEffect(() => {
    supabase
      .from('enrollments')
      .select('id, programs!inner(slug)')
      .eq('programs.slug', 'resetarea-somnului')
      .eq('status', 'active')
      .limit(1)
      .then(({ data }) => setAreSomn(!!data && data.length > 0), () => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const tabSomn = areSomn ? [{ href: '/resetarea-somnului', label: 'Resetarea Somnului' }] : []

  const tab7Etape = {
    href: isAdmin || are7Etape ? '/cele-7-etape' : PAGINA_VANZARE_7_ETAPE,
    label: 'Cele 7 Etape',
  }
  // „Atelierul de luni" apare adminilor și conturilor din lib/atelier/acces.ts.
  const baza = (isAdmin ? ADMIN_NAV : CURSANT_NAV).filter(
    item => item.href !== '/atelier' || areAccesLaAtelier(profile.email, profile.role)
  )
  // „Cartea" apare doar conturilor din lista din lib/books.ts.
  const tabCarte = areAccesLaCarte(profile.id) ? [{ href: PAGINA_CARTII, label: 'Cartea' }] : []
  const nav  = baza.flatMap(item =>
    item.href === '/curs' ? [item, tab7Etape, ...tabSomn, ...tabCarte] : [item]
  )

  // Ce rămâne mereu la vedere: pentru echipă lista de cursanți, pentru
  // cursant tabloul lui și cursul — acolo se duc de zeci de ori pe zi.
  const fileDeSus = isAdmin ? ['Cursanți'] : ['Dashboard', 'Cursul']
  const deSus = nav.filter(f => fileDeSus.includes(f.label))
  const grupuri = GRUPURI
    .map(g => ({
      titlu: g.titlu,
      file: nav.filter(f => !fileDeSus.includes(f.label) && g.file.includes(f.label)),
    }))
    .filter(g => g.file.length > 0)
  // Orice filă nouă, neîncadrată încă, rămâne la vedere — mai bine o filă
  // în plus decât una pierdută.
  const neincadrate = nav.filter(
    f => !fileDeSus.includes(f.label) && !GRUPURI.some(g => g.file.includes(f.label))
  )

  const [grupDeschis, setGrupDeschis] = useState<string | null>(null)
  const meniuRef = useRef<HTMLDivElement>(null)

  const [unreadPrivate, setUnreadPrivate]     = useState(0)
  const [unreadCommunity, setUnreadCommunity] = useState(0)
  const [unreadDocs, setUnreadDocs]           = useState(0)

  const [toasts, setToasts]                   = useState<ToastItem[]>([])
  const [notifPerm, setNotifPerm]             = useState<NotificationPermission | null>(null)
  const [needsPushSub, setNeedsPushSub]       = useState(false)
  const [pushError, setPushError]             = useState<string | null>(null)

  const badgePentru = (href: string) =>
    href === '/mesaje' ? unreadPrivate
    : href === '/chat' ? unreadCommunity
    : href === '/documente' ? unreadDocs
    : 0

  const esteActiv = (href: string) =>
    pathname === href ||
    (href !== '/admin' && href !== '/dashboard' && !href.startsWith('http') && pathname.startsWith(href))

  // Grupul deschis se închide când schimbi pagina sau dai clic în altă parte.
  useEffect(() => { setGrupDeschis(null) }, [pathname])
  useEffect(() => {
    if (!grupDeschis) return
    const peClic = (e: MouseEvent) => {
      if (meniuRef.current && !meniuRef.current.contains(e.target as Node)) setGrupDeschis(null)
    }
    const peEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') setGrupDeschis(null) }
    document.addEventListener('mousedown', peClic)
    document.addEventListener('keydown', peEscape)
    return () => {
      document.removeEventListener('mousedown', peClic)
      document.removeEventListener('keydown', peEscape)
    }
  }, [grupDeschis])

  useEffect(() => {
    if (typeof Notification !== 'undefined') setNotifPerm(Notification.permission)
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    ) {
      navigator.serviceWorker.ready
        .then(async reg => {
          const existing = await reg.pushManager.getSubscription()
          if (existing) {
            // Check if this endpoint is still in DB (gets deleted when push returns 410)
            const checkRes = await fetch(
              `/api/push/check?endpoint=${encodeURIComponent(existing.endpoint)}`
            ).catch(() => null)
            const { found } = (await checkRes?.json().catch(() => ({}))) as { found?: boolean }
            if (found) {
              // Still valid — re-save to keep fresh (handles server restarts, DB resets)
              await fetch('/api/push/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(existing.toJSON()),
              }).catch(() => {})
            } else {
              // Deleted from DB (expired 410) — prompt re-subscribe
              setNeedsPushSub(true)
            }
          } else {
            setNeedsPushSub(true)
          }
        })
        .catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stateRef = useRef({
    pathname,
    lastToastedPrivateId:   null as string | null,
    lastToastedCommunityId: null as string | null,
  })
  useEffect(() => { stateRef.current.pathname = pathname }, [pathname])

  const addToast = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now().toString()
    setToasts(prev => [...prev.slice(-2), { ...t, id }])
    setTimeout(() => setToasts(prev => prev.filter(x => x.id !== id)), 4500)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(x => x.id !== id))
  }, [])

  const fetchCounts = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/unread-counts')
      if (!res.ok) return
      const data: UnreadData = await res.json()
      const { pathname: path, lastToastedPrivateId, lastToastedCommunityId } = stateRef.current

      if (
        data.latestPrivate &&
        data.latestPrivate.messageId !== lastToastedPrivateId &&
        data.privateCount > 0 &&
        !path.startsWith('/mesaje')
      ) {
        const { senderName, preview, messageId } = data.latestPrivate
        addToast({ title: senderName, body: preview || undefined, href: '/mesaje' })
        stateRef.current.lastToastedPrivateId = messageId
        browserNotify(senderName, preview || 'Mesaj nou', messageId)
      }

      if (
        data.latestCommunity &&
        data.latestCommunity.messageId !== lastToastedCommunityId &&
        data.communityCount > 0 &&
        !path.startsWith('/chat')
      ) {
        const { messageId, isAdmin: fromAdmin, isAnnouncement, preview } = data.latestCommunity
        addToast({
          title: 'Mesaj nou în Comunitate',
          body: (fromAdmin || isAnnouncement) ? preview || undefined : undefined,
          href: '/chat',
        })
        stateRef.current.lastToastedCommunityId = messageId
        if (fromAdmin || isAnnouncement) {
          browserNotify('Comunitate — Inginerii Creierului', preview || 'Mesaj nou de la admin', messageId)
        }
      }

      setUnreadPrivate(data.privateCount)
      setUnreadCommunity(path.startsWith('/chat') ? 0 : data.communityCount)
    } catch {}
  }, [addToast])

  useEffect(() => {
    fetchCounts()
    const id = setInterval(fetchCounts, 10_000)
    return () => clearInterval(id)
  }, [fetchCounts])

  useEffect(() => {
    if (pathname.startsWith('/chat')) {
      setUnreadCommunity(0)
      fetch('/api/notifications/mark-community-read', { method: 'POST' }).catch(() => {})
    }
    if (pathname.startsWith('/documente')) {
      setUnreadDocs(0)
      // Store current total as baseline when user visits the page
      fetch('/api/documents/new-count')
        .then(r => r.ok ? r.json() : null)
        .then((d: { count: number } | null) => {
          if (d) localStorage.setItem('docs_global_count', String(d.count))
        })
        .catch(() => {})
    }
  }, [pathname])

  useEffect(() => {
    if (isAdmin) return
    const poll = async () => {
      try {
        const res = await fetch('/api/documents/new-count')
        if (!res.ok) return
        const { count: total } = await res.json() as { count: number }
        const stored = parseInt(localStorage.getItem('docs_global_count') ?? String(total), 10)
        if (isNaN(stored)) {
          localStorage.setItem('docs_global_count', String(total))
          return
        }
        if (total > stored && !window.location.pathname.startsWith('/documente')) {
          setUnreadDocs(total - stored)
        } else if (total <= stored) {
          setUnreadDocs(0)
        }
      } catch {}
    }
    poll()
    const id = setInterval(poll, 30_000)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const total = unreadPrivate + unreadCommunity + unreadDocs
    if ('setAppBadge' in navigator) {
      if (total > 0) navigator.setAppBadge(total).catch(() => {})
      else navigator.clearAppBadge().catch(() => {})
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(reg => {
          const sw = reg.active ?? reg.waiting ?? reg.installing
          sw?.postMessage({ type: 'SET_BADGE', count: total })
        })
        .catch(() => {})
    }
  }, [unreadPrivate, unreadCommunity])

  async function subscribePush(reg: ServiceWorkerRegistration) {
    const kvRes = await fetch('/api/push/vapid-key')
    if (!kvRes.ok) throw new Error(`VAPID_FETCH_${kvRes.status}`)
    const { key: vapidKey } = await kvRes.json() as { key?: string }
    if (!vapidKey) throw new Error('VAPID_KEY_EMPTY')

    // Always create a fresh subscription (stale one was unsubscribed before this call)
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    })
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub.toJSON()),
    })
    if (!res.ok) throw new Error('API_FAILED')
    setNeedsPushSub(false)
    setPushError(null)
  }

  async function activatePush() {
    setPushError(null)
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushError('Push nu este suportat pe acest dispozitiv.')
      setNeedsPushSub(false)
      return
    }
    try {
      const reg = await navigator.serviceWorker.ready
      // Force-unsubscribe any stale subscription before creating a fresh one
      const stale = await reg.pushManager.getSubscription()
      if (stale) await stale.unsubscribe().catch(() => {})
      await subscribePush(reg)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setPushError(`Eroare: ${msg}`)
    }
  }

  async function requestNotifPermission() {
    if (typeof Notification === 'undefined') return
    const result = await Notification.requestPermission()
    setNotifPerm(result)
    if (result === 'granted') {
      const total = unreadPrivate + unreadCommunity + unreadDocs
      if ('setAppBadge' in navigator) {
        if (total > 0) navigator.setAppBadge(total).catch(() => {})
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then(async reg => {
            const sw = reg.active ?? reg.waiting ?? reg.installing
            sw?.postMessage({ type: 'SET_BADGE', count: total })
            await subscribePush(reg)
          })
          .catch(() => {})
      }
    }
  }

  useEffect(() => {
    const ping = () => fetch('/api/presence', { method: 'PUT' }).catch(() => {})
    ping()
    const id = setInterval(ping, 30_000)
    return () => clearInterval(id)
  }, [])

  async function signOut() {
    if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {})
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <>
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-30">

        {/* ── Top bar: logo + user info + sign out ───────────────────── */}
        <div className="px-4 flex items-center justify-between h-12 max-w-6xl mx-auto">
          <Link
            href={isAdmin ? '/admin' : '/dashboard'}
            className="flex items-center gap-2 flex-shrink-0"
          >
            <img src="/icon-192.png" alt="IC" className="w-7 h-7 rounded-lg object-cover flex-shrink-0" />
            <span className="font-semibold text-gray-900 hidden sm:inline text-sm">
              Inginerii Creierului
            </span>
          </Link>

          <div className="flex items-center gap-2 flex-shrink-0">
            {isAdmin && (
              <span className="badge bg-purple-100 text-purple-700 hidden sm:inline-flex">Admin</span>
            )}
            <span className="text-xs text-gray-500 hidden md:inline max-w-[140px] truncate">
              {profile.name || profile.email}
            </span>
            <button onClick={signOut} className="btn-secondary text-xs py-1 px-2.5">
              Ieși
            </button>
          </div>
        </div>

        {/* ── Bara de file: câteva la vedere, restul în grupuri ──────── */}
        <div className="border-t border-gray-50 bg-white" ref={meniuRef}>
          <div
            className="scrollbar-none flex overflow-x-auto px-3 gap-0.5 max-w-6xl mx-auto"
            style={{ overscrollBehaviorX: 'contain', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
          >
            {[...deSus, ...neincadrate].map(({ href, label }) => (
              <FilaMeniu
                key={href}
                href={href}
                label={label}
                badge={badgePentru(href)}
                activ={esteActiv(href)}
              />
            ))}

            {grupuri.map(g => {
              const badge = g.file.reduce((t, f) => t + badgePentru(f.href), 0)
              const areActiv = g.file.some(f => esteActiv(f.href))
              const deschis = grupDeschis === g.titlu
              return (
                <button
                  key={g.titlu}
                  type="button"
                  onClick={() => setGrupDeschis(deschis ? null : g.titlu)}
                  aria-expanded={deschis}
                  className={cn(
                    'relative flex-shrink-0 px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap rounded-lg',
                    areActiv || deschis
                      ? 'text-brand-700 bg-brand-50'
                      : 'text-gray-600 hover:bg-gray-50',
                  )}
                >
                  {g.titlu}
                  <span className={cn('ml-1 inline-block text-[10px] transition-transform', deschis && 'rotate-180')}>
                    ▾
                  </span>
                  {badge > 0 && (
                    <span
                      className="absolute top-1 right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full min-w-[15px] h-[15px] inline-flex items-center justify-center px-1 leading-none pointer-events-none"
                      aria-label={`${badge} necitite`}
                    >
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Grupul deschis, desfășurat sub bară */}
          {grupuri
            .filter(g => g.titlu === grupDeschis)
            .map(g => (
              <div key={g.titlu} className="border-t border-gray-50 bg-gray-50/60">
                <div className="max-w-6xl mx-auto flex flex-wrap gap-1 px-3 py-2">
                  {g.file.map(({ href, label }) => (
                    <FilaMeniu
                      key={href}
                      href={href}
                      label={label}
                      badge={badgePentru(href)}
                      activ={esteActiv(href)}
                      peClic={() => setGrupDeschis(null)}
                    />
                  ))}
                </div>
              </div>
            ))}
        </div>
      </nav>

      {/* Step 1: grant notification permission */}
      {notifPerm === 'default' && (
        <div className="bg-brand-50 border-b border-brand-100 px-4 py-2 flex items-center justify-between gap-3">
          <p className="text-xs text-brand-800 flex-1">
            Activează notificările pentru a vedea cifra pe iconița aplicației.
          </p>
          <div className="flex gap-2 flex-shrink-0">
            <button
              onClick={requestNotifPermission}
              className="text-xs font-semibold text-white bg-brand-600 rounded-lg px-3 py-1.5 hover:bg-brand-700 active:scale-95 transition-all"
            >
              Activează
            </button>
            <button
              onClick={() => setNotifPerm('denied')}
              className="text-xs text-brand-500 hover:text-brand-700 px-1"
            >
              Nu acum
            </button>
          </div>
        </div>
      )}

      {/* Step 2: subscribe for push (needs user gesture — separate from permission) */}
      {notifPerm === 'granted' && needsPushSub && (
        <div className="bg-brand-50 border-b border-brand-100 px-4 py-2 flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-brand-800">
              Apasă pentru a activa notificările chiar și cu aplicația închisă.
            </p>
            {pushError && (
              <p className="text-xs text-red-600 mt-0.5">{pushError}</p>
            )}
          </div>
          <button
            onClick={activatePush}
            className="text-xs font-semibold text-white bg-brand-600 rounded-lg px-3 py-1.5 hover:bg-brand-700 active:scale-95 transition-all flex-shrink-0"
          >
            Activează
          </button>
        </div>
      )}

      {/* Toast container — positioned below the two-row navbar (~88px) */}
      <div
        className="fixed top-[92px] right-3 z-[200] flex flex-col gap-2 pointer-events-none"
        aria-live="polite"
        aria-label="Notificări"
      >
        {toasts.map(t => (
          <ToastBubble
            key={t.id}
            t={t}
            onDismiss={() => dismissToast(t.id)}
            onGo={() => { dismissToast(t.id); router.push(t.href) }}
          />
        ))}
      </div>
    </>
  )
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const buf = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i)
  return buf.buffer
}

function browserNotify(title: string, body: string, tag: string) {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) return
  try {
    new Notification(title, { body, tag, icon: '/favicon.ico' })
  } catch {}
}

function FilaMeniu({
  href,
  label,
  badge,
  activ,
  peClic,
}: {
  href: string
  label: string
  badge: number
  activ: boolean
  peClic?: () => void
}) {
  return (
    <Link
      href={href}
      onClick={peClic}
      {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={cn(
        'relative flex-shrink-0 px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap rounded-lg',
        activ ? 'text-brand-700 bg-brand-50' : 'text-gray-600 hover:bg-gray-50',
      )}
    >
      {label}
      {badge > 0 && (
        <span
          className="absolute top-1 right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full min-w-[15px] h-[15px] inline-flex items-center justify-center px-1 leading-none pointer-events-none"
          aria-label={`${badge} mesaje necitite`}
        >
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  )
}
