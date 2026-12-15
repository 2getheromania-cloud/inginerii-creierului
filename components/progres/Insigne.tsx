import { TOATE_INSIGNELE, type Insigna } from '@/lib/progres'

/**
 * Insignele, toate la vedere: cele câștigate colorate, cele necâștigate
 * decolorate dar vizibile, ca să se știe ce urmează. Nu se pierd niciodată —
 * asta e esențial pentru un grup în care mulți s-au oprit: te poți întoarce
 * oricând la ce ai câștigat deja.
 */
export function GrilaInsigne({
  castigate,
  compact = false,
}: {
  castigate: Insigna[]
  compact?: boolean
}) {
  const idsCastigate = new Set(castigate.map(i => i.id))
  const lista = compact ? TOATE_INSIGNELE.filter(i => idsCastigate.has(i.id)) : TOATE_INSIGNELE

  if (compact && lista.length === 0) {
    return (
      <p className="text-sm text-gray-400">
        Prima insignă vine din primul raport completat.
      </p>
    )
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
      {lista.map(i => {
        const am = idsCastigate.has(i.id)
        return (
          <div
            key={i.id}
            title={i.descriere}
            className={
              am
                ? 'rounded-xl border border-aur-200 bg-aur-50 px-3 py-2.5'
                : 'rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2.5'
            }
          >
            <div className="flex items-center gap-2">
              <span className={am ? 'text-xl' : 'text-xl grayscale opacity-40'}>{i.semn}</span>
              <div className="min-w-0">
                <p className={`text-sm font-semibold truncate ${am ? 'text-aur-800' : 'text-gray-400'}`}>
                  {i.nume}
                </p>
                <p className={`text-[11px] ${am ? 'text-aur-600' : 'text-gray-300'}`}>
                  {i.puncte} puncte
                </p>
              </div>
            </div>
            {!compact && (
              <p className={`text-[11px] mt-1.5 leading-snug ${am ? 'text-aur-700/80' : 'text-gray-400'}`}>
                {i.descriere}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Doar semnele, înșirate — pentru rândul unui om din panoul grupului. */
export function SiragInsigne({ insigne }: { insigne: Insigna[] }) {
  if (!insigne.length) return <span className="text-xs text-gray-300">—</span>
  return (
    <span className="flex flex-wrap gap-0.5">
      {insigne.map(i => (
        <span key={i.id} title={`${i.nume} — ${i.descriere}`} className="text-base leading-none">
          {i.semn}
        </span>
      ))}
    </span>
  )
}
