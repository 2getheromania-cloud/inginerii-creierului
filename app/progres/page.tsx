import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import AppShell from '@/components/layout/AppShell'
import CardProgresul from '@/components/progres/CardProgresul'
import { GrilaInsigne, SiragInsigne } from '@/components/progres/Insigne'
import { calculeazaProgres, ultimeleZile, type StatsProgres } from '@/lib/progres'
import { todayISO } from '@/lib/utils'

export const dynamic = 'force-dynamic'

/**
 * Prenumele, atât. Panoul e al grupului, nu o listă de nume complete — și
 * cine n-a pus un nume rămâne „Cursant", nu bucata din față a adresei lui de
 * email, care ar ajunge altfel sub ochii tuturor.
 */
function prenume(nume: string | null): string {
  const n = (nume ?? '').trim()
  return n ? n.split(/\s+/)[0] : 'Cursant'
}

/** PostgREST întoarce maximum o mie de rânduri odată; le luăm pe toate. */
async function toateRapoartele(db: ReturnType<typeof createServiceClient>) {
  const out: { user_id: string; date: string }[] = []
  for (let de_la = 0; ; de_la += 1000) {
    const { data, error } = await db
      .from('daily_reports')
      .select('user_id, date')
      .order('date', { ascending: true })
      .range(de_la, de_la + 999)
    if (error || !data || data.length === 0) break
    out.push(...(data as { user_id: string; date: string }[]))
    if (data.length < 1000) break
  }
  return out
}

export default async function ProgresPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile) redirect('/')

  const azi = todayISO()
  const db = createServiceClient()

  const [{ data: profiluri }, rapoarte] = await Promise.all([
    db.from('profiles').select('id, name, role, week, active'),
    toateRapoartele(db),
  ])

  const peOm = new Map<string, { date: string }[]>()
  for (const r of rapoarte) {
    const lista = peOm.get(r.user_id)
    if (lista) lista.push({ date: r.date })
    else peOm.set(r.user_id, [{ date: r.date }])
  }

  type Rand = { id: string; nume: string; stats: StatsProgres; euSunt: boolean }

  const randuri: Rand[] = ((profiluri ?? []) as {
    id: string; name: string | null; role: string; week: number; active: boolean | null
  }[])
    .filter(p => p.role !== 'admin' && p.active !== false)
    .map(p => ({
      id: p.id,
      nume: prenume(p.name),
      stats: calculeazaProgres(peOm.get(p.id) ?? [], p.week ?? 1, azi),
      euSunt: p.id === user.id,
    }))
    .sort((a, b) => a.nume.localeCompare(b.nume, 'ro'))

  const aleMele = calculeazaProgres(peOm.get(user.id) ?? [], profile.week ?? 1, azi)
  const zile = ultimeleZile(peOm.get(user.id) ?? [], azi, 14)

  // Cine n-a raportat nicio zi nu primește un rând al lui: treizeci de rânduri
  // identice „Cursant · 0 puncte" nu arată grupul, îl ascund. Rămân la final,
  // într-o linie, ca panoul să fie tot al tuturor.
  const pornite = randuri.filter(r => r.stats.total > 0 || r.euSunt)
  const nepornite = randuri.length - pornite.length

  const totalPuncteGrup = randuri.reduce((s, r) => s + r.stats.puncte, 0)
  const totalZileGrup = randuri.reduce((s, r) => s + r.stats.total, 0)
  const cuInsigne = randuri.filter(r => r.stats.insigne.length > 0).length

  return (
    <AppShell profile={profile}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Panoul progresului</h1>
          <p className="text-gray-500 mt-1">
            Tot ce a strâns grupul până azi. Fără clasament și fără locuri — fiecare
            merge pe drumul lui, iar punctele câștigate nu se pierd niciodată.
          </p>
        </div>

        {profile.role !== 'admin' && (
          <CardProgresul stats={aleMele} zile={zile} cuLinkPanou={false} />
        )}

        {/* Grupul, în cifre */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { eticheta: 'Zile raportate, împreună', valoare: totalZileGrup },
            { eticheta: 'Puncte adunate de grup', valoare: totalPuncteGrup },
            { eticheta: 'Oameni cu cel puțin o insignă', valoare: cuInsigne },
          ].map(c => (
            <div key={c.eticheta} className="card text-center py-4">
              <div className="text-2xl font-bold text-brand-700">{c.valoare}</div>
              <div className="text-[11px] text-gray-500 mt-1 leading-snug">{c.eticheta}</div>
            </div>
          ))}
        </div>

        {/* Toată lumea, în ordine alfabetică */}
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100">
            <h2 className="font-semibold text-gray-800">Grupul</h2>
            <p className="text-xs text-gray-400 mt-0.5">În ordine alfabetică, nu după punctaj.</p>
          </div>
          <ul className="divide-y divide-gray-50">
            {pornite.map(r => (
              <li
                key={r.id}
                className={`flex items-center gap-3 px-5 py-3 ${r.euSunt ? 'bg-aur-50/60' : ''}`}
              >
                <span className="w-8 h-8 rounded-full bg-brand-100 text-brand-800 text-sm font-semibold flex items-center justify-center flex-shrink-0">
                  {r.nume.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-800 truncate">
                    {r.nume}{r.euSunt && <span className="text-aur-600 font-normal"> · tu</span>}
                  </span>
                  <span className="block text-xs text-gray-400">
                    {r.stats.total} {r.stats.total === 1 ? 'zi' : 'zile'}
                    {r.stats.serie > 0 && ` · ${r.stats.serie} la rând`}
                  </span>
                </span>
                <span className="hidden sm:block max-w-[160px]">
                  <SiragInsigne insigne={r.stats.insigne} />
                </span>
                <span className="text-right flex-shrink-0 w-16">
                  <span className="block text-base font-bold text-aur-600 leading-none">{r.stats.puncte}</span>
                  <span className="block text-[10px] text-gray-400 mt-0.5">puncte</span>
                </span>
              </li>
            ))}
          </ul>
          {nepornite > 0 && (
            <p className="px-5 py-3 text-sm text-gray-400 border-t border-gray-50">
              {nepornite === 1
                ? 'Încă un cursant n-a început.'
                : `Încă ${nepornite} de cursanți n-au început.`}
            </p>
          )}
          {randuri.length === 0 && (
            <p className="px-5 py-8 text-sm text-gray-500">Încă nu e nimeni în grup.</p>
          )}
        </div>

        {/* Toate insignele, cu ce trebuie făcut pentru fiecare */}
        <div className="card">
          <h2 className="font-semibold text-gray-800 mb-1">Toate insignele</h2>
          <p className="text-xs text-gray-400 mb-4">
            Cele colorate sunt ale tale. Celelalte te așteaptă — niciuna nu are termen.
          </p>
          <GrilaInsigne castigate={aleMele.insigne} />
        </div>
      </div>
    </AppShell>
  )
}
