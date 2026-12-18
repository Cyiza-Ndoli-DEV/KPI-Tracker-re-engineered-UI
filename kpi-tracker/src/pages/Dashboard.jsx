import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Building2, CalendarDays, Flag, HeartHandshake, Layers3, List, Network, Target, UserRound, UsersRound } from 'lucide-react'
import { useStore, useCurrentUser } from '../store'
import { byId } from '../lib/calc'
import { contributions, dashboardData, dashboardMonths, kpisNeedingAttention, managementActions, orgFitSummary, organisationPerformance, performance } from '../lib/dashboard'
import { fmtDate, fmtPct } from '../lib/utils'
import { Badge, Link, Modal } from '../components/ui'
import { valueLabel } from '../components/KpiWidgets'
import './dashboard.css'

const titles = {
  admin: 'Executive Performance Dashboard',
  dept_head: 'Department Performance Dashboard',
  team_lead: 'Team Performance Dashboard',
}
const percent = (value) => value == null ? '—' : fmtPct(value, 0)
const tone = { 'On track': 'green', 'At risk': 'amber', Behind: 'red', Unassigned: 'neutral' }
const clamp = (value) => Math.min(100, Math.max(0, value ?? 0))

function Metric({ icon: Icon, label, value, sub, color = 'blue', identity, strong, onClick }) {
  const className = 'pd-metric pd-' + (identity ? 'identity' : color)
  const content = <>
    <span className="pd-metric-icon"><Icon size={33} aria-hidden="true" /></span>
    <span>
      <span className={'pd-metric-label' + (strong ? ' pd-metric-label-strong' : '')}>{label}</span>
      <strong className="pd-metric-value">{value}</strong>
      {sub && <span className="pd-metric-sub">{sub}</span>}
    </span>
  </>
  return onClick ? (
    <button type="button" onClick={onClick} aria-haspopup="dialog" className={className + ' pd-metric-trigger'}>
      {content}
      <List className="pd-metric-action" size={16} aria-hidden="true" />
    </button>
  ) : <section className={className}>{content}</section>
}

function Panel({ title, icon: Icon, to, link, children, className = '' }) {
  return <section className={'pd-panel ' + className}>
    <header><h2>{Icon && <Icon size={25} aria-hidden="true" />}{title}</h2>{to && <Link to={to}>{link}</Link>}</header>
    {children}
  </section>
}

