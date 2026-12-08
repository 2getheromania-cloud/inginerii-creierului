// Abonamentul Pro al Cântarului suplimentelor: chei, prețuri și verificarea accesului.
import Stripe from 'stripe'
import { createHash } from 'crypto'
import { createClient as createAdmin, type SupabaseClient } from '@supabase/supabase-js'

// Cheie Stripe proprie, opțională. Așa se poate testa cu o cheie de test (sk_test_…)
// fără să atingem cheia live folosită de carte și de programe.
// Dacă lipsește, se folosește cheia obișnuită a site-ului.
export function stripeSuplimente(): Stripe {
  return new Stripe(process.env.STRIPE_SECRET_KEY_SUPLIMENTE || process.env.STRIPE_SECRET_KEY!)
}

export function admin(): SupabaseClient {
  return createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export const PRODUS = 'cantarul-suplimentelor'
export const ZILE_PROBA = Math.max(0, Number(process.env.SUPLIMENTE_ZILE_PROBA || 0))
// Căutări automate incluse în Pro, pe lună calendaristică (decizia lui Alin, 8 dec 2026: 39 lei/lună sau 299 lei/an, 20 căutări pe lună).
// O căutare costă ~0,10–0,15 $ (cu cache); 20 de căutări ≈ 14 lei, sub ce rămâne după Stripe și TVA și la planul anual.
export const PRO_PE_LUNA = Math.max(1, Number(process.env.SUPLIMENTE_PRO_PE_LUNA || 20))
// Căutarea automată e doar în Pro (decizia lui Alin, 3 dec 2026). Planul gratuit e bifare manuală.
// Planul gratuit are o căutare automată de probă pe lună (decizia lui Alin, 8 dec 2026).
// Se poate schimba din Vercel cu SUPLIMENTE_GRATUIT_PE_LUNA; serverul le numără.
export const GRATUIT_PE_LUNA = Math.max(0, Number(process.env.SUPLIMENTE_GRATUIT_PE_LUNA ?? 1) || 0)
export const GRATUIT_PE_ZI_TOTAL = Number(process.env.SUPLIMENTE_GRATUIT_PE_ZI || 30) // plafon pe tot site-ul

export function pretPentru(plan: string): string | undefined {
  if (plan === 'lunar') return process.env.STRIPE_PRICE_SUPLIMENTE_LUNAR
  if (plan === 'anual') return process.env.STRIPE_PRICE_SUPLIMENTE_ANUAL
  return undefined
}

export function planDinPret(priceId: string | null | undefined): string | null {
  if (!priceId) return null
  if (priceId === process.env.STRIPE_PRICE_SUPLIMENTE_LUNAR) return 'lunar'
  if (priceId === process.env.STRIPE_PRICE_SUPLIMENTE_ANUAL) return 'anual'
  return null
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'https://app.ingineriicreierului.ro').replace(/\/$/, '')
}

export interface Abonament {
  user_id: string
  email: string
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  status: string
  plan: string | null
  pana_la: string | null
  anulare_la_final: boolean
  proba_folosita: boolean
}

// Pro înseamnă abonament în probă sau plătit, iar perioada nu a trecut.
// past_due: Stripe încă reîncearcă plata; lăsăm accesul până la sfârșitul perioadei.
export function estePro(a: Pick<Abonament, 'status' | 'pana_la'> | null | undefined): boolean {
  if (!a) return false
  if (!['trialing', 'active', 'past_due'].includes(a.status)) return false
  if (!a.pana_la) return true
  return new Date(a.pana_la).getTime() + 24 * 3600 * 1000 > Date.now()
}

export async function abonamentul(userId: string): Promise<Abonament | null> {
  const { data } = await admin().from('suplimente_abonamente').select('*').eq('user_id', userId).maybeSingle()
  return (data as Abonament | null) ?? null
}

// Supabase trimite linkul de intrare; pagina /suplimente/intrare preia sesiunea.
export async function trimiteLinkDeIntrare(email: string): Promise<void> {
  const anon = createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { error } = await anon.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/suplimente/intrare` },
  })
  if (error) console.error('[suplimente] linkul de intrare nu a plecat:', error.message)
}

// ── Contoare ────────────────────────────────────────────────────────────────
function ziRo(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }) // 2026-12-03
}
export function cheiGratuit(ip: string): { luna: string; zi: string } {
  const h = createHash('sha256').update(`${ip}|${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''}`).digest('hex').slice(0, 32)
  const z = ziRo()
  return { luna: `gratuit:${h}:${z.slice(0, 7)}`, zi: `gratuit-zi:${z}` }
}
export function cheiePro(userId: string): string {
  return `pro:${userId}:${ziRo().slice(0, 7)}`
}
// Adaugă (sau scade, cu pas negativ) și întoarce valoarea nouă. Aruncă dacă baza nu răspunde.
export async function contor(cheie: string, pas = 1): Promise<number> {
  const { data, error } = await admin().rpc('suplimente_contor_adauga', { p_cheie: cheie, p_pas: pas })
  if (error) throw error
  return Number(data)
}
export async function citesteContor(cheie: string): Promise<number> {
  const { data } = await admin().from('suplimente_contor').select('numar').eq('cheie', cheie).maybeSingle()
  return Number(data?.numar ?? 0)
}
export function ipDin(headers: Headers): string {
  return (headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || headers.get('x-real-ip') || 'necunoscut'
}
