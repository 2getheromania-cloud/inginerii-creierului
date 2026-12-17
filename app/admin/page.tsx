import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import { redirect } from 'next/navigation'
import AppShell from '@/components/layout/AppShell'
import Link from 'next/link'
import AdminCursantiClient from '@/components/admin/AdminCursantiClient'
import type { AdminStats } from '@/lib/types'
import {
  calculeazaTraseu, pasulCurent, etichetaStare,
  type PasTraseu, type StareTraseu,
} from '@/lib/traseu'

export default async function AdminPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  // `active` nu face parte din view-ul admin_stats — îl aducem separat din profiles
  const [{ data: stats }, { data: activeRows }, { count: deVerificat }, { data: pasi }, { data: stari }] = await Promise.all([
    supabase.from('admin_stats').select('*').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, active, app_start_date'),
    // Stegulețele puse de echipă pe cardurile din tablă, încă fără răspuns.
    supabase
      .from('tabla_cards')
      .select('id', { count: 'exact', head: true })
      .eq('review_state', 'pending')
      .eq('archived', false),
    supabase.from('traseu_pasi').select('*').eq('activ', true).order('pozitie'),
    supabase.from('traseu_stari').select('pas_id, user_id, stare, nota, facut_de, facut_la'),
  ])
  const activeMap = new Map((activeRows ?? []).map(p => [p.id as string, p.active as boolean | null]))
  const startMap = new Map((activeRows ?? []).map(p => [p.id as string, p.app_start_date as string | null]))
  const cursanti = ((stats ?? []) as AdminStats[]).map(c => ({
    ...c,
    active: activeMap.get(c.id) !== false,
  }))

  // Pasul curent pe fiecare cursant, pentru coloana din listă.
  const stariPeOm = new Map<string, StareTraseu[]>()
  for (const s of (stari ?? []) as StareTraseu[]) {
    const l = stariPeOm.get(s.user_id) ?? []
    l.push(s)
    stariPeOm.set(s.user_id, l)
  }
  const pasCurent: Record<string, { nume: string; eticheta: string; stare: string }> = {}
  for (const c of cursanti) {
    const traseu = calculeazaTraseu(
      (pasi ?? []) as PasTraseu[],
      stariPeOm.get(c.id) ?? [],
      startMap.get(c.id) ?? null
    )
    const p = pasulCurent(traseu)
    if (p) pasCurent[c.id] = { nume: p.pas.nume, eticheta: etichetaStare(p), stare: p.stare }
  }

  const today         = new Date().toISOString().split('T')[0]
  const totalCursanti = cursanti.length
  const activeToday   = cursanti.filter(c => c.last_report_date === today).length
  const inactive3Plus = cursanti.filter(c => (c.days_since_report ?? 99) >= 3).length

  return (
    <AppShell profile={profile}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-serif text-2xl text-[#1C1713]">Dashboard Admin</h1>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/resetarea-somnului" className="btn-secondary text-sm">Resetarea Somnului</Link>
            <Link href="/admin/mesaje"         className="btn-secondary text-sm">Mesaje</Link>
            <Link href="/admin/administratori" className="btn-secondary text-sm">Administratori</Link>
            <Link href="/admin/notificari"     className="btn-secondary text-sm">Notificări</Link>
            <Link href="/admin/rapoarte"       className="btn-secondary text-sm">Export CSV</Link>
          </div>
        </div>

        {/* Culorile programului, nu paleta implicită: verdele #133D13 și auriul
            #B08A3C, aceleași ca pe pagina cursului și pe „Cele 7 Etape". */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total cursanți',   value: totalCursanti,  color: 'text-[#1C1713]' },
            { label: 'Activi azi',       value: activeToday,    color: 'text-[#133D13]' },
            { label: 'Inactivi 3+ zile', value: inactive3Plus,  color: 'text-[#8F6E2A]' },
            { label: 'Rată completare',  value: `${Math.round((activeToday / (totalCursanti || 1)) * 100)}%`, color: 'text-[#133D13]' },
          ].map(s => (
            <div key={s.label} className="rounded-2xl bg-[#FBF8F2] px-4 py-5 text-center ring-1 ring-[#E2D8C8]">
              <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-[#5E534A] mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        {!!deVerificat && deVerificat > 0 && (
          <Link
            href="/admin/verificari"
            className="block rounded-2xl bg-[#F6E9CF] p-4 ring-1 ring-[#B08A3C] hover:ring-2"
          >
            <p className="font-semibold text-[#8F6E2A]">
              🚩 {deVerificat} {deVerificat === 1 ? 'card așteaptă' : 'carduri așteaptă'} verificarea dumneavoastră
            </p>
            <p className="text-sm text-[#5E534A] mt-1">
              Interpretări marcate de echipă, care nu merg la client până nu răspundeți.
            </p>
          </Link>
        )}

        {inactive3Plus > 0 && (
          <div className="rounded-2xl bg-[#FBF8F2] p-4 ring-1 ring-[#B08A3C]/40">
            <p className="font-semibold text-[#8F6E2A] mb-2">
              {inactive3Plus} cursant(ți) nu au raportat în ultimele 3+ zile
            </p>
            <div className="flex flex-wrap gap-2">
              {cursanti.filter(c => (c.days_since_report ?? 99) >= 3).map(c => (
                <Link key={c.id} href={`/admin/cursant/${c.id}`} className="text-sm text-[#8F6E2A] hover:underline font-medium">
                  {c.name || c.email}
                </Link>
              ))}
            </div>
          </div>
        )}

        <AdminCursantiClient cursanti={cursanti} total={totalCursanti} myId={user.id} pasCurent={pasCurent} />
      </div>
    </AppShell>
  )
}
