import{supabase} from './lib/supabase'
import { useEffect,useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, Bell, ChevronRight, ClipboardList, FileText,
  LayoutDashboard, MapPinned, Menu, Plus, Search, ShieldCheck, Sparkles,
  Users, X, CheckCircle2, Clock3, TrendingUp, Upload, HeartPulse
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { AREAS, SYMPTOMS, getAlerts, loadReports, saveReports, weeklySeries } from './data'
import type { Alert, AlertStatus, Report, Symptom } from './types'

type Page = 'Overview' | 'Report symptoms' | 'Surveillance map' | 'AI insights' | 'Alert management'
const nav: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Report symptoms', icon: ClipboardList },
  { label: 'Surveillance map', icon: MapPinned },
  { label: 'AI insights', icon: Sparkles },
  { label: 'Alert management', icon: Bell }
]
const fmt = (n: number) => n.toLocaleString('en-IN')

export default function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [reports, setReports] = useState<Report[]>([])
  useEffect(() => {
  const fetchReports = async () => {
    try {
      const data = await loadReports()
      setReports(data)
    } catch (error) {
      console.error('Could not fetch reports:', error)
    }
  }

  fetchReports()
}, [])
  const [areaFilter, setAreaFilter] = useState('All areas')
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [alertStatuses, setAlertStatuses] = useState<Record<string, AlertStatus>>({})
  const alerts = useMemo(() => getAlerts(reports).map(a => ({ ...a, status: alertStatuses[a.id] || a.status })), [reports, alertStatuses])
  const visibleReports = areaFilter === 'All areas' ? reports : reports.filter(r => r.area === areaFilter)
  const series = weeklySeries(visibleReports)
  const totalRecent = reports.filter(r => (Date.now() - new Date(r.onsetDate).getTime()) / 86400000 < 7).length
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3200) }
  const addReport = async ( report: Report ) => {
  // 1. Find the database ID of the selected location
  const { data: location, error: locationError } = await supabase
    .from('locations')
    .select('id')
    .eq('name', report.area)
    .single()

  if (locationError || !location) {
    console.error('Location lookup failed:', locationError)
    showToast('Could not find the selected location.')
    return
  }

  // 2. Insert the report into PostgreSQL
  const { error: insertError } = await supabase
    .from('reports')
    .insert({
      area_id: location.id,
      symptoms: report.symptoms,
      age_group: report.ageGroup,
      onset_date: report.onsetDate,
      created_at: report.createdAt,
      is_synthetic: true
    })

  if (insertError) {
    console.error('Report submission failed:', insertError)
    showToast('Report could not be saved. Please try again.')
    return
  }

  // 3. Update the existing dashboard state
  const refreshedReports = await loadReports()
setReports(refreshedReports)
console.log("UPDATED REPORT COUNT:", refreshedReports.length)
console.log("LATEST REPORT:", refreshedReports[0])

showToast('Your report was saved successfully.')
setPage('Overview')
}
  const changeStatus = (id: string, status: AlertStatus) => setAlertStatuses(s => ({ ...s, [id]: status }))

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Activity size={21}/></div><div><b>Outbreak<span>X</span></b><small>PUBLIC HEALTH INTELLIGENCE</small></div><button className="mobile-close" onClick={() => setMobileNav(false)}><X/></button></div>
      <div className="workspace"><span className="live-dot"/> DEMO WORKSPACE</div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.label} className={`nav-item ${page === item.label ? 'active' : ''}`} onClick={() => { setPage(item.label); setMobileNav(false) }}><item.icon size={18}/><span>{item.label}</span>{item.label === 'Alert management' && alerts.length > 0 && <em>{alerts.length}</em>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="privacy-card"><ShieldCheck size={18}/><div><b>Privacy-first demo</b><p>Uses synthetic records and local browser storage.</p></div></div><div className="profile"><div className="avatar">DX</div><div><b>Demo reviewer</b><small>Local prototype</small></div><span className="profile-dot"/></div></div>
    </aside>

    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu/></button><div className="crumb">Workspace <ChevronRight size={14}/> <b>{page}</b></div><div className="top-actions"><span className="synthetic-pill"><span/> SYNTHETIC DATA</span><button className="icon-btn" title="Notifications" onClick={() => setPage('Alert management')}><Bell size={18}/>{alerts.length > 0 && <i/>}</button><div className="top-avatar">DX</div></div></header>
      <div className="content">
        {page === 'Overview' && <Overview reports={visibleReports} totalRecent={totalRecent} alerts={alerts} series={series} areaFilter={areaFilter} setAreaFilter={setAreaFilter} go={setPage}/>}
        {page === 'Report symptoms' && <ReportForm onSubmit={addReport}/>}
        {page === 'Surveillance map' && <MapPage reports={reports} alerts={alerts}/>}
        {page === 'AI insights' && <Insights reports={reports} alerts={alerts}/>}
        {page === 'Alert management' && <AlertsPage alerts={alerts} onStatus={changeStatus}/>}
      </div>
      <footer className="footer"><span>OUTBREAKX · PROTOTYPE</span><span>Not for diagnosis, treatment, or real-world outbreak confirmation.</span></footer>
      <footer className="app-footer">
        Made with 💌 by Ujjwal
      </footer>
    </main>
    {toast && <div className="toast"><CheckCircle2 size={18}/>{toast}</div>}
  </div>
}

