import Link from 'next/link'
import type { StatsProgres } from '@/lib/progres'
import { GrilaInsigne } from './Insigne'

/**
 * Cardul propriu de progres: puncte, șirul ultimelor două săptămâni, insignele
 * câștigate. Fără „ai pierdut seria" — punctele și insignele nu se pierd
 * niciodată, și asta e tot rostul lor aici.
 */
export default function CardProgresul({
  stats,
  zile,
  cuLinkPanou = true,
}: {
  stats: StatsProgres
  zile: { zi: string; facut: boolean }[]
  cuLinkPanou?: boolean
}) {
  return (
    <div className="card border-aur-100 bg-gradient-to-br from-aur-50/70 to-white">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-gray-800">Progresul tău</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            {stats.total === 0
              ? 'Primul raport completat îți deschide prima insignă.'
              : `${stats.total} ${stats.total === 1 ? 'zi raportată' : 'zile raportate'}${stats.serie > 0 ? ` · ${stats.serie} la rând acum` : ''}`}
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-aur-600 leading-none">{stats.puncte}</div>
          <div className="text-[11px] text-aur-700/70 mt-1">puncte</div>
        </div>
      </div>

      {/* Ultimele 14 zile */}
      <div className="mt-4">
        <div className="flex gap-1">
          {zile.map(z => (
            <div
              key={z.zi}
              title={z.zi}
              className={`flex-1 h-2.5 rounded-full ${z.facut ? 'bg-brand-500' : 'bg-gray-100'}`}
            />
          ))}
        </div>
        <p className="text-[11px] text-gray-400 mt-1.5">Ultimele două săptămâni</p>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-sm font-semibold text-gray-700">
            Insigne câștigate ({stats.insigne.length})
          </p>
          {cuLinkPanou && (
            <Link href="/progres" className="text-xs text-brand-700 hover:underline">
              Vezi tot panoul →
            </Link>
          )}
        </div>
        <GrilaInsigne castigate={stats.insigne} compact />
      </div>
    </div>
  )
}
