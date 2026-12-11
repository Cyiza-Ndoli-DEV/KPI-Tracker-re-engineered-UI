const legacyKeeper = [
  ['Growth', 'Leadership growth, reading, studies or certifications, and ability to train the team.'],
  ['Competency', 'Fulfills the expectations set for the role.'],
  ['Innovation', 'Brings original ideas to improve or create processes or products.'],
]

export const team = [
  ['Collaboration', 'Works with teammates to achieve team goals.'],
  ['Communication', 'Communicates promptly and appropriately through designated channels.'],
  ['Reliability & accountability', 'Takes responsibility and completes assignments on time.'],
  ['Flexibility & adaptability', 'Adapts to changes in strategy, products, pitches or schedules.'],
  ['Conflict resolution', 'Helps resolve disagreements within the team.'],
]

export const beliefs = [
  ['Self management', 'Manages emotions, behavior and time to stay productive and aligned with goals.'],
  ['Resource management', 'Uses resources efficiently while meeting the required standard.'],
  ['Humility', 'Recognizes personal limitations and values others.'],
  ['Problem solver', 'Identifies challenges and finds effective solutions.'],
  ['Team activities', 'Participates in team-building activities.'],
]


export const defaultRatingCategories = {
  team: { name: 'Team Rating', dimensions: team, points: 5 },
  beliefs: { name: 'Company Beliefs', dimensions: beliefs, points: 20 },
  supervisor: { name: 'Rating Supervisor', dimensions: [
    ['Communication', 'Sets clear expectations and listens to feedback.'],
    ['Support', 'Provides guidance and helps remove blockers.'],
    ['Fairness', 'Treats team members consistently and respectfully.'],
  ], points: 5 },
}

export const ratingDirections = {
  team: 'Team members rate their teammates and complete a self-assessment.',
  beliefs: 'Supervisors rate staff below them.',
  supervisor: 'Staff rate supervisors above them.',
}

export const defaultRatingSetup = { enabled: false, startDate: '', endDate: '', categories: defaultRatingCategories }

export function renameSupervisorRating(state) {
  const rename = (category) => {
    if (category?.name === 'Supervisor Feedback') category.name = defaultRatingCategories.supervisor.name
  }
  for (const setup of Object.values(state.orgFitSetup ?? {})) Object.values(setup.categories ?? {}).forEach(rename)
  for (const history of Object.values(state.orgFitRatingHistory ?? {})) history.forEach(({ category }) => rename(category))
  for (const archives of Object.values(state.orgFitRatingArchive ?? {})) {
    for (const { categories } of archives) Object.values(categories ?? {}).forEach(rename)
  }
  return state
}

export function removeLegacyKeeperRatings(state) {
  for (const { id } of state.cycles) {
    const saved = state.orgFitSetup?.[id]
    const categories = saved?.categories ?? defaultRatingCategories
    const removed = Object.entries(categories).filter(([key, category]) => ratingCategoryType(key, category) === 'keeperLead')
    const remaining = Object.fromEntries(Object.entries(categories).filter(([key, category]) => ratingCategoryType(key, category) !== 'keeperLead'))
    const submissions = state.orgFitSubmissions?.[id] ?? {}
    const retired = new Set(['keeperLead', 'keeperSelf', ...removed.flatMap(([key]) => [key, key + ':self'])])
    const affected = Object.entries(submissions).filter(([, sections]) => Object.keys(sections).some((section) => retired.has(section)))
    if (!removed.length && !affected.length) continue

    const historicalCategories = { keeperLead: { name: 'Keeper Test', dimensions: legacyKeeper, points: 15 }, ...categories }
    const history = ratingHistory(state, id, { categories: historicalCategories })
    state.orgFitRatingHistory ??= {}
    state.orgFitRatingHistory[id] = history
    const next = { ...defaultRatingSetup, ...saved, categories: Object.keys(remaining).length ? remaining : defaultRatingCategories }
    if (removed.length) state.orgFitSetup[id] = next

    for (const [, sections] of affected) {
      for (const section of retired) delete sections[section]
    }
    const scores = (state.orgFit ??= {})[id] ??= {}
    const staffToRescore = removed.length ? Object.entries(submissions) : affected
    for (const [staffId, sections] of staffToRescore) {
      const points = fitPoints(next, sections, state.staff.find(({ id }) => id === staffId))
      if (points === null) delete scores[staffId]
      else scores[staffId] = Number((points / 40 * 100).toFixed(2))
    }
  }
  return state
}

const ratingCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Kampala', dateStyle: 'short' })
export const ratingDate = () => ratingCalendar.format(new Date())

export function ratingStatus(setup, date = ratingDate()) {
  if (!setup.enabled) return 'Off'
  if (setup.startDate && date < setup.startDate) return 'Scheduled'
  if (setup.endDate && date > setup.endDate) return 'Closed'
  return 'Open'
}

export function ratingCategoryType(key, category) {
  return category.type ?? key
}

export function ratingSection(setup, section) {
  const key = section === 'keeperSelf' ? 'keeperLead' : section.split(':')[0]
  return setup.categories[key]
}

export function ratingHistory(state, cycleId, setup = state.orgFitSetup?.[cycleId] ?? defaultRatingSetup) {
  if (state.orgFitRatingHistory?.[cycleId]) return state.orgFitRatingHistory[cycleId]
  const snapshots = [
    ...(state.orgFitRatingArchive?.[cycleId] ?? []),
    { categories: setup.categories, submissions: state.orgFitSubmissions?.[cycleId] },
  ]
  return snapshots.flatMap(({ categories, submissions }) =>
    Object.entries(submissions ?? {}).flatMap(([staffId, sections]) =>
      Object.entries(sections).flatMap(([section, reviewers]) => {
        const category = ratingSection({ categories }, section)
        if (!category) return []
        return Object.entries(reviewers).map(([reviewerId, ratings]) =>
          ({ staffId, section, reviewerId, category, ratings, month: '' }))
      })))
}