function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>
}
function SelectFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <select className="select" value={value} onChange={e => onChange(e.target.value)}><option>All areas</option>{AREAS.map(a => <option key={a}>{a}</option>)}</select>
}
function StatCard({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: typeof Activity; tone: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className={`stat-icon ${tone}`}><Icon size={18}/></div></div><strong>{value}</strong><small>{detail}</small></div>
}
function Overview({ reports, totalRecent, alerts, series, areaFilter, setAreaFilter, go }: any) {
  const recent = reports.filter((r: Report) => (Date.now() - new Date(r.onsetDate).getTime()) / 86400000 < 7)
  const symptomCounts = SYMPTOMS.map(s => ({ name: s, count: recent.filter((r: Report) => r.symptoms.includes(s)).length })).sort((a,b) => b.count-a.count).slice(0,5)
  return <>
    <PageHeading eyebrow="PUBLIC HEALTH MONITORING" title="Surveillance overview" subtitle="A live-style view of symptom reporting patterns across monitored areas." action={<button className="primary-btn" onClick={() => go('Report symptoms')}><Plus size={17}/> New report</button>}/>
    <div className="notice"><div className="notice-icon"><Activity size={18}/></div><div><b>Prototype environment</b><p>All preloaded records are synthetic. Alerts indicate unusual reporting patterns only; they are not confirmed outbreaks.</p></div></div>
    <div className="filter-row"><span>Monitoring snapshot</span><SelectFilter value={areaFilter} onChange={setAreaFilter}/></div>
    <div className="stats-grid">
      <StatCard label="Total symptom reports" value={fmt(reports.length)} detail="All records in this demo" icon={ClipboardList} tone="blue"/>
      <StatCard label="Reports · last 7 days" value={fmt(totalRecent)} detail="Based on onset date" icon={TrendingUp} tone="green"/>
      <StatCard label="Areas monitored" value={String(AREAS.length)} detail="Illustrative locations" icon={MapPinned} tone="purple"/>
      <StatCard label="Patterns flagged" value={String(alerts.length)} detail="Requires human review" icon={AlertTriangle} tone="orange"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel chart-panel"><div className="panel-head"><div><h3>Reporting activity</h3><p>Weekly symptom reports · 8-week view</p></div><span className="tag">TREND</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><defs><linearGradient id="fillReports" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#29b7a4" stopOpacity={0.25}/><stop offset="95%" stopColor="#29b7a4" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9eef3"/><XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fill: '#8290a1', fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#8290a1', fontSize: 11 }}/><Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e6edf2', boxShadow: '0 8px 30px #1a2c3d12' }}/><Area type="monotone" dataKey="reports" stroke="#159c8d" strokeWidth={2.5} fill="url(#fillReports)" /></AreaChart></ResponsiveContainer></div></section>
      <section className="panel"><div className="panel-head"><div><h3>Top reported symptoms</h3><p>Latest 7 days</p></div><HeartPulse size={18} className="muted"/></div><div className="symptom-list">{symptomCounts.map((s,i) => <div className="symptom-row" key={s.name}><div className="symptom-name"><span className={`symptom-dot dot-${i}`}/>{s.name}</div><b>{s.count}</b><div className="mini-track"><i style={{width: `${Math.max(4, s.count / Math.max(1, symptomCounts[0]?.count) * 100)}%`}}/></div></div>)}</div></section>
    </div>
    <section className="panel alerts-preview"><div className="panel-head"><div><h3>Patterns requiring attention</h3><p>Statistical flags from the demo detection engine</p></div><button className="text-btn" onClick={() => go('Alert management')}>View all <ChevronRight size={15}/></button></div>{alerts.length ? alerts.slice(0,3).map((a: Alert) => <AlertRow key={a.id} alert={a}/>) : <Empty text="No unusual patterns currently meet the demo threshold."/>}</section>
    <p className="data-footnote"><ShieldCheck size={14}/> Data is simulated for demonstration. Do not use for public health decisions.</p>
  </>
}
function AlertRow({ alert }: { alert: Alert }) {
  return <div className="alert-row"><div className="alert-symbol"><AlertTriangle size={17}/></div><div className="alert-main"><b>{alert.area} <span>·</span> {alert.symptom}</b><small>{alert.current} reports this week · baseline {alert.baseline.toFixed(1)} · Z-score {alert.zScore}</small></div><span className="status status-review">Review needed</span></div>
}
function Empty({ text }: { text: string }) { return <div className="empty"><CheckCircle2 size={20}/>{text}</div> }

function ReportForm({ onSubmit }: { onSubmit: (r: Report) => void }) {
  const [area, setArea] = useState(AREAS[0])
  const [ageGroup, setAgeGroup] = useState('18-30')
  const [onsetDate, setOnsetDate] = useState(new Date().toISOString().slice(0,10))
  const [symptoms, setSymptoms] = useState<Symptom[]>([])
  const [consent, setConsent] = useState(false)
  const toggle = (s: Symptom) => setSymptoms(old => old.includes(s) ? old.filter(x => x !== s) : [...old, s])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!symptoms.length || !consent) return
    onSubmit({ id: `user-${crypto.randomUUID()}`, area, ageGroup, onsetDate, symptoms, createdAt: new Date().toISOString() })
  }
  return <>
    <PageHeading eyebrow="COMMUNITY REPORTING" title="Submit a symptom report" subtitle="Share a minimal, anonymous report to help demonstrate community-level monitoring."/>
    <div className="form-layout"><form className="panel report-form" onSubmit={submit}><div className="form-section-title"><span>01</span><div><b>Location & timing</b><small>Use a broad area only — never enter a home address.</small></div></div><label>Area / locality<select required value={area} onChange={e => setArea(e.target.value)}>{AREAS.map(a => <option key={a}>{a}</option>)}</select></label><div className="form-two"><label>Age group (optional)<select value={ageGroup} onChange={e => setAgeGroup(e.target.value)}><option>0-17</option><option>18-30</option><option>31-50</option><option>51+</option><option>Prefer not to say</option></select></label><label>Symptom onset date<input type="date" required max={new Date().toISOString().slice(0,10)} value={onsetDate} onChange={e => setOnsetDate(e.target.value)}/></label></div><div className="form-section-title second"><span>02</span><div><b>Symptoms experienced</b><small>Select all that apply.</small></div></div><div className="symptom-options">{SYMPTOMS.map(s => <label key={s} className={`symptom-option ${symptoms.includes(s) ? 'chosen' : ''}`}><input type="checkbox" checked={symptoms.includes(s)} onChange={() => toggle(s)}/><span>{s}</span></label>)}</div><label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/><span>I understand this is a prototype. I am not submitting medical records or identifying information. The data may be stored locally in this browser for demonstration.</span></label><button className="primary-btn submit-btn" disabled={!symptoms.length || !consent}><Upload size={17}/> Submit anonymous demo report</button></form><aside className="panel form-aside"><div className="aside-icon"><ShieldCheck size={22}/></div><h3>Your privacy matters</h3><p>This prototype does not ask for your name, phone number or exact address.</p><div className="aside-rule"/><b>What happens next?</b><ul><li>Your report is added to the local demo dataset.</li><li>Area-level counts update in the dashboard.</li><li>Statistical rules may flag unusual patterns.</li></ul><div className="warning-box"><AlertTriangle size={16}/><span>This is not a medical service. If you feel unwell, seek advice from a qualified healthcare professional.</span></div></aside></div>
  </>
}