function Bar({ value }) {
  return <span className="pd-bar" aria-hidden="true"><i className={value >= 85 ? 'green' : value >= 65 ? 'blue' : 'amber'} style={{ width: clamp(value) + '%' }} /></span>
}
function Achievement({ score }) {
  return <span className="pd-achievement"><b>{percent(score)}</b><Bar value={score} /></span>
}
function Status({ status }) {
  return <span className={'pd-pill ' + tone[status]}>{status}</span>
}
function Counts({ counts, legend = false }) {
  return <div className={legend ? 'pd-legend' : 'pd-counts'}>{Object.entries(counts).map(([label, count]) => <span key={label} className={tone[label]}>{legend && <i />}{label} <b>{count}</b></span>)}</div>
}
function Change({ current, previous, month }) {
  if (current == null || previous == null || !month) return null
  const diff = Math.round(current - previous)
  if (diff === 0) return null
  return <span className={diff > 0 ? 'pd-growth' : diff < 0 ? 'pd-decline' : ''}>{diff > 0 ? '↑ +' : diff < 0 ? '↓ ' : ''}{diff} pp vs. {month.label}</span>
}
function Table({ columns, rows, empty = 'No data for this month.' }) {
  return <div className="pd-table-wrap"><table className="pd-table">
    <thead><tr>{columns.map((column, i) => <th key={i} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map(([id, ...cells]) => <tr key={id}>{cells.map((cell, i) => i === 0 ? <th scope="row" key={i}>{cell}</th> : <td key={i}>{cell}</td>)}</tr>)
      : <tr><td colSpan={columns.length} className="pd-empty">{empty}</td></tr>}</tbody>
  </table></div>
}

function KpiTable({ rows, status, compact = false }) {
  return <Table columns={compact ? ['KPI', 'Target', 'Actual', 'Achievement'] : ['KPI', 'Target', 'Actual', 'Achievement', 'Status']}
    rows={rows.map(({ id, to, kpi, stats }) => {
      const values = [valueLabel(kpi, stats.target), valueLabel(kpi, stats.current), <Achievement score={stats.progress} />]
      return compact
        ? [id, <Link to={to}>{kpi.name}</Link>, ...values]
        : [id, <Link to={to}>{kpi.name}</Link>, ...values, <Status status={status(stats.progress)} />]
    })} />
}

function KpiAttentionDialog({ rows, goals, onClose }) {
  return createPortal(
    <Modal title="KPIs needing attention" size="xl" onClose={onClose}
      footer={<button type="button" className="btn" autoFocus onClick={onClose}>Close</button>}>
      {rows.length ? (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>KPI</th><th>Goal</th><th>Target</th><th>Achieved</th><th>Progress</th><th>Status</th></tr></thead>
            <tbody>{rows.map(({ id, to, kpi, stats, status }) => (
              <tr key={id}>
                <td><Link to={to} className="semi">{kpi.name}</Link></td>
                <td>{byId(goals, kpi.goalId)?.name}</td>
                <td>{valueLabel(kpi, stats.target)}</td>
                <td>{valueLabel(kpi, stats.current)}</td>
                <td>{percent(stats.progress)}</td>
                <td><Badge tone={status === 'At risk' ? 'amber' : 'red'}>{status}</Badge></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="muted">No KPIs need attention in this cycle.</p>}
    </Modal>,
    document.body,
  )
}

function ActionsTable({ items }) {
  return <Table columns={['Goal / KPI', 'Progress', 'Expected by now', 'Issue', 'Due']} empty="No goals or KPIs are behind schedule or underperforming."
    rows={items.map((item) => [item.id,
      <span className="pd-contribution">{item.kind === 'Goal' ? <Flag size={17} aria-hidden="true" /> : <Layers3 size={17} aria-hidden="true" />}
        <span><Link to={item.to}>{item.name}</Link><small>{item.kind}</small></span></span>,
      <Achievement score={item.progress} />,
      percent(item.expected),
      <span className="pd-issues">
        {item.behindSchedule && <span className="pd-pill amber">Behind schedule</span>}
        {item.underperforming && <span className={'pd-pill ' + tone[item.status]}>Underperforming</span>}
      </span>,
      fmtDate(item.due),
    ])} />
}

function Trend({ points }) {
  const active = points.at(-1)
  const target = 100
  if (!points.some(({ value }) => value != null)) return <p className="pd-empty">No progress to show for this cycle.</p>
  const width = Math.max(640, 110 + points.length * 35)
  const height = 226, left = 77, right = width - 45, top = 32, bottom = 188
  const high = Math.ceil(Math.max(target, ...points.map((point) => point.value ?? 0)) / 25) * 25
  const y = (value) => bottom - value / high * (bottom - top)
  const marks = high === target ? [0, 50, 100] : [0, 50, 100, high]
  const x = (i) => points.length === 1 ? (left + right) / 2 : left + (right - left) * i / (points.length - 1)
  const plotted = points.flatMap((point, i) => point.value == null ? [] : [{ ...point, x: x(i), y: y(point.value) }])
  const segments = []
  for (const point of points) {
    if (point.value == null || !segments.length) segments.push([])
    if (point.value != null) segments.at(-1).push(plotted.find((p) => p.key === point.key))
  }
  return <div className="pd-chart">
    <div className="pd-chart-key"><span>Progress</span><span>100% target</span></div>
    <div className="pd-chart-plot">
      <svg viewBox={'0 0 ' + width + ' ' + height} role="group" aria-label="Monthly progress"
        style={{ minWidth: Math.max(320, Math.round(width * .55)) }}>
        {marks.map((mark) => (
          <g key={mark}>
            <line x1={left - 15} x2={right + 20} y1={y(mark)} y2={y(mark)}
              className={mark === target ? 'pd-target-line' : 'pd-gridline'} />
            <text x={left - 24} y={y(mark) + 4} textAnchor="end">{percent(mark)}</text>
          </g>
        ))}
        {segments.filter((segment) => segment.length > 1).map((segment) => (
          <polyline key={segment[0].key} points={segment.map((p) => p.x + ',' + p.y).join(' ')} className="pd-line" />
        ))}
        {plotted.map((p) => (
          <g key={p.key} className="pd-chart-point" role="img" tabIndex={0} aria-label={p.label + ' progress ' + percent(p.value)}>
            <circle cx={p.x} cy={p.y} r={11} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={p.key === active.key ? 5 : 3.5} className="pd-point" />
            <text x={p.x} y={p.y - 12} textAnchor="middle" className="pd-point-label" aria-hidden="true">{percent(p.value)}</text>
          </g>
        ))}
        {points.map((point, i) => <text key={point.key} x={x(i)} y={bottom + 23} textAnchor="middle">{point.short}</text>)}
      </svg>
    </div>
    <div className="pd-chart-detail">
      <div className="pd-chart-values">As of {fmtDate(active.date)}</div>
    </div>
  </div>
}

function Donut({ value, counts }) {
  return <div className="pd-donut-block"><div className="pd-donut" style={{ '--achievement': clamp(value) + '%' }}><div><strong>{percent(value)}</strong><span>Achievement</span></div></div><Counts counts={counts} legend /></div>
}

function Actions({ rows, status, personal, team, state, user }) {
  if (personal || team) return rows.length ? <ul className={'pd-actions ' + (team ? 'pd-inline-actions' : '')}>
    {rows.map(({ id, to, kpi, period, stats }) => <li key={id}><i className={stats.progress >= 100 ? 'complete' : ''} /><Link to={to}>{stats.progress >= 100 ? kpi.name : 'Review ' + kpi.name}</Link>
      {personal && <time dateTime={period.endDate}><CalendarDays size={16} />{fmtDate(period.endDate)}</time>}</li>)}
  </ul> : <p className="pd-empty">No current KPI actions.</p>
  if (!user) return <Actions rows={rows} team />
  return <Table columns={['Priority / Action', 'Owner', 'Due date', 'Status']} rows={rows.map(({ id, to, kpi, period, stats }) => [
    id, <Link to={to}>Review {kpi.name}</Link>, user.name, fmtDate(period.endDate), <Status status={status(stats.progress)} />,
  ])} empty="No KPIs need attention." />
}

export default function Dashboard() {
  const { state } = useStore()
  const user = useCurrentUser()
  const cycle = byId(state.cycles, state.viewCycleId)
  const months = dashboardMonths(cycle)
  const month = months.at(-1)
  const admin = state.role === 'admin'
  const department = state.role === 'dept_head'
  const team = state.role === 'team_lead'
  return <div className="pd">
    <header className="pd-page-header">
      <h1>{titles[state.role] || 'My Performance Dashboard'}</h1>
    </header>
    {cycle && month ? <DashboardContent {...{ state, user, cycle, month, months, admin, department, team }} />
      : <Panel title="No review cycle yet">{admin && <Link to="/cycles/new">Create a review cycle</Link>}</Panel>}
  </div>
}

function DashboardContent({ state, user, cycle, month, months, admin, department, team }) {
  const [attentionOpen, setAttentionOpen] = useState(false)
  const attentionButton = useRef(null)
  const data = dashboardData(state, cycle)
  const managedDepartments = state.departments.filter((item) => item.headId === user.id)
  const managedTeams = state.teams.filter((item) => department ? managedDepartments.some(({ id }) => id === item.departmentId) : item.leadId === user.id)
  const members = state.staff.filter((person) => person.active !== false && person.id !== user.id && (department
    ? managedDepartments.some(({ id }) => id === person.departmentId) : managedTeams.some(({ id }) => id === person.teamId)))
  const scope = department ? ['department', managedDepartments.map(({ id }) => id)] : team ? ['team', managedTeams.map(({ id }) => id)] : ['individual', [user.id]]
  const getRows = (date) => admin ? data.rows(date) : data.rows(date, ...scope)
  // Admin: Overall Progress = business goals × KPI weight + average Org Fit × Org Fit weight (weights from Admin → Set up).
  // Org Fit has no monthly history, so the current average is used for every month of the trend.
  const kpiWeight = state.settings.scoring?.kpiWeight ?? 70
  const orgFit = orgFitSummary(state, cycle.id)
  const goalScoreOf = (rows) => organisationPerformance(data.goalRows(rows))
  const goalContributionOf = (goalScore) => goalScore == null ? null : goalScore * kpiWeight / 100
  const overallOf = (goalScore) => goalScore == null && orgFit.contribution == null ? null
    : (goalContributionOf(goalScore) ?? 0) + (orgFit.contribution ?? 0)
  const scoreOf = (rows) => admin ? overallOf(goalScoreOf(rows)) : performance(rows, department || team)
  const rows = getRows(month.date)
  const score = scoreOf(rows)
  const previous = months.at(-2)
  const counts = { 'On track': 0, 'At risk': 0, Behind: 0 }
  for (const { stats } of rows) counts[data.status(stats.progress)]++
  const points = months.map((item) => ({ ...item, value: item === month ? score : scoreOf(getRows(item.date)) }))
  const attention = kpisNeedingAttention(rows, data.status)
  const priorities = attention.slice(0, 3)
  const progressChart = <Panel title="Overall Progress Trend"><Trend points={points} /></Panel>
  const goals = admin ? data.goalRows(rows) : []
  const shares = department || team ? contributions(state, rows, team, month.date) : []
  const contributionPanel = <Panel title={team ? 'Contribution to Department & Organisation' : 'Contribution to Organisational KPIs'}>
    <Table columns={['KPI', 'Contribution', 'Achievement']} rows={shares.map(({ id, kpi, label, share, score }) => [id,
      <span className="pd-contribution"><Network size={19} aria-hidden="true" /><span>{kpi.name}<small>{label}</small></span></span>,
      percent(share), <Achievement score={score} />,
    ])} />
  </Panel>

  const scoreMetric = <Metric icon={Target} label="Overall Progress" value={percent(score)} strong />
  const kpiMetric = <Metric icon={Layers3} color="violet" label={admin || department || team ? 'KPIs' : 'My KPIs'} value={rows.length} />

  if (admin) {
    const goalScore = goalScoreOf(rows)
    const goalContribution = goalContributionOf(goalScore)
    return <>
      <div className="pd-metrics">
        {scoreMetric}
        <Metric icon={Flag} color="green" label="Contribution from Business Goals" value={percent(goalContribution)}
          sub={'of ' + kpiWeight + '% · goals ' + percent(goalScore) + ' achieved'} />
        <Metric icon={HeartHandshake} color="violet" label="Organizational Fit" value={percent(orgFit.contribution)}
          sub={orgFit.average === null ? 'No ratings yet' : 'of ' + orgFit.weight + '% · ' + percent(orgFit.average) + ' average fit'} />
        <Metric icon={CalendarDays} label="KPIs needing attention" value={attention.length} onClick={(event) => {
          attentionButton.current = event.currentTarget
          setAttentionOpen(true)
        }} />
      </div>
      {attentionOpen && <KpiAttentionDialog rows={attention} goals={goals} onClose={() => {
        setAttentionOpen(false)
        attentionButton.current?.focus()
      }} />}
      <div className="pd-admin-columns">
        <div>
          {progressChart}
          <Panel title="Department Performance">
            <Table columns={['Department', 'KPIs', 'Achievement', 'Status', 'Trend']} rows={state.departments.map((item) => {
              const scoped = (date) => data.rows(date, 'department', [item.id])
              const current = scoped(month.date)
              const score = performance(current)
              return [item.id, item.name, current.length, <Achievement score={score} />, <Status status={data.status(score)} />,
                <Change current={score} previous={previous ? performance(scoped(previous.date)) : null} month={previous} />]
            })} />
          </Panel>
        </div>
        <div>
          <Panel title="Strategic Goals (Organisation)" to="/goals" link="View all goals">
            <Table columns={['Goal', 'Progress']} rows={goals.map(({ id, name, score }) => [id, <span className="pd-contribution"><Flag size={19} aria-hidden="true" /><Link to={'/goals/' + id}>{name}</Link></span>, <Achievement score={score} />])} />
          </Panel>
          <Panel title="Top Organisation KPIs" to="/kpis" link="View all KPIs"><KpiTable rows={[...rows].sort((a, b) => b.stats.progress - a.stats.progress).slice(0, 3)} compact /></Panel>
          <Panel title="Key Management Actions Required" icon={Target} to="/reports" link="View details"><ActionsTable items={managementActions(goals, rows, data.status, month.date)} /></Panel>
        </div>
      </div>
    </>
  }

  const title = department ? 'KPI Performance (Department)' : team ? 'Team KPI Performance' : 'My KPI Performance'
  const pending = rows.filter(({ stats }) => stats.progress < 100).length
  return <>
    <div className="pd-metrics">
      <Metric identity icon={department ? Building2 : team ? UsersRound : UserRound} label={department ? 'Department' : team ? 'Team' : 'Welcome,'}
        value={department ? managedDepartments.map(({ name }) => name).join(', ') || 'Unassigned' : team ? managedTeams.map(({ name }) => name).join(', ') || 'Unassigned' : user.name} />
      {scoreMetric}{kpiMetric}
      {(department || team) && <Metric icon={UsersRound} label="Team Members" value={members.length} />}
      {!department && !team && <Metric icon={CalendarDays} label="KPIs below target" value={pending} />}
    </div>
    <div className={'pd-pair ' + (department || team ? 'pd-manager-top' : 'pd-staff-top')}>
      <Panel title={title}><KpiTable rows={rows} status={data.status} /></Panel>
      {department || team ? contributionPanel : <Panel title="Overall Performance"><Donut value={score} counts={counts} /></Panel>}
    </div>
    <div className="pd-pair pd-bottom">
      {progressChart}
      {team ? <Panel title="Individual Performance (Team Members)" to="/reports?tab=individuals" link="View team details">
        <Table columns={['Team Member', 'KPI Achievement', 'Status']} rows={members.map((person) => {
          const score = performance(data.rows(month.date, 'individual', [person.id]), false)
          return [person.id, <Link to={'/reports/person/' + person.id}>{person.name}</Link>, <Achievement score={score} />, <Status status={data.status(score)} />]
        })} />
      </Panel> : department ? <Panel title="Key Priorities & Actions" icon={Target}><Actions rows={priorities} status={data.status} user={user} /></Panel>
        : <Panel title="My Current Actions" icon={CalendarDays}><Actions rows={rows} personal /></Panel>}
    </div>
    {team && <Panel title="Key Actions" icon={Target} className="pd-team-actions"><Actions rows={priorities} team /></Panel>}
  </>
}
