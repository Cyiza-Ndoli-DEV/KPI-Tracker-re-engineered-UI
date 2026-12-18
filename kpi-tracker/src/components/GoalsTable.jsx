import { Fragment } from 'react'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { useStore } from '../store'
import { GoalStatus, Badge, Progress, navigate, toneFor, ScoreDot } from './ui'
import { goalKpis, goalProgress, kpiProgress, currentPeriod, goalStartCheck, KPI_TYPES } from '../lib/calc'
import { fmtRange, fmtPct } from '../lib/utils'
import { valueLabel } from './KpiWidgets'
import { AllocRows, KpiIcon, Toggle, useOpenState } from './Hierarchy'
import DepthControl, { RANK } from './DepthControl'
import { useState } from 'react'

/**
 * Organization goals as a table: each goal is tracked on its own (100%).
 * Expand a goal to see the KPIs attached to it, and a KPI to see who contributes (department → team → person).
 */
/**
 * selection (optional): { selected: Set of goal ids, onChange(nextSet) }. Shows a checkbox per goal; only goals
 * that pass every start check can be ticked, so "select all" picks exactly the goals that can be activated.
 */
export default function GoalsTable({ goals, deep = true, selection }) {
  const { state } = useStore()
  // goals start open (their KPIs visible); KPI hierarchies start closed
  const { isOpen, toggle, setAll } = useOpenState((id) => id.startsWith('g:'))
  const [depthTo, setDepthTo] = useState('kpi')
  const kpiIds = goals.flatMap((g) => goalKpis(state, g.id).map((k) => `k:${k.id}`))
  const goalIds = goals.map((g) => `g:${g.id}`)
  const showTo = (v) => {
    setDepthTo(v)
    setAll(goalIds, RANK[v] >= RANK.kpi)
    setAll(kpiIds, RANK[v] >= RANK.department)
  }
  const allOpen = goalIds.every(isOpen) && (!deep || kpiIds.every(isOpen))
  const startable = selection ? goals.filter((g) => goalStartCheck(state, g).ok).map((g) => g.id) : []
  const allSelected = startable.length > 0 && startable.every((id) => selection.selected.has(id))
  const someSelected = startable.some((id) => selection?.selected.has(id))
  const toggleGoal = (id) => {
    const next = new Set(selection.selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selection.onChange(next)
  }
  const cols = selection ? 9 : 8
  return (
    <>
      <div className="row table-toolbar">
        {deep && <DepthControl value={depthTo} onChange={showTo} />}
        <div className="spacer" />
        <button className="btn ghost sm" onClick={() => (allOpen ? setAll([...goalIds, ...kpiIds], false) : setAll([...goalIds, ...(deep ? kpiIds : [])], true))}>
          {allOpen ? <><ChevronsDownUp size={14} /> Collapse all</> : <><ChevronsUpDown size={14} /> Expand all</>}
        </button>
      </div>
      <table className="table goals-table">
        <colgroup>{selection && <col style={{ width: 36 }} />}<col style={{ width: '30%' }} /><col style={{ width: '8%' }} /><col style={{ width: '9%' }} /><col style={{ width: '11%' }} /><col style={{ width: '13%' }} /><col style={{ width: '12%' }} /><col style={{ width: '8%' }} /><col style={{ width: '9%' }} /></colgroup>
        <thead>
          <tr>
            {selection && (
              <th>
                <input type="checkbox" aria-label="Select all goals that can be activated" checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected }}
                  disabled={!startable.length} title={startable.length ? 'Select all goals that can be activated' : 'No goal here can be activated'}
                  onChange={() => selection.onChange(allSelected ? new Set() : new Set(startable))} />
              </th>
            )}
            <th>{deep ? 'Goal / KPI / contributor' : 'Goal / KPI'}</th>
            <th>Type</th>
            <th>Status</th>
            <th>Period</th>
            <th className="right">Contribution / share</th>
            <th className="right">Achieved / target</th>
            <th>Progress</th>
            <th className="right">Adds to goal</th>
          </tr>
        </thead>
        {goals.map((g, i) => {
          const p = goalProgress(state, g)
          const ks = goalKpis(state, g.id)
          const gOpen = isOpen(`g:${g.id}`)
          return (
            <tbody key={g.id} className="goal-group">
              <tr className="clickable goal-row" onClick={() => navigate(`/goals/${g.id}`)}>
                {selection && (() => {
                  const check = goalStartCheck(state, g)
                  const why = check.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')
                  return (
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${g.name}`} checked={selection.selected.has(g.id)} disabled={!check.ok}
                        title={check.ok ? 'Select to activate' : g.status === 'running' ? 'Already running' : `Cannot activate yet. Missing: ${why}`}
                        onChange={() => toggleGoal(g.id)} />
                    </td>
                  )
                })()}
                <td>
                  <div className="row gap-6">
                    <Toggle open={gOpen} onClick={() => toggle(`g:${g.id}`)} disabled={!ks.length} />
                    <span className="goal-no">{i + 1}</span>
                    <div className="bold">{g.name}</div>
                  </div>
                </td>
                <td><Badge tone="blue">{KPI_TYPES[g.type].label}</Badge></td>
                <td><GoalStatus status={g.status} /></td>
                <td className="small muted nowrap">{fmtRange(g.startDate, g.endDate)}</td>
                <td className="right"><span className="badge navy">100%</span></td>
                <td className="right small muted nowrap">{ks.length} KPI{ks.length === 1 ? '' : 's'}</td>
                <td><ScoreDot value={p} /></td>
                <td className="right small muted">goal total</td>
              </tr>
              {gOpen && ks.length === 0 && (
                <tr><td colSpan={cols}><div className="small muted" style={{ paddingLeft: 58 }}>No KPIs attached to this goal yet.</div></td></tr>
              )}
              {gOpen &&
                ks.map((k) => {
                  const kp = kpiProgress(state, k)
                  const per = currentPeriod(state, k.id)
                  const kOpen = deep && isOpen(`k:${k.id}`)
                  return (
                    <Fragment key={k.id}>
                      <tr className="clickable kpi-row" onClick={() => navigate(`/kpis/${k.id}`)}>
                        {selection && <td />}
                        <td>
                          <div className="row gap-6" style={{ paddingLeft: 26 }}>
                            <Toggle open={kOpen} onClick={() => toggle(`k:${k.id}`)} disabled={!deep} />
                            <KpiIcon />
                            <span className="semi">{k.name}</span>
                          </div>
                        </td>
                        <td className="small muted nowrap">KPI · {KPI_TYPES[k.type].label}</td>
                        <td />
                        <td className="tiny muted">{per ? fmtRange(per.startDate, per.endDate) : '—'}</td>
                        <td className="right small nowrap"><b>{k.weight}%</b> <span className="muted">to goal</span></td>
                        <td className="right mono small nowrap">{valueLabel(k, kp.current)} / {k.type === 'completion' ? '100%' : valueLabel(k, kp.target)}</td>
                        <td><ScoreDot value={kp.progress} /></td>
                        <td className="right mono small bold">+{fmtPct((kp.progress * k.weight) / 100, 1)}</td>
                      </tr>
                      {kOpen && <AllocRows key={depthTo} kpi={k} period={per} indent={56} maxLevel={RANK[depthTo] > RANK.kpi ? depthTo : 'individual'} />}
                    </Fragment>
                  )
                })}
            </tbody>
          )
        })}
      </table>
    </>
  )
}