function MapPage({ reports, alerts }: { reports: Report[]; alerts: Alert[] }) {
  const [selected, setSelected] = useState(AREAS[0])
  const counts = AREAS.map(area => ({ area, count: reports.filter(r => r.area === area && (Date.now()-new Date(r.onsetDate).getTime())/86400000 < 7).length, flagged: alerts.some(a => a.area === area) }))
  const max = Math.max(1, ...counts.map(c => c.count))
  return <>
    <PageHeading eyebrow="GEOGRAPHIC SURVEILLANCE" title="Area monitoring" subtitle="Explore synthetic symptom-report volumes by illustrative locality."/>
    <div className="notice"><div className="notice-icon"><MapPinned size={18}/></div><div><b>Schematic area view</b><p>This is a locality comparison, not a precise geographic or epidemiological map. No real coordinates are collected.</p></div></div>
    <div className="map-layout"><section className="panel map-panel"><div className="panel-head"><div><h3>Reporting intensity by area</h3><p>Latest 7 days · synthetic records</p></div><span className="tag">AREA VIEW</span></div><div className="area-grid">{counts.map((c,i) => <button key={c.area} onClick={() => setSelected(c.area)} className={`area-tile tile-${Math.min(4, Math.ceil(c.count/max*4))} ${selected===c.area?'selected':''}`}><span className="tile-number">0{i+1}</span><b>{c.area}</b><strong>{c.count}</strong><small>reports · 7 days</small>{c.flagged && <em>Pattern flagged</em>}</button>)}</div><div className="map-legend"><span><i className="legend-low"/>Lower volume</span><span><i className="legend-mid"/>Moderate</span><span><i className="legend-high"/>Higher volume</span></div></section><section className="panel area-detail"><div className="panel-head"><div><h3>Area details</h3><p>Selected locality</p></div><MapPinned className="muted"/></div><div className="area-name">{selected}</div><div className="detail-number">{counts.find(c=>c.area===selected)?.count ?? 0}<small>reports in latest 7 days</small></div><div className="aside-rule"/><b>Reported symptoms</b>{SYMPTOMS.map(s=>{const n=reports.filter(r=>r.area===selected&&r.symptoms.includes(s)&&(Date.now()-new Date(r.onsetDate).getTime())/86400000<7).length;return n>0?<div className="detail-symptom" key={s}><span>{s}</span><b>{n}</b></div>:null})}<div className="warning-box"><AlertTriangle size={16}/><span>Reporting volume is not equivalent to disease incidence. Population size and reporting behaviour are not adjusted in this demo.</span></div></section></div>
  </>
}

