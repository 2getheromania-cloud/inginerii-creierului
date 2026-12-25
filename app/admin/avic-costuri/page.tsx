// /admin/avic-costuri — cât a costat Asistentul Virtual IC, pe zile și pe persoane.
// O vede doar proprietarul contului (ADMIN_EMAIL); echipa lucrează fără să vadă costurile.

import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'
import { esteProprietar } from '@/lib/avic/proprietar'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Costuri AVIC — Inginerii Creierului' }

interface Rand { zi: string; persoana: string; tip: string; cost: number }

const usd = (n: number) => `${n.toFixed(2)} $`
const ziRo = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' })

export default async function CosturiPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin' || !esteProprietar(user.email)) redirect('/admin/tabla')

  const sb = createServiceClient()
  const de30 = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [{ data: tabla }, { data: alte }, { data: oameni }] = await Promise.all([
    sb.from('tabla_chat_messages').select('chat_id, role, author_id, cost_usd, created_at').gte('created_at', de30).order('created_at'),
    sb.from('avic_utilizare').select('user_id, tip, cost_usd, created_at').gte('created_at', de30),
    sb.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])
  const nume = (id: string | null) => { const p = (oameni ?? []).find(x => x.id === id); return p ? (p.name || p.email.split('@')[0]) : 'necunoscut' }

  const randuri: Rand[] = []
  const ultimulAutor: Record<string, string | null> = {}
  for (const m of tabla ?? []) {
    if (m.role === 'user') { ultimulAutor[m.chat_id] = m.author_id; continue }
    if (m.cost_usd == null) continue
    randuri.push({ zi: ziRo(m.created_at), persoana: nume(ultimulAutor[m.chat_id] ?? null), tip: 'Tabla', cost: Number(m.cost_usd) })
  }
  for (const u of alte ?? []) {
    randuri.push({ zi: ziRo(u.created_at), persoana: nume(u.user_id), tip: u.tip === 'mesaje' ? 'Mesaje' : 'Cercetare', cost: Number(u.cost_usd) })
  }

  const azi = ziRo(new Date().toISOString())
  const de7 = new Set(Array.from({ length: 7 }, (_, i) => ziRo(new Date(Date.now() - i * 86_400_000).toISOString())))
  const suma = (f: (r: Rand) => boolean) => randuri.filter(f).reduce((s, r) => s + r.cost, 0)
  const peZi = new Map<string, { total: number; nr: number }>()
  const pePersoana = new Map<string, { total: number; nr: number; tip: Record<string, number> }>()
  for (const r of randuri) {
    const z = peZi.get(r.zi) ?? { total: 0, nr: 0 }; z.total += r.cost; z.nr++; peZi.set(r.zi, z)
    const p = pePersoana.get(r.persoana) ?? { total: 0, nr: 0, tip: {} }; p.total += r.cost; p.nr++; p.tip[r.tip] = (p.tip[r.tip] ?? 0) + r.cost; pePersoana.set(r.persoana, p)
  }
  const zile = Array.from(peZi.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  const persoane = Array.from(pePersoana.entries()).sort((a, b) => b[1].total - a[1].total)

  return (
    <div className="min-h-[100dvh] bg-gray-50">
      <Navbar profile={profile} />
      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Costurile Asistentului Virtual IC</h1>
          <p className="text-sm text-gray-500 mt-1">Doar dumneavoastră vedeți această pagină. Echipa nu vede costurile. Ultimele 30 de zile, ora Suediei.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[['Azi', suma(r => r.zi === azi)], ['Ultimele 7 zile', suma(r => de7.has(r.zi))], ['Ultimele 30 de zile', suma(() => true)]].map(([e, v]) => (
            <div key={e as string} className="rounded-2xl bg-white border border-gray-200 p-4">
              <div className="text-xs text-gray-500">{e}</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">{usd(v as number)}</div>
            </div>
          ))}
        </div>
        <section className="rounded-2xl bg-white border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-900 mb-3">Pe persoane (30 de zile)</h2>
          {persoane.length === 0 ? <p className="text-sm text-gray-400">Nicio utilizare.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Cine</th><th>Întrebări</th><th>Tabla</th><th>Mesaje</th><th>Cercetare</th><th className="text-right">Total</th></tr></thead>
              <tbody>{persoane.map(([p, v]) => (
                <tr key={p} className="border-t border-gray-100"><td className="py-1.5">{p}</td><td>{v.nr}</td><td>{usd(v.tip.Tabla ?? 0)}</td><td>{usd(v.tip.Mesaje ?? 0)}</td><td>{usd(v.tip.Cercetare ?? 0)}</td><td className="text-right font-semibold">{usd(v.total)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <section className="rounded-2xl bg-white border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-900 mb-3">Pe zile</h2>
          {zile.length === 0 ? <p className="text-sm text-gray-400">Nicio utilizare.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Ziua</th><th>Întrebări</th><th className="text-right">Cost</th></tr></thead>
              <tbody>{zile.map(([z, v]) => (
                <tr key={z} className="border-t border-gray-100"><td className="py-1.5">{z}</td><td>{v.nr}</td><td className="text-right font-semibold">{usd(v.total)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <p className="text-xs text-gray-400">Costurile sunt calculate de aplicație după tokenii raportați de Anthropic. Ciornele din Mesaje se înregistrează de pe 25 decembrie 2026. Totalul exact facturat: platform.claude.com → Cost.</p>
      </main>
    </div>
  )
}
