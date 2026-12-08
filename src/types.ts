export type Symptom = 'Fever' | 'Cough' | 'Sore throat' | 'Diarrhea' | 'Rash' | 'Headache' | 'Breathing difficulty'
export type Report = {
  id: string
  area: string
  symptoms: Symptom[]
  ageGroup: string
  onsetDate: string
  createdAt: string
}
export type AlertStatus = 'Needs review' | 'Under review' | 'Resolved'
export type Alert = {
  id: string
  area: string
  symptom: Symptom
  current: number
  baseline: number
  zScore: number
  status: AlertStatus
  explanation: string
}