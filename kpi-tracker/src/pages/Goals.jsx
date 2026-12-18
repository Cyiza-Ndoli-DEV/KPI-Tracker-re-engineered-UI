import { useState } from 'react'
import { Target, Wand2, FileClock, Play } from 'lucide-react'
import { useStore } from '../store'
import { Link, Empty, SearchField, useFeedback } from '../components/ui'
import GoalsTable from '../components/GoalsTable'
import { byId, cycleGoals, goalStartCheck, KPI_TYPES } from '../lib/calc'
const goalStatuses = { ready: 'Ready', running: 'Running', stopped: 'Stopped', draft: 'Draft' }

export default function Goals() {
  const { state, startGoals } = useStore()
  const { toast, confirm } = useFeedback()
  const [selected, setSelected] = useState(() => new Set())
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const cycle = byId(state.cycles, state.viewCycleId)
  if (!cycle) return <Empty title="No review cycle selected" />
  const goals = cycleGoals(state, cycle.id)
  const query = search.trim().toLowerCase()
  const filtered = goals.filter((goal) => (status === 'all' || goal.status === status) &&
    (type === 'all' || goal.type === type) && goal.name.toLowerCase().includes(query))
  const hasFilters = Boolean(query || status !== 'all' || type !== 'all')
  const drafts = state.drafts.filter((d) => d.cycleId === cycle.id)
  const isAdmin = state.role === 'admin'
  // only goals that are visible and can still start are activated
  const toStart = filtered.filter((g) => selected.has(g.id) && goalStartCheck(state, g).ok)
  const activate = async () => {
    const names = toStart.map((g) => g.name)
    if (!(await confirm({
      title: `Start ${names.length} goal${names.length > 1 ? 's' : ''}?`,
      message: `${names.join(', ')} will start running. People can record results from today.`,
      okLabel: 'Start goals',
    }))) return
    startGoals(toStart.map((g) => g.id))
    setSelected(new Set())
    toast(`${names.length} goal${names.length > 1 ? 's are' : ' is'} now running.`)
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Goals</h1>
        </div>
        <div className="spacer" />
        {isAdmin && drafts.length > 0 && <Link to="/drafts" className="btn secondary"><FileClock size={16} /> {drafts.length} draft{drafts.length > 1 ? 's' : ''}</Link>}
        {isAdmin && cycle.status !== 'ended' && <Link to="/wizard" className="btn primary"><Wand2 size={16} /> Set up a goal</Link>}
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <div className="row table-toolbar filter-toolbar">
          <SearchField label="Search goals" value={search} onChange={setSearch} />
          <label className="filter-field">Status
            <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {Object.entries(goalStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="filter-field">Type
            <select className="select" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="all">All types</option>
              {Object.entries(KPI_TYPES).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </select>
          </label>
          {hasFilters && <button type="button" className="btn ghost sm" onClick={() => { setSearch(''); setStatus('all'); setType('all') }}>Clear filters</button>}
          {isAdmin && <>
            <div className="spacer" />
            <button type="button" className="btn success sm" disabled={!toStart.length} onClick={activate}
              title={toStart.length ? 'Start every selected goal' : 'Tick goals with status Ready to start them together'}>
              <Play size={14} /> Start selected{toStart.length ? ` (${toStart.length})` : ''}
            </button>
          </>}
        </div>
        {goals.length === 0 ? (
          <Empty icon={<Target />} title="No goals in this cycle" />
        ) : filtered.length === 0 ? (
          <Empty icon={<Target />} title="No goals match these filters" />
        ) : (
          <GoalsTable goals={filtered} deep={false} selection={isAdmin ? { selected, onChange: setSelected } : undefined} />
        )}
      </div>
    </div>
  )
}
