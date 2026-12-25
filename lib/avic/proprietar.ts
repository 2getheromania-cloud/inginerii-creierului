// Cine vede costurile asistentului: doar proprietarul contului (ADMIN_EMAIL din Vercel).
// Echipa lucrează fără să vadă cât costă fiecare răspuns.
export function esteProprietar(email: string | null | undefined): boolean {
  const p = process.env.ADMIN_EMAIL
  return !!email && !!p && email.trim().toLowerCase() === p.trim().toLowerCase()
}
