import { currentUserId, useStore } from '../store'
import { useEffect, useState } from 'react'
import { CalendarClock, PencilLine, Star, Trash2, Users } from 'lucide-react'
import { Avatar, Badge, Field, Modal, ScoreDot, Tabs, useFeedback } from '../components/ui'
import { assignedRatingSections, changedRatingSections, criterionPoints, defaultRatingSetup, ratingCategoryType, ratingDirections, ratingHistory, ratingSection, ratingSetupError, ratingStatus, starPoints, validRatings } from '../lib/orgFit'
import { band, byId, personScore } from '../lib/calc'
import { fmtDate, fmtPct, uid } from '../lib/utils'
import KeeperTestResponses from './KeeperTestResponses'

/** Organizational Fit scores — its own page in the side menu (moved out of Admin Settings). */
export default function OrgFit() {
  const { state } = useStore()
  const cycle = byId(state.cycles, state.viewCycleId)
  const setup = state.orgFitSetup?.[cycle?.id] ?? defaultRatingSetup
  const [adminTab, setAdminTab] = useState('Categories')
  const [personalTab, setPersonalTab] = useState('assignments')
  const [, refresh] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => refresh((tick) => tick + 1), 30000)
    return () => clearInterval(timer)
  }, [])
  const status = ratingStatus(setup)
  if (!cycle) return null
  return (
    <div className="col gap-20">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>{state.role === 'admin' ? 'Organizational Fit' : 'Ratings'}</h1>
        </div>
      </div>
      {state.role === 'admin'
        ? <AdminRatings key={cycle.id} cycle={cycle} setup={setup} status={status} tab={adminTab} setTab={setAdminTab} />
        : <>
          <div className="card" style={{ padding: '0 12px' }}>
            <Tabs value={personalTab} onChange={setPersonalTab} tabs={[
              { key: 'assignments', label: 'Rate colleagues' },
              { key: 'results', label: 'My results' },
            ]} />
          </div>
          {personalTab === 'assignments'
            ? <PersonalRatings key={cycle.id + ':' + currentUserId(state)} cycle={cycle} setup={setup} status={status} />
            : <MyRatingResults key={cycle.id + ':' + currentUserId(state)} cycle={cycle} />}
        </>}
    </div>
  )
}

const adminTabs = ['Categories', 'Schedule', 'Scores', 'Keeper Test responses']

