import { bandsOf, byId, cycleGoals, goalKpis, hasLeft, kpiPeriods, nodeStats, orgFitOf } from './calc'
import { daysBetween, maxISO, minISO, todayISO } from './utils'

const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function dashboardMonths(cycle) {
  if (!cycle) return []
  const today = todayISO()
  const end = today < cycle.startDate ? cycle.startDate : today < cycle.endDate ? today : cycle.endDate
  const cursor = new Date(cycle.startDate.slice(0, 7) + '-01T00:00:00Z')
  const months = []
  while (cursor.toISOString().slice(0, 7) <= end.slice(0, 7)) {
    const first = cursor.toISOString().slice(0, 10)
    const key = cursor.toISOString().slice(0, 7)
    const label = monthLabel.format(cursor)
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    const last = new Date(cursor.getTime() - 86400000).toISOString().slice(0, 10)
    months.push({ key, label, short: label.slice(0, 3), start: maxISO(first, cycle.startDate), end: minISO(last, cycle.endDate), date: minISO(last, end) })
  }
  return months
}

export function kpisNeedingAttention(rows, status) {
  return rows.flatMap((row) => {
    const label = status(row.stats.progress)
    return label === 'At risk' || label === 'Behind' ? [{ ...row, status: label }] : []
  }).sort((a, b) => a.stats.progress - b.stats.progress)
}

export function dashboardData(state, cycle) {
  const goals = cycleGoals(state, cycle.id).filter(({ status }) => status !== 'draft')
  const kpis = goals.flatMap((goal) => goalKpis(state, goal.id))
  const periods = new Map(kpis.map((kpi) => [kpi.id, kpiPeriods(state, kpi.id)]))
  const allocations = new Map()
  for (const alloc of state.allocations) {
    if (!allocations.has(alloc.periodId)) allocations.set(alloc.periodId, [])
    allocations.get(alloc.periodId).push(alloc)
  }

  function rows(date, level, ids = []) {
    return kpis.flatMap((kpi) => {
      const period = periods.get(kpi.id).findLast((p) => p.startDate <= date)
      if (!period) return []
      const nodes = level
        ? (allocations.get(period.id) || []).filter((a) => a.level === level && ids.includes(a.unitId) && !hasLeft(a, date) && (!a.joinedDate || a.joinedDate <= date))
        : [null]
      return nodes.map((alloc) => {
        const stats = nodeStats(state, kpi, period, alloc, date)
        const to = alloc ? '/kpis/' + kpi.id + '/' + alloc.id : '/kpis/' + kpi.id
        return { kpi, period, alloc, stats, to, id: alloc?.id || kpi.id }
      })
    })
  }

  function goalRows(orgRows) {
    return goals.map((goal) => ({
      ...goal,
      score: performance(orgRows.filter(({ kpi }) => kpi.goalId === goal.id)),
    }))
  }

  function status(score) {
    if (score === null) return 'Unassigned'
    const bands = bandsOf(state)
    if (score >= (bands.find((band) => band.key === 'meets')?.min ?? 70)) return 'On track'
    return score >= (bands.find((band) => band.key === 'needs')?.min ?? 50) ? 'At risk' : 'Behind'
  }

  return { rows, goalRows, status }
}

export function performance(rows, weighted = true) {
  rows = rows.filter(({ stats }) => stats.progress != null)
  const weight = ({ kpi }) => weighted ? Number(kpi.weight) || 100 : 1
  const total = rows.reduce((sum, row) => sum + weight(row), 0)
  return total ? rows.reduce((sum, row) => sum + row.stats.progress * weight(row), 0) / total : null
}

export function organisationPerformance(goals) {
  const measured = goals.filter(({ score }) => score !== null)
  return measured.length ? measured.reduce((sum, goal) => sum + goal.score, 0) / measured.length : null
}

export function contributions(state, rows, includeDepartment, date) {
  const groups = new Map()
  for (const row of rows) {
    const parent = byId(state.allocations, row.alloc.parentId)
    const scopes = [{ label: 'Organisation', alloc: null }]
    if (includeDepartment && parent?.level === 'department') scopes.unshift({ label: 'Department', alloc: parent })
    for (const { label, alloc } of scopes) {
      const id = row.kpi.id + ':' + (alloc?.id || label)
      if (!groups.has(id)) {
        groups.set(id, { id, kpi: row.kpi, label, target: nodeStats(state, row.kpi, row.period, alloc, date).target, allocationTarget: 0, rows: [] })
      }
      const group = groups.get(id)
      group.allocationTarget += row.stats.target
      group.rows.push(row)
    }
  }
  return [...groups.values()].map(({ target, allocationTarget, rows, ...group }) => ({
    ...group,
    share: group.kpi.type === 'sum' && target > 0 ? allocationTarget / target * 100 : null,
    score: group.kpi.type === 'sum' ? (allocationTarget > 0 ? rows.reduce((sum, row) => sum + row.stats.current, 0) / allocationTarget * 100 : null) : performance(rows, false),
  }))
}

/** Share of the time between start and end that has passed on `date`, 0–100: the progress expected by then. */
export function expectedProgress(start, end, date) {
  if (!start || !end || date < start) return 0
  if (date >= end) return 100
  return daysBetween(start, date) / daysBetween(start, end) * 100
}

// Progress may trail the time-based expectation by this many points before it counts as behind schedule.
const SCHEDULE_TOLERANCE = 5

/**
 * Goals and organisation KPIs that are behind schedule (progress trails the time elapsed)
 * or underperforming (At risk or Behind on the performance bands). Largest gap first, goals before KPIs.
 */
export function managementActions(goals, kpiRows, status, date) {
  const check = (kind, id, name, to, progress, start, end) => {
    if (progress == null) return []
    const expected = expectedProgress(start, end, date)
    const behindSchedule = progress < expected - SCHEDULE_TOLERANCE
    const underperforming = ['At risk', 'Behind'].includes(status(progress))
    return behindSchedule || underperforming
      ? [{ kind, id: kind + ':' + id, name, to, progress, expected, gap: expected - progress, behindSchedule, underperforming, status: status(progress), due: end }]
      : []
  }
  const items = [
    ...goals.flatMap((goal) => check('Goal', goal.id, goal.name, '/goals/' + goal.id, goal.score, goal.startDate, goal.endDate)),
    ...kpiRows.flatMap(({ kpi, period, stats, to }) => check('KPI', kpi.id, kpi.name, to, stats.progress, period.startDate, period.endDate)),
  ]
  return items.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'Goal' ? -1 : 1) || b.gap - a.gap)
}

/** Average Org Fit score of active staff who have one, and how much it adds to the final score. */
export function orgFitSummary(state, cycleId) {
  const scores = state.staff.filter((person) => person.active !== false)
    .map((person) => orgFitOf(state, person.id, cycleId)).filter((score) => score !== null)
  const weight = state.settings.scoring?.orgFitWeight ?? 30
  const average = scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null
  return { average, rated: scores.length, weight, contribution: average === null ? null : average * weight / 100 }
}