export function assignedRatingSections(setup, state, reviewer, employee) {
  const allowed = ratingAssignments(state, reviewer, employee)
  return Object.entries(setup.categories).flatMap(([key, category]) => {
    const type = ratingCategoryType(key, category)
    return allowed.includes(type) ? [key] : []
  })
}

export function criterionPoints(category, index) {
  return category.dimensions[index][2] ?? category.points / category.dimensions.length
}

export function starPoints(points, stars) {
  return points * stars / 5
}

export function changedRatingSections(previous, next) {
  return Object.entries(previous.categories).flatMap(([key, category]) => {
    const updated = next.categories[key]
    const type = ratingCategoryType(key, category)
    if (updated && type === ratingCategoryType(key, updated) &&
        JSON.stringify(category.dimensions.map(([name]) => name)) === JSON.stringify(updated.dimensions.map(([name]) => name))) return []
    return [key]
  })
}

function validDate(date) {
  if (date === '') return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

export function ratingPointsError(setup, weight = 30) {
  const total = Object.values(setup.categories).reduce((sum, category) => sum + category.points, 0)
  return total > weight ? `Category points total ${total}. The ${weight}% Org Fit weight allows up to ${weight} points.` : ''
}

export function ratingWeightError(state, weight) {
  for (const cycle of state.cycles) {
    if (cycle.status === 'ended') continue
    const error = ratingPointsError(state.orgFitSetup?.[cycle.id] ?? defaultRatingSetup, weight)
    if (error) return `${cycle.name} — ${error}`
  }
  return ''
}

export function ratingSetupError(setup, weight = 30) {
  if (!validDate(setup.startDate) || !validDate(setup.endDate)) return 'Enter valid rating dates.'
  if (setup.startDate && setup.endDate && setup.startDate > setup.endDate) return 'The closing date must be on or after the opening date.'
  const entries = Object.entries(setup.categories)
  if (!entries.length && setup.enabled) return 'Add a category before enabling ratings.'
  for (const [key, category] of entries) {
    if (!Object.hasOwn(defaultRatingCategories, ratingCategoryType(key, category)) ||
        !Number.isInteger(category.points) || category.points < 1) return 'Choose a reviewer type and enter a positive whole number of points.'
    if (!category.name.trim() || !category.dimensions.length || category.dimensions.some(([name]) => !name.trim())) {
      return 'Give each category a name and at least one named criterion.'
    }
    if (category.dimensions.some((_, index) => {
      const points = criterionPoints(category, index)
      return !Number.isFinite(points) || points <= 0
    })) return 'Enter positive points for each criterion.'
  }
  return ratingPointsError(setup, weight)
}

export function ratingAssignments(state, reviewer, employee) {
  if (!reviewer?.departmentId || !employee?.departmentId || reviewer.active === false || employee.active === false) return []
  if (reviewer.id === employee.id) return ['team']
  if (reviewer.departmentId !== employee.departmentId) return []

  const sections = []
  if (employee.teamId && reviewer.teamId === employee.teamId) sections.push('team')
  if (reportsTo(state, employee, reviewer.id)) sections.push('beliefs')
  if (reportsTo(state, reviewer, employee.id)) sections.push('supervisor')
  return sections
}

function reportsTo(state, person, supervisorId) {
  const visited = new Set([person.id])
  for (let id = directSupervisor(state, person); id && !visited.has(id);) {
    if (id === supervisorId) return true
    visited.add(id)
    const supervisor = state.staff.find((item) => item.id === id)
    id = supervisor ? directSupervisor(state, supervisor) : null
  }
  return false
}

function directSupervisor(state, person) {
  const headId = state.departments.find(({ id }) => id === person.departmentId)?.headId
  if (headId === person.id) return null
  const leadId = state.teams.find(({ id }) => id === person.teamId)?.leadId
  return leadId && leadId !== person.id ? leadId : headId
}

export function validRatings(setup, section, row) {
  const count = ratingSection(setup, section)?.dimensions.length
  return Array.isArray(row) && row.length === count &&
    Array.from(row).every((value) => Number.isInteger(value) && value >= 1 && value <= 5)
}

function sectionPoints(setup, section, rows) {
  const values = Object.values(rows || {})
  if (!values.length || !values.every((row) => validRatings(setup, section, row))) return null
  const category = ratingSection(setup, section)
  const weights = category.dimensions.map((_, index) => criterionPoints(category, index))
  const maxPerReviewer = weights.reduce((sum, points) => sum + points, 0)
  const total = values.reduce((sum, row) =>
    row.reduce((subtotal, stars, index) => subtotal + starPoints(weights[index], stars), sum), 0)
  return total / values.length / maxPerReviewer * category.points
}

export function fitPoints(setup, submissions, employee) {
  let earned = 0
  let maximum = 0
  for (const [key, category] of Object.entries(setup.categories)) {
    const type = ratingCategoryType(key, category)
    if (type === 'supervisor') continue
    if (type === 'team' && !validRatings(setup, key, submissions[key]?.[employee?.id])) return null
    const points = sectionPoints(setup, key, submissions[key])
    if (points === null) return null
    earned += points
    maximum += category.points
  }
  return maximum ? earned / maximum * 40 : null
}
