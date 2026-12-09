import {supabase} from './lib/supabase'
import type { Alert, Report, Symptom } from './types'

export const AREAS = ['Knowledge Park', 'Alpha 1', 'Beta 2', 'Pari Chowk', 'Surajpur', 'Sector 62']
export const SYMPTOMS: Symptom[] = ['Fever', 'Cough', 'Sore throat', 'Diarrhea', 'Rash', 'Headache', 'Breathing difficulty']

const now = new Date()
const dateAgo = (days: number) => {
  const d = new Date(now)
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}
const demo: Report[] = []
let id = 1
// Clearly synthetic demo records spread across the last 56 days.
AREAS.forEach((area, areaIndex) => {
  for (let day = 55; day >= 0; day--) {
    const week = Math.floor((55 - day) / 7)
    const base = areaIndex === 0 ? 2 : 1
    const count = base + ((week + areaIndex) % 3) + (areaIndex === 1 && week >= 6 ? 5 : 0)
    for (let j = 0; j < count; j++) {
      const symptom = areaIndex === 1 && week >= 6 && j < 4 ? 'Fever' : SYMPTOMS[(areaIndex + j + week) % 5]
      demo.push({
        id: `demo-${id++}`, area, symptoms: [symptom],
        ageGroup: ['0-17', '18-30', '31-50', '51+'][(j + areaIndex) % 4],
        onsetDate: dateAgo(day),
        createdAt: new Date(`${dateAgo(day)}T12:00:00`).toISOString()
      })
    }
  }
})
export async function loadReports(): Promise<Report[]> {
  const pageSize = 500
  let allReports: Report[] = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('reports')
      .select(`
        id,
        symptoms,
        age_group,
        onset_date,
        created_at,
        locations (
          name
        )
      `)
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)

    if (error) {
      console.error('Failed to load reports:', error)
      throw error
    }

    const batch: Report[] = data.map((r: any) => ({
      id: r.id,
      area: Array.isArray(r.locations)
        ? r.locations[0]?.name ?? 'Unknown'
        : r.locations?.name ?? 'Unknown',
      symptoms: r.symptoms,
      ageGroup: r.age_group,
      onsetDate: r.onset_date,
      createdAt: r.created_at
    }))

    allReports = [...allReports, ...batch]

    if (data.length < pageSize) break

    from += pageSize
  }

  console.log('TOTAL REPORTS LOADED:', allReports.length)

  return allReports
}


export function saveReports(reports: Report[]) {
  const custom = reports.filter(r => !r.id.startsWith('demo-'))
  localStorage.setItem('outbreakx-reports', JSON.stringify(custom))
}

export function getAlerts(reports: Report[]): Alert[] {
  const today = new Date()
  const alerts: Alert[] = []
  for (const area of AREAS) {
    for (const symptom of SYMPTOMS) {
      const countIn = (days: number) => reports.filter(r => {
        const age = (today.getTime() - new Date(r.onsetDate).getTime()) / 86400000
        return r.area === area && r.symptoms.includes(symptom) && age >= 0 && age < days
      }).length
      const current = countIn(7)
      const priorWeeks = [14, 21, 28, 35].map(start => {
        const end = start - 7
        return reports.filter(r => {
          const age = (today.getTime() - new Date(r.onsetDate).getTime()) / 86400000
          return r.area === area && r.symptoms.includes(symptom) && age >= end && age < start
        }).length
      })
      const baseline = priorWeeks.reduce((a, b) => a + b, 0) / priorWeeks.length
      const variance = priorWeeks.reduce((a, b) => a + Math.pow(b - baseline, 2), 0) / priorWeeks.length
      const sd = Math.sqrt(variance)
      const zScore = sd === 0 ? (current > baseline ? 3 : 0) : (current - baseline) / sd
      if (current >= 5 && zScore >= 2) {
        alerts.push({
          id: `${area}-${symptom}`.replace(' ', '-'),
          area, symptom, current, baseline: Math.round(baseline * 10) / 10,
          zScore: Math.round(zScore * 10) / 10,
          status: 'Needs review',
          explanation: `${current} reports in the latest 7 days versus a four-week average of ${baseline.toFixed(1)} per week. This is an unusual reporting increase, not confirmation of an outbreak.`
        })
      }
    }
  }
  return alerts.sort((a, b) => b.zScore - a.zScore)
}

export function weeklySeries(reports: Report[]) {
  return Array.from({ length: 8 }, (_, i) => {
    const start = 49 - i * 7
    const end = start + 7
    const total = reports.filter(r => {
      const age = (Date.now() - new Date(r.onsetDate).getTime()) / 86400000
      return age >= start && age < end
    }).length
    return { week: `W${i + 1}`, reports: total }
  })
}