function Insights({ reports, alerts }: { reports: Report[]; alerts: Alert[] }) {
  const [expanded, setExpanded] = useState<string | null>(alerts[0]?.id || null)
  const latest = reports.filter(r => (Date.now()-new Date(r.onsetDate).getTime())/86400000 < 7)
  return <>
    <PageHeading eyebrow="ANALYTICS & EXPLAINABILITY" title="AI insights" subtitle="Transparent statistical signals with plain-language summaries. No diagnostic predictions."/>
    <div className="insight-banner"><div className="insight-orb"><Sparkles size={22}/></div><div><b>How OutbreakX identifies unusual patterns</b><p>The prototype compares the latest 7-day symptom-report count with the average and variation across four preceding weekly periods. It flags candidate anomalies for human review.</p></div></div>
    <div className="stats-grid two-stats"><StatCard label="Reports in latest 7 days" value={fmt(latest.length)} detail="Across all demo areas" icon={FileText} tone="blue"/><StatCard label="Candidate anomalies" value={String(alerts.length)} detail="Threshold: Z-score ≥ 2 and count ≥ 5" icon={AlertTriangle} tone="orange"/></div>
    <section className="panel"><div className="panel-head"><div><h3>Explainable pattern flags</h3><p>Each item includes the observed count and historical comparison.</p></div><span className="tag">RULE-BASED</span></div>{alerts.length ? alerts.map(a=><div className="insight-item" key={a.id}><button className="insight-toggle" onClick={()=>setExpanded(expanded===a.id?null:a.id)}><div className="alert-symbol"><AlertTriangle size={17}/></div><div className="insight-title"><b>{a.area} · {a.symptom}</b><small>{a.current} reports vs {a.baseline.toFixed(1)} baseline · Z {a.zScore}</small></div><ChevronRight className={expanded===a.id?'rotate':''}/></button>{expanded===a.id&&<div className="insight-expanded"><p>{a.explanation}</p><div className="explain-grid"><div><small>Observed</small><b>{a.current}</b></div><div><small>Historical mean</small><b>{a.baseline.toFixed(1)}</b></div><div><small>Z-score</small><b>{a.zScore}</b></div></div><p className="caution-text">Interpretation: a statistical reporting anomaly only. It may reflect reporting behaviour, small sample sizes, local events, or other factors. It does not identify a pathogen or confirm an outbreak.</p></div>}</div>) : <Empty text="No patterns currently meet the demonstration threshold."/>}</section>
    <div className="method-note"><b>Methodology note</b><p>This is a deliberately simple educational anomaly detector. A production surveillance system would require population denominators, seasonality, reporting-delay adjustments, validated thresholds, data governance, epidemiologist oversight and formal evaluation.</p></div>
  </>
}

