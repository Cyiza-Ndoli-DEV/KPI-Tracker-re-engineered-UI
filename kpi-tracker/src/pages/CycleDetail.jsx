import { CalendarRange, Target, Trophy } from 'lucide-react'
import { useStore } from '../store'
import { BackLink, Empty, Link, Progress, Ring, ScoreDot } from '../components/ui'
import { byId, cycleGoals, cycleScore, goalProgress } from '../lib/calc'
import { daysBetween, fmtRange, todayISO } from '../lib/utils'

export default function CycleDetail({ id }) {
  const { state } = useStore()
  const cycle = byId(state.cycles, id)
  if (!cycle) return <Empty icon={<CalendarRange />} title="Review cycle not found" action={<BackLink to="/cycles" label="Review cycles" />} />

  const goals = cycleGoals(state, id).map((goal) => ({ goal, progress: goalProgress(state, goal) }))
  const tracked = goals.filter(({ goal }) => goal.status !== 'draft')
  const achieved = tracked.filter(({ progress }) => progress >= 100)
  const reachedTarget = new Set(achieved.map(({ goal }) => goal.id))
  const score = cycleScore(state, id)
  const today = todayISO()
  const { startDate, endDate } = cycle
  const ended = cycle.status === 'ended'
  const duration = daysBetween(startDate, endDate)
  const timelineDate = ended ? cycle.endedAt?.slice(0, 10) ?? endDate : today
  const elapsed = Math.min(duration, Math.max(0, daysBetween(startDate, timelineDate)))
  const remaining = Math.max(0, daysBetween(today, endDate))
  const untilStart = daysBetween(today, startDate) - 1
  const timeLabel = ended || remaining === 0 ? 'Cycle ended'
    : untilStart > 0 ? `Starts in ${untilStart} ${untilStart === 1 ? 'day' : 'days'}`
    : remaining === 1 ? 'Ends today' : `${remaining} days remaining`

  return (
    <div className="col gap-16">
      <div className="page-head">
        <div>
          <BackLink to="/cycles" label="Review cycles" />
          <h1>{cycle.name}</h1>
        </div>
      </div>
      <div className="grid g-3">
        <section className="card stat">
          <Ring value={score} size={72} label={tracked.length ? undefined : '—'} />
          <div>
            <h2>Overall progress</h2>
            <div className="k">{tracked.length ? 'Average progress across cycle goals' : 'No tracked goals yet'}</div>
          </div>
        </section>
        <section className="card card-pad col gap-6">
          <div className="row gap-6"><CalendarRange size={18} /><h2>{timeLabel}</h2></div>
          <div className="small muted">{fmtRange(startDate, endDate)}</div>
          <Progress value={duration > 0 ? (elapsed / duration) * 100 : 0} />
          <div className="tiny muted">{elapsed} of {duration} scheduled days elapsed</div>
        </section>
        <section className="card stat">
          <div className="icon"><Trophy size={20} /></div>
          <div>
            <h2>{achieved.length} of {tracked.length} goals achieved</h2>
            <div className="k">Goals that reached 100% of target</div>
          </div>
        </section>
      </div>
      <section className="card scroll-x">
        {goals.length ? (
          <table className="table">
            <thead>
              <tr><th scope="col">Goal</th><th scope="col">Description</th><th scope="col">Progress</th></tr>
            </thead>
            <tbody>
              {goals.map(({ goal, progress }) => (
                <tr key={goal.id}>
                  <td><Link to={`/goals/${goal.id}`} className="semi">{goal.name}</Link></td>
                  <td className="small muted" style={{ overflowWrap: 'anywhere' }}>{goal.description?.trim() || '—'}</td>
                  <td><div className="row wrap gap-6">
                    <ScoreDot value={progress} />
                    {reachedTarget.has(goal.id) && <span className="badge green">Target reached</span>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty icon={<Target />} title="No goals in this cycle" />}
      </section>
    </div>
  )
}