function AdminRatings({ cycle, setup, status, tab, setTab }) {
  return (
    <>
      <nav className="row wrap gap-6" aria-label="Organizational Fit sections">
        {adminTabs.map((name) => <button key={name} type="button" className={'btn ' + (tab === name ? 'primary' : '')}
          aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
      </nav>
      {tab === 'Categories' && <RatingCategories cycle={cycle} setup={setup} />}
      {tab === 'Schedule' && <RatingSetup cycle={cycle} saved={setup} status={status} />}
      {tab === 'Scores' && <OrgFitPanel cycle={cycle} />}
      {tab === 'Keeper Test responses' && <KeeperTestResponses cycle={cycle} />}
    </>
  )
}

function RatingCategories({ cycle, setup }) {
  const { state, updateRatingSetup } = useStore()
  const { toast } = useFeedback()
  const [editor, setEditor] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const entries = Object.entries(setup.categories)
  const hasRatings = (next) => {
    const sections = changedRatingSections(setup, next)
    return Object.values(state.orgFitSubmissions?.[cycle.id] || {}).some((submissions) =>
      sections.some((section) => submissions[section]))
  }

  function save(next, message) {
    const error = ratingSetupError(next, state.settings.scoring?.orgFitWeight)
    if (error) return toast(error, 'error')
    updateRatingSetup(cycle.id, next)
    toast(message)
    setEditor(null)
    setDeleting(null)
  }

  const removeCategory = deleting ? { ...setup, categories: Object.fromEntries(entries.filter(([key]) => key !== deleting)) } : null
  if (removeCategory && entries.length === 1) removeCategory.enabled = false

  return (
    <section className="card">
      <div className="card-head">
        <h3>Rating categories</h3>
        <div className="spacer" />
        <button type="button" className="btn primary sm" onClick={() => setEditor({
          id: uid('rc'), category: { name: '', type: '', points: 5, dimensions: [['', '']] },
        })}>Add category</button>
      </div>
      {entries.length ? <div className="scroll-x"><table className="table">
        <thead><tr><th>Category</th><th>Who rates whom</th><th>Criteria</th><th>Points</th><th>Actions</th></tr></thead>
        <tbody>{entries.map(([id, category]) => (
          <tr key={id}>
            <td className="semi">{category.name}</td>
            <td>{ratingDirections[ratingCategoryType(id, category)]}</td>
            <td>{category.dimensions.length}</td>
            <td>{category.points}</td>
            <td><div className="row gap-6">
              <button className="btn primary icon sm" title="Edit category" aria-label={'Edit ' + category.name} onClick={() => setEditor({ id, category })}><PencilLine size={14} aria-hidden="true" /></button>
              <button className="btn danger icon sm" title="Delete category" aria-label={'Delete ' + category.name} onClick={() => setDeleting(id)}><Trash2 size={14} aria-hidden="true" /></button>
            </div></td>
          </tr>
        ))}</tbody>
      </table></div> : <p className="rating-availability muted">No rating categories</p>}
      {editor && <CategoryEditor setup={setup} editor={editor} hasRatings={hasRatings} onClose={() => setEditor(null)}
        onSave={(next) => save(next, 'Rating category saved')} />}
      {deleting && <Modal title={'Delete ' + setup.categories[deleting].name + '?'} onClose={() => setDeleting(null)} footer={
        <>
          <button className="btn" onClick={() => setDeleting(null)}>Cancel</button>
          <button className="btn danger-solid icon" title="Confirm delete" aria-label="Confirm delete category" onClick={() => save(removeCategory, 'Rating category deleted')}><Trash2 size={16} aria-hidden="true" /></button>
        </>
      }>
        <p>This removes the category from this cycle and recalculates scores.</p>
        {hasRatings(removeCategory) && <p>Existing submissions for this category will be archived.</p>}
        {entries.length === 1 && setup.enabled && <p>Submissions will turn off until another category is added and ratings are enabled again.</p>}
      </Modal>}
    </section>
  )
}

function CategoryEditor({ setup, editor, hasRatings, onSave, onClose }) {
  const { state } = useStore()
  const templates = Object.entries(defaultRatingSetup.categories)
  const [category, setCategory] = useState(() => {
    const template = templates.find(([, { name }]) => name === editor.category.name)
    return template ? { ...editor.category, type: template[0] } : editor.category
  })
  const type = ratingCategoryType(editor.id, category)
  const editing = Boolean(setup.categories[editor.id])
  const next = { ...setup, categories: { ...setup.categories, [editor.id]: category } }
  const error = ratingSetupError(next, state.settings.scoring?.orgFitWeight)
  const replacing = hasRatings(next)
  return (
    <Modal title={setup.categories[editor.id] ? 'Edit category' : 'Add category'} size="lg" onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={Boolean(error)} onClick={() => onSave(next)}>Save category</button>
      </>
    }>
      <div className="col gap-12">
        <label className="col gap-6 small">Rating category
          <select className="input" value={category.name} onChange={(event) => {
            const match = templates.find(([, { name }]) => name === event.target.value)
            if (!match) {
              const name = event.target.value
              setCategory({ ...category, name, type: name ? ratingCategoryType(editor.id, editor.category) : '' })
              return
            }
            const [key, template] = match
            setCategory({ ...category, ...(editing ? { name: template.name } : template), type: key })
          }}>
            <option value="">Select category</option>
            {editing && !Object.values(defaultRatingSetup.categories).some(({ name }) => name === editor.category.name) && <option>{editor.category.name}</option>}
            {Object.values(defaultRatingSetup.categories).map(({ name }) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="col gap-6 small">Who rates whom
          <input className="input" value={ratingDirections[type] ?? ''} placeholder="Select a rating category" readOnly />
        </label>
        <div className="rating-settings-grid">
          <label className="col gap-6 small">Category points
            <input className="input" type="number" min="1" step="1" value={category.points || ''} onChange={(event) => setCategory({ ...category, points: Number(event.target.value) })} />
          </label>
        </div>
        {category.dimensions.map(([name, description, points], index) => {
          const changeCriterion = (nextCriterion) => setCategory((current) => ({
            ...current, dimensions: current.dimensions.map((criterion, i) => i === index ? nextCriterion : criterion),
          }))
          return (
            <div className="rating-settings-grid" key={index}>
              <label className="col gap-6 small">Criterion {index + 1}
                <input className="input" value={name} onChange={(event) => changeCriterion([event.target.value, description, points])} />
              </label>
              <label className="col gap-6 small">Criterion points
                <input className="input" type="number" min="0" step="any" value={points ?? ''}
                  placeholder={formatRatingPoints(criterionPoints(category, index))}
                  onChange={(event) => changeCriterion([name, description, event.target.value === '' ? null : Number(event.target.value)])} />
              </label>
              <button className="btn danger icon sm" title="Delete criterion" aria-label={'Delete criterion ' + (index + 1)} disabled={category.dimensions.length === 1}
                onClick={() => setCategory({ ...category, dimensions: category.dimensions.filter((_, i) => i !== index) })}><Trash2 size={14} aria-hidden="true" /></button>
            </div>
          )
        })}
        <div><button className="btn sm" onClick={() => setCategory({ ...category, dimensions: [...category.dimensions, ['', '']] })}>Add criterion</button></div>
        {error && <p className="small" role="alert">{error}</p>}
        {replacing && <p className="small" role="status">Saving these changes archives existing submissions for this category. Reviewers will need to rate it again.</p>}
      </div>
    </Modal>
  )
}

function RatingSetup({ cycle, saved, status }) {
  const { state, updateRatingSetup } = useStore()
  const { toast } = useFeedback()
  const [draft, setDraft] = useState(saved)
  const error = ratingSetupError(draft, state.settings.scoring?.orgFitWeight)
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)

  return (
    <form className="card rating-schedule" onSubmit={(event) => {
      event.preventDefault()
      if (!changed || error) return
      updateRatingSetup(cycle.id, draft)
      toast('Rating settings saved')
    }}>
      <div className="card-head rating-schedule-head">
        <div className="rating-schedule-icon"><CalendarClock size={22} aria-hidden="true" /></div>
        <div>
          <h3>Rating schedule</h3>
          <div className="small muted">{cycle.name}</div>
        </div>
        <div className="spacer" />
        <div role="status">
          <Badge tone={status === 'Open' ? 'green' : status === 'Scheduled' ? 'amber' : 'red'} dot>{status === 'Off' ? 'Ratings off' : status}</Badge>
        </div>
      </div>
      <div className="rating-setup col gap-20">
        <label className="rating-schedule-switch">
          <span className="semi">Enable rating submissions</span>
          <input className="rating-switch" type="checkbox" role="switch" checked={draft.enabled}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} />
        </label>
        <div className="rating-schedule-dates">
          <Field label="Start date" htmlFor="rating-start-date">
            <div className="rating-date-input" data-empty={!draft.startDate}>
              <input id="rating-start-date" className="input" type="date" name="startDate" value={draft.startDate}
                onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} />
              <span aria-hidden="true">Start date</span>
            </div>
          </Field>
          <Field label="End date" htmlFor="rating-end-date">
            <div className="rating-date-input" data-empty={!draft.endDate}>
              <input id="rating-end-date" className="input" type="date" name="endDate" value={draft.endDate} aria-invalid={Boolean(error)}
                aria-describedby={error ? 'rating-schedule-error' : undefined} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} />
              <span aria-hidden="true">End date</span>
            </div>
          </Field>
        </div>
        {error && <p className="small rating-schedule-error" id="rating-schedule-error" role="alert">{error}</p>}
      </div>
      <div className="row rating-schedule-actions">
        <button type="submit" className="btn primary" disabled={!changed || Boolean(error)}>Save schedule</button>
      </div>
    </form>
  )
}