function AlertsPage({ alerts, onStatus }: { alerts: Alert[]; onStatus: (id: string, status: AlertStatus) => void }) {
  const [filter, setFilter] = useState('All')
  const shown = alerts.filter(a => filter==='All' || a.status===filter)
  return <>
    <PageHeading eyebrow="REVIEW WORKFLOW" title="Alert management" subtitle="Review statistical flags and record a demonstration workflow status."/>
    <div className="notice"><div className="notice-icon"><ShieldCheck size={18}/></div><div><b>Human review is required</b><p>These are candidate anomalies from synthetic data. Status changes are stored only in the current app session.</p></div></div>
    <div className="filter-row"><span>{alerts.length} candidate flags</span><select className="select" value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Needs review</option><option>Under review</option><option>Resolved</option></select></div>
    <section className="panel alert-table"><div className="table-head"><span>AREA / SIGNAL</span><span>REPORTS</span><span>Z-SCORE</span><span>STATUS</span><span>ACTION</span></div>{shown.length ? shown.map(a=><div className="table-row" key={a.id}><div><b>{a.area}</b><small>{a.symptom}</small></div><div><b>{a.current}</b><small>vs {a.baseline.toFixed(1)} baseline</small></div><div><b>{a.zScore}</b></div><div><span className={`status ${a.status==='Resolved'?'status-resolved':a.status==='Under review'?'status-progress':'status-review'}`}>{a.status}</span></div><div><select className="action-select" value={a.status} onChange={e=>onStatus(a.id,e.target.value as AlertStatus)}><option>Needs review</option><option>Under review</option><option>Resolved</option></select></div></div>) : <Empty text="No alerts match this filter."/>}</section>
    <p className="data-footnote"><Clock3 size={14}/> This workflow is a product demonstration, not an official public-health reporting channel.</p>
  </>
}