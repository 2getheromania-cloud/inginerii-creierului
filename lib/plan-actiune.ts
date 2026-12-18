// Planul de acțiune, așa cum îl vede cursantul.
//
// E aceeași listă cu traseul echipei (traseu_pasi): echipa bifează, clientul
// vede. Aici luăm doar pașii marcați `vizibil_cursant`, îi așezăm pe
// săptămâna lor și spunem care sunt gata.
//
// Săptămâna se socotește din ziua pasului: ziua 1 e săptămâna 1, ziua 8 e
// săptămâna 2. Pașii dinainte de start (zile negative) intră în săptămâna 1,
// pentru că acolo îi caută omul.

import type { StareTraseu } from '@/lib/traseu'

export interface LinkPas {
  text: string
  url: string
}

export interface PasPlan {
  id: string
  cod: string
  nume: string
  descriere: string
  zi_offset: number
  linkuri: LinkPas[]
  vizibil_cursant: boolean
  activ: boolean
  pozitie: number
}

export interface PasPlanAfisat extends PasPlan {
  saptamana: number
  facut: boolean
}

export function saptamanaPasului(ziOffset: number): number {
  if (ziOffset < 1) return 1
  return Math.floor((ziOffset - 1) / 7) + 1
}

/**
 * Pașii planului, în ordine, cu săptămâna fiecăruia și cu starea lui.
 *
 * Un pas marcat 'sarit' de echipă (nu se aplică acestui om) nu i se arată
 * deloc: n-are rost să citească despre protocolul de tiroidă dacă echipa a
 * hotărât că nu trece pe acolo.
 */
export function planulCursantului(pasi: PasPlan[], stari: StareTraseu[]): PasPlanAfisat[] {
  const dupaId = new Map(stari.map(s => [s.pas_id, s]))
  return pasi
    .filter(p => p.activ && p.vizibil_cursant)
    .filter(p => dupaId.get(p.id)?.stare !== 'sarit')
    .sort((a, b) => a.pozitie - b.pozitie)
    .map(p => ({
      ...p,
      saptamana: saptamanaPasului(p.zi_offset),
      facut: dupaId.get(p.id)?.stare === 'facut',
    }))
}

/** Pașii care se deschid până la săptămâna dată, grupați pe săptămână. */
export function peSaptamani(plan: PasPlanAfisat[]): { saptamana: number; pasi: PasPlanAfisat[] }[] {
  const grupe = new Map<number, PasPlanAfisat[]>()
  for (const p of plan) {
    const l = grupe.get(p.saptamana) ?? []
    l.push(p)
    grupe.set(p.saptamana, l)
  }
  return Array.from(grupe.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([saptamana, pasi]) => ({ saptamana, pasi }))
}
