'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

// Butonul „✓ Am verificat” din lista de verificări: închide cererea dintr-un clic,
// cu un răspuns scurt opțional. Eticheta „🚩 de verificat” dispare de pe card.
export default function BifaVerificat({ cardId, userId }: { cardId: string; userId: string }) {
  const router = useRouter()
  const [raspuns, setRaspuns] = useState('')
  const [lucreaza, setLucreaza] = useState(false)
  const [eroare, setEroare] = useState('')

  async function inchide() {
    setLucreaza(true); setEroare('')
    const { error } = await createClient().from('tabla_cards').update({
      review_state: 'done',
      review_reply: raspuns.trim(),
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    }).eq('id', cardId)
    setLucreaza(false)
    if (error) return setEroare(error.message)
    // anunță adminul care a cerut verificarea (email + push) și lasă răspunsul ca comentariu pe card
    await fetch('/api/tabla/verificare/inchis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cardId }) }).catch(() => {})
    router.refresh()
  }

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <input value={raspuns} onChange={e => setRaspuns(e.target.value)} placeholder="Răspuns scurt (opțional)"
        className="flex-1 min-w-[12rem] text-sm border border-gray-200 rounded-lg px-3 py-1.5" />
      <button onClick={inchide} disabled={lucreaza}
        className="text-sm rounded-lg bg-emerald-600 text-white px-3 py-1.5 hover:bg-emerald-700 disabled:opacity-50">
        {lucreaza ? 'Se închide…' : '✓ Am verificat'}
      </button>
      {eroare && <span className="text-xs text-red-600">{eroare}</span>}
    </div>
  )
}