const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (month) => month ? monthFormat.format(new Date(month + '-01T00:00:00Z')) : 'Undated ratings'

const resultCategory = ({ section, category }) =>
  Object.keys(defaultRatingSetup.categories).find((key) => defaultRatingSetup.categories[key].name === category.name) ??
  ratingCategoryType(section.split(':')[0], category)

function OrgFitPanel({ cycle }) {
  const { state } = useStore()
  const [q, setQ] = useState('')
  const [month, setMonth] = useState('all')
  const [department, setDepartment] = useState('all')
  const [team, setTeam] = useState('all')
  const [submission, setSubmission] = useState('all')
  const [selected, setSelected] = useState(null)
  const [categoryTab, setCategoryTab] = useState('all')
  const history = ratingHistory(state, cycle.id).filter(({ section, category }) =>
    section !== 'keeperSelf' && ratingCategoryType(section.split(':')[0], category) !== 'keeperLead')
  const months = [...new Set(history.map((entry) => entry.month))].sort().reverse()
  const monthlyRatings = month === 'all' ? history : history.filter((entry) => entry.month === month)
  const ratings = categoryTab === 'all' ? monthlyRatings : monthlyRatings.filter((entry) => resultCategory(entry) === categoryTab)
  const ratingsByPerson = new Map()
  for (const entry of ratings) {
    if (!ratingsByPerson.has(entry.staffId)) ratingsByPerson.set(entry.staffId, [])
    ratingsByPerson.get(entry.staffId).push(entry)
  }
  const teams = state.teams.filter((t) => department === 'all' || t.departmentId === department)
  const search = q.trim().toLowerCase()
  const people = state.staff.filter((s) => {
    const rated = ratingsByPerson.has(s.id)
    if (!rated && (month !== 'all' || s.active === false || !s.departmentId)) return false
    if (department !== 'all' && s.departmentId !== department) return false
    if (team !== 'all' && s.teamId !== team) return false
    if (month === 'all' && submission !== 'all' && rated !== (submission === 'submitted')) return false
    return [s.name, s.title].some((value) => value?.toLowerCase().includes(search))
  })
  return (
    <div className="card">
      <div className="card-head">
        <Users size={18} color="var(--blue-600)" /><h3>Organizational Fit scores · {cycle.name}</h3>
      </div>
      <div className="card-body">
        <Tabs value={categoryTab} onChange={setCategoryTab} tabs={[
          { key: 'all', label: 'All results' },
          ...Object.entries(defaultRatingSetup.categories).map(([key, category]) => ({ key, label: category.name })),
        ]} />
      </div>
      <div className="card-pad row wrap gap-12">
        <label className="filter-field">Rating month<select className="select" value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="all">All months</option>
          {months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
        </select></label>
        <label className="filter-field">Department<select className="select" value={department} onChange={(e) => { setDepartment(e.target.value); setTeam('all') }}>
          <option value="all">All departments</option>
          {state.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
        <label className="filter-field">Team<select className="select" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="all">All teams</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        {month === 'all' && <label className="filter-field">Rating submissions<select className="select" value={submission} onChange={(e) => setSubmission(e.target.value)}>
          <option value="all">Any status</option>
          <option value="submitted">Has submissions</option>
          <option value="missing">No submissions</option>
        </select></label>}
        <label className="filter-field">Search people<input type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="scroll-x">
        <table className="table">
          <thead><tr><th>Person</th><th>Department / team</th><th className="center">{categoryTab === 'all' ? 'Org Fit score' : 'Average rating'}</th><th>{categoryTab === 'all' ? 'Band' : 'Submissions'}</th><th>Details</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const sc = personScore(state, p.id, cycle.id)
              const submissions = ratingsByPerson.get(p.id) ?? []
              const stars = submissions.flatMap((entry) => entry.ratings)
              return (
                <tr key={p.id}>
                  <td><div className="row gap-6"><Avatar name={p.name} size="sm" /><div><div className="semi small">{p.name}</div><div className="tiny muted">{p.title}{sc.isLead ? ' · team lead' : ''}</div></div></div></td>
                  <td className="small">{byId(state.departments, p.departmentId)?.name}{p.teamId ? ` · ${byId(state.teams, p.teamId)?.name}` : ''}</td>
                  <td className="center">{categoryTab === 'all'
                    ? (sc.orgFit === null ? <span className="tiny muted">Not rated yet</span> : <ScoreDot value={sc.orgFit} muted />)
                    : (stars.length ? `${(stars.reduce((total, value) => total + value, 0) / stars.length).toFixed(2)} / 5` : <span className="tiny muted">Not rated yet</span>)}</td>
                  <td>{categoryTab === 'all'
                    ? (sc.final === null ? <span className="tiny muted">—</span> : <Badge tone={band(state, sc.final).tone}>{band(state, sc.final).label}</Badge>)
                    : submissions.length}</td>
                  <td><button className="btn sm" aria-label={'View ratings for ' + p.name} onClick={() => setSelected(p)}>View ratings</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!people.length && <p className="card-pad small muted">No people match these filters.</p>}
      {selected && <RatingResults employee={selected} month={month} score={categoryTab === 'all' ? personScore(state, selected.id, cycle.id) : null}
        ratings={ratingsByPerson.get(selected.id) ?? []} staff={state.staff}
        onClose={() => setSelected(null)} />}
    </div>
  )
}


function RatingResults({ employee, month, ratings, score, staff, onClose }) {
  const [tab, setTab] = useState('details')
  const sections = new Map()
  const summaries = new Map()
  for (const entry of ratings) {
    const { category, section } = entry
    const key = JSON.stringify([entry.month, section, category.name, category.dimensions])
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key).push(entry)
    const categoryKey = section.split(':')[0]
    if (!summaries.has(categoryKey)) summaries.set(categoryKey, { name: category.name, scores: [], criteria: new Map() })
    const summary = summaries.get(categoryKey)
    entry.ratings.forEach((stars, index) => {
      const [name] = category.dimensions[index]
      if (!summary.criteria.has(name)) summary.criteria.set(name, [])
      summary.criteria.get(name).push(stars)
      summary.scores.push(stars)
    })
  }
  const average = (scores) => scores.reduce((total, score) => total + score, 0) / scores.length

  return (
    <Modal title="Rating results" sub={employee.name + ' · ' + (month === 'all' ? 'All months' : monthLabel(month))} size="rating-modal" onClose={onClose}
      footer={<button className="btn" onClick={onClose}>Close</button>}>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'details', label: 'Details' }, { key: 'summary', label: 'Summary' }]} />
      {!ratings.length ? <p className="small muted">No individual ratings have been submitted for this person.</p> : tab === 'summary' ? (
        <div className="col gap-20 mt-12">
          {[...summaries].map(([key, { name, scores, criteria }]) => (
            <section key={key}>
              <div className="rating-dimension"><h3>{name}</h3><b>{average(scores).toFixed(2)} / 5 ({fmtPct(average(scores) / 5 * 100, 2)})</b></div>
              {[...criteria].map(([criterion, values]) => (
                <div className="rating-dimension" key={criterion}><span>{criterion}</span><span>{average(values).toFixed(2)} / 5</span></div>
              ))}
            </section>
          ))}
          {score && <section className="col gap-6 small">
            <p className="muted">Category rating percentage = average stars ÷ 5 × 100.</p>
            <p className="muted">Cycle Org Fit percentage = weighted rating points earned ÷ maximum points × 100.</p>
            <p><strong>Final cycle score</strong> = ({fmtPct(score.kpiPart ?? 0, 2)} KPI × {score.weights.kpiWeight}%) + ({fmtPct(score.orgFit ?? 0, 2)} Org Fit × {score.weights.orgFitWeight}%) = <strong>{fmtPct(score.final, 2)}</strong></p>
          </section>}
        </div>
      ) : (
        <div className="col gap-20">
          {[...sections].sort(([, [a]], [, [b]]) => b.month.localeCompare(a.month)).map(([key, entries]) => {
            const { category, month: submittedMonth } = entries[0]
            return <section className="col gap-10" key={key}>
              {month === 'all' && <div className="small muted">{monthLabel(submittedMonth)}</div>}
              <h3>{category.name}</h3>
              {entries.map(({ reviewerId: id, ratings }, index) => (
                <div key={id + ':' + index}>
                  <div className="semi">{byId(staff, id)?.name ?? id}{id === employee.id && ' (self)'}</div>
                  {category.dimensions.map(([name], index) => {
                    const stars = ratings[index]
                    return (
                      <div className="rating-dimension" key={index}>
                        <span>{name}</span>
                        <div>
                          <div className="rating-stars" aria-hidden="true">
                            {scale.map((word, position) => (
                              <Star key={word} size={18} color="#956100" fill={position < stars ? '#956100' : 'none'} />
                            ))}
                          </div>
                          <span className="tiny muted">{stars} of 5{scale[stars - 1] && ' · ' + scale[stars - 1]}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </section>
          })}
        </div>
      )}
    </Modal>
  )
}

function PersonalRatings({ cycle, setup, status }) {
  const { state } = useStore()
  const [editing, setEditing] = useState(null)
  const [tab, setTab] = useState(null)
  const [drafts, setDrafts] = useState({})
  const reviewer = byId(state.staff, currentUserId(state))
  const submissions = state.orgFitSubmissions?.[cycle.id]
  const assignments = state.staff.flatMap((employee) => assignedRatingSections(setup, state, reviewer, employee).map((section) => ({
    employee, section, row: submissions?.[employee.id]?.[section]?.[reviewer.id],
  })))
  assignments.sort((a, b) => Number(b.employee.id === reviewer.id) - Number(a.employee.id === reviewer.id))
  const tabs = Object.entries(setup.categories).map(([key, category]) => {
    const rows = assignments.filter((assignment) => assignment.section === key)
    return { key, label: category.name, count: rows.filter(({ row }) => !row).length }
  })
  const selected = tabs.find(({ key }) => key === tab) ?? tabs.find(({ count }) => count > 0) ?? tabs[0]
  const selectedAssignments = assignments.filter(({ section }) => section === selected?.key)

  return (
    <div className="card">
      <div className="card-head">
        <Users size={18} color="var(--blue-600)" /><h3>My rating assignments · {cycle.name}</h3>
      </div>
      <div className="rating-availability row wrap gap-12 small" aria-live="polite">
        <Badge tone={status === 'Open' ? 'green' : status === 'Scheduled' ? 'amber' : 'gray'} dot>{status}</Badge>
        {setup.startDate && <span>Start date {fmtDate(setup.startDate)}</span>}
        {setup.endDate && <span>End date {fmtDate(setup.endDate)}</span>}
      </div>
      {selected ? (
        <>
        <div className="card-body col gap-6">
          <Tabs tabs={tabs} value={selected.key} onChange={setTab} />
        </div>
        {selectedAssignments.length ? <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Person</th><th>Assessment</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {selectedAssignments.map(({ employee, section, row }) => {
                const isSelf = employee.id === reviewer.id
                const category = ratingSection(setup, section)
                const name = isSelf ? category.name + ' self-assessment' : category.name
                const key = employee.id + ':' + section
                const action = status !== 'Open' ? 'View rating' : row ? 'Edit rating' : drafts[key] ? 'Continue' : 'Start rating'
                return (
                  <tr key={employee.id + ':' + section}>
                    <td><div className="semi">{employee.name}{isSelf && ' (you)'}</div><div className="tiny muted">{employee.title}</div></td>
                    <td>{name}</td>
                    <td><Badge tone={row ? 'green' : drafts[key] ? 'amber' : 'gray'}>{row ? 'Submitted' : drafts[key] ? 'In progress' : 'Pending'}</Badge></td>
                    <td>{(status === 'Open' || row) && <button className="btn sm" aria-label={action + ' for ' + employee.name}
                      onClick={() => setEditing({ employee, section, name, row, key })}>{action}</button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div> : <p className="card-body muted small">No assignments in this category.</p>}
        </>
      ) : <p className="muted small" style={{ padding: 16 }}>You have no rating assignments for this cycle.</p>}
      {editing && <RatingForm cycle={cycle} setup={setup} status={status} assignment={editing}
        draft={drafts[editing.key]} onDraft={(values) => setDrafts((current) => ({ ...current, [editing.key]: values }))} onClose={() => setEditing(null)} />}
    </div>
  )
}

const scale = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']
const formatRatingPoints = new Intl.NumberFormat('en', { maximumSignificantDigits: 8 }).format

function RatingForm({ cycle, setup, status, assignment, draft, onDraft, onClose }) {
  const { submitOrgFitRatings } = useStore()
  const { toast } = useFeedback()
  const { employee, section, name, row } = assignment
  const category = ratingSection(setup, section)
  const { dimensions } = category
  const readOnly = status !== 'Open'
  const values = (readOnly ? row : draft || row) ?? Array(dimensions.length).fill('')

  return (
    <Modal size="rating-modal" title={name} sub={`You’re rating ${employee.name} · ${cycle.name}`} onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</button>
        {!readOnly && <button className="btn primary" disabled={!validRatings(setup, section, values)} onClick={() => {
          if (ratingStatus(setup) !== 'Open') {
            toast('The rating window has closed.', 'warn')
            return
          }
          submitOrgFitRatings(cycle.id, employee.id, section, values)
          onDraft(undefined)
          toast('Rating submitted')
          onClose()
        }}>Submit rating</button>}
      </>
    }>
      <div>
        {ratingCategoryType(section.split(':')[0], category) === 'supervisor' && <p className="small muted">Admins can see your name and answers.</p>}
        {dimensions.map(([label, description], index) => (
          <div className="rating-dimension" key={index}>
            <div>
              <div className="semi">{label}</div>
              {description && <div className="small muted">{description}</div>}
            </div>
            <div>
              <div className="rating-stars rating-stars-labeled" role="radiogroup" aria-label={label}>
                {scale.map((word, position) => {
                  const value = position + 1
                  const points = formatRatingPoints(starPoints(criterionPoints(category, index), value))
                  return (
                    <label className="rating-star" key={word} title={word}>
                      <input type="radio" name={section + '-rating-' + index}
                        aria-label={value + ' of 5, ' + word + ', ' + points + ' points'}
                        checked={values[index] === value} disabled={readOnly}
                        onChange={() => onDraft(values.map((rating, i) => i === index ? value : rating))} />
                      <Star size={20} fill={value <= values[index] ? 'currentColor' : 'none'} aria-hidden="true" />
                      <span className="rating-star-word" aria-hidden="true">{word}</span>
                      <span className="rating-star-word" aria-hidden="true">{points} pts</span>
                    </label>
                  )
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}

// Peer and upward feedback is only shown as an average, and only once this many people have rated,
// so no single colleague's answers can be read from the summary.
const MIN_ANONYMOUS_RATINGS = 2

const SOURCE_LABEL = {
  team: 'From your teammates',
  beliefs: 'From your supervisors',
  supervisor: 'From the staff you supervise',
}

function Stars({ value }) {
  return (
    <span className="rating-stars" aria-hidden="true">
      {scale.map((word, position) => (
        <Star key={word} size={16} color="#956100" fill={position < Math.round(value) ? '#956100' : 'none'} />
      ))}
    </span>
  )
}

/** A staff member's own rating results: supervisor ratings in full, everything else as anonymous averages. */
function MyRatingResults({ cycle }) {
  const { state } = useStore()
  const me = byId(state.staff, currentUserId(state))
  const score = personScore(state, me.id, cycle.id)
  const received = ratingHistory(state, cycle.id).filter((entry) => entry.staffId === me.id &&
    entry.section !== 'keeperSelf' && ratingCategoryType(entry.section.split(':')[0], entry.category) !== 'keeperLead')

  const groups = new Map()
  for (const entry of received) {
    const type = ratingCategoryType(entry.section.split(':')[0], entry.category)
    if (!groups.has(entry.section)) groups.set(entry.section, { type, category: entry.category, others: [], self: null })
    const group = groups.get(entry.section)
    group.category = entry.category
    if (entry.reviewerId === me.id) group.self = entry
    else group.others.push(entry)
  }
  const average = (values) => values.reduce((total, value) => total + value, 0) / values.length
  const criterionAverage = (entries, name) => {
    const values = entries.flatMap(({ category, ratings }) => {
      const index = category.dimensions.findIndex(([criterion]) => criterion === name)
      return index >= 0 && ratings[index] ? [ratings[index]] : []
    })
    return values.length ? average(values) : null
  }
  const supervisorRatings = received.filter((entry) => entry.reviewerId !== me.id &&
    ratingCategoryType(entry.section.split(':')[0], entry.category) === 'beliefs')
    .sort((a, b) => b.month.localeCompare(a.month))

  return (
    <div className="col gap-20">
      <div className="card card-pad row wrap gap-20" style={{ alignItems: 'center' }}>
        <div className="row gap-10">{score.orgFit === null ? <span className="small muted">Not scored yet</span> : <ScoreDot value={score.orgFit} />}
          <div><div className="semi">Organizational Fit score</div><div className="tiny muted">{cycle.name}</div></div></div>
        <div className="row gap-10"><Users size={20} color="var(--blue-600)" />
          <div><div className="semi">{received.filter((entry) => entry.reviewerId !== me.id).length} rating{received.filter((entry) => entry.reviewerId !== me.id).length === 1 ? '' : 's'} received</div>
            <div className="tiny muted">Teammates’ ratings are shown only as averages</div></div></div>
      </div>

      <section className="card">
        <div className="card-head"><Star size={18} color="var(--blue-600)" /><h3>Summary of my ratings</h3></div>
        {!groups.size ? <p className="card-body small muted">Nobody has rated you in this cycle yet.</p> : (
          <div className="card-body col gap-20">
            {[...groups].map(([section, { type, category, others, self }]) => {
              const hidden = type !== 'beliefs' && others.length > 0 && others.length < MIN_ANONYMOUS_RATINGS
              const all = others.flatMap(({ ratings }) => ratings)
              return (
                <section key={section} className="col gap-6">
                  <div className="rating-dimension">
                    <h3>{category.name}</h3>
                    {others.length > 0 && !hidden && <b>{average(all).toFixed(2)} / 5 ({fmtPct(average(all) / 5 * 100, 0)})</b>}
                  </div>
                  <div className="small muted">{SOURCE_LABEL[type]} · {others.length} rating{others.length === 1 ? '' : 's'}{self ? ' · plus your self-assessment' : ''}</div>
                  {hidden && <p className="small muted">Results appear once at least {MIN_ANONYMOUS_RATINGS} people have rated you, so no single rating can be identified.</p>}
                  <table className="table">
                    <thead><tr><th>Criterion</th><th>{SOURCE_LABEL[type]}</th>{self && <th>Your self-assessment</th>}</tr></thead>
                    <tbody>{category.dimensions.map(([name]) => {
                      const avg = hidden ? null : criterionAverage(others, name)
                      const mine = self ? criterionAverage([self], name) : null
                      return (
                        <tr key={name}>
                          <td>{name}</td>
                          <td>{avg === null ? <span className="tiny muted">—</span> : <span className="row gap-6"><Stars value={avg} /><span className="small">{avg.toFixed(2)} / 5</span></span>}</td>
                          {self && <td>{mine === null ? '—' : <span className="row gap-6"><Stars value={mine} /><span className="small">{mine} / 5</span></span>}</td>}
                        </tr>
                      )
                    })}</tbody>
                  </table>
                </section>
              )
            })}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head"><Users size={18} color="var(--blue-600)" /><h3>How my supervisors rated me</h3></div>
        {!supervisorRatings.length ? <p className="card-body small muted">None of your supervisors has rated you in this cycle yet.</p> : (
          <div className="card-body col gap-20">
            {supervisorRatings.map((entry) => (
              <section key={entry.reviewerId + ':' + entry.section + ':' + entry.month} className="col gap-6">
                <div className="rating-dimension">
                  <div><div className="semi">{byId(state.staff, entry.reviewerId)?.name ?? 'Supervisor'}</div>
                    <div className="tiny muted">{byId(state.staff, entry.reviewerId)?.title} · {entry.category.name} · {monthLabel(entry.month)}</div></div>
                  <b>{average(entry.ratings).toFixed(2)} / 5</b>
                </div>
                {entry.category.dimensions.map(([name], index) => (
                  <div className="rating-dimension" key={name}>
                    <span>{name}</span>
                    <span className="row gap-6"><Stars value={entry.ratings[index]} /><span className="tiny muted">{entry.ratings[index]} of 5 · {scale[entry.ratings[index] - 1]}</span></span>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
