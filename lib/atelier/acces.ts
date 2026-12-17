// Cine are acces la „Atelierul de luni" (tab-ul din meniu, pagina și conținutul).
//
// Atelierul e materialul ședinței de luni seara. Din ianuarie 2027, Sarah și
// Ioana țin întâlnirea prin rotație, deci au nevoie să-l deschidă ca să o
// pregătească — nu doar administratorul care l-a construit.
//
// Regula: orice cont cu rol de admin în aplicație, plus adresele de mai jos
// (pentru un cont care are nevoie de atelier fără să fie admin).
export const ATELIER_EMAILS: readonly string[] = ['2getheromania@gmail.com']

export function areAccesLaAtelier(
  email: string | null | undefined,
  role?: string | null
): boolean {
  if (role === 'admin') return true
  return !!email && ATELIER_EMAILS.includes(email.trim().toLowerCase())
}
