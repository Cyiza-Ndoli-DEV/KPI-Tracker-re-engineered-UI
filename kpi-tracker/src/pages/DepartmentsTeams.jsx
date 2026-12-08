import { useState } from 'react'
import { Building2, Eye, Plus, UsersRound } from 'lucide-react'
import { Field, Modal, SearchField, Tabs, useFeedback } from '../components/ui'
import { useStore } from '../store'
import { byId } from '../lib/calc'
import { CreateTeamModal } from './Wizard'

const tabs = [
  { key: 'departments', label: 'Departments', icon: <Building2 size={15} /> },
  { key: 'teams', label: 'Teams', icon: <UsersRound size={15} /> },
]

export default function DepartmentsTeams() {
  const { state } = useStore()
  const [tab, setTab] = useState('departments')
  const [departmentId, setDepartmentId] = useState('')
  const [editor, setEditor] = useState(null)
  const [viewTeamId, setViewTeamId] = useState(null)
  const [teamSearch, setTeamSearch] = useState('')
  const query = teamSearch.trim().toLowerCase()
  const teams = state.teams.map((team) => ({
    team,
    department: byId(state.departments, team.departmentId),
    lead: byId(state.staff, team.leadId),
    members: state.staff.filter((person) => person.teamId === team.id && person.active !== false),
  })).filter(({ team, department, lead, members }) => !query ||
    [team.name, department?.name, lead?.name, ...members.map((person) => person.name)]
      .some((value) => value?.toLowerCase().includes(query)))

  return (
    <div className="col gap-16">
      <div className="page-head"><h1>Departments and Teams</h1></div>
      <div className="card" style={{ padding: '0 12px' }}>
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      </div>
      {tab === 'departments' && <DepartmentsTable state={state} />}
      {tab === 'teams' && (
        <section className="card">
          <div className="card-head row wrap">
            <SearchField label="Search by team, department, or member" value={teamSearch} onChange={setTeamSearch} compact />
            <div className="spacer" />
            <select className="select sm" style={{ width: 'auto' }} aria-label="Department for new team"
              value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              <option value="">Select department</option>
              {state.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <button className="btn secondary sm" disabled={!departmentId} onClick={() => setEditor({ deptId: departmentId })}><Plus size={15} /> Add team</button>
          </div>
          {teams.length ? (
            <div className="scroll-x">
              <table className="table">
                <thead><tr><th scope="col">Team</th><th scope="col">Department</th><th scope="col">Team lead</th><th scope="col">Members</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {teams.map(({ team, department, lead, members }) => (
                    <tr key={team.id}>
                      <td className="semi">{team.name}</td>
                      <td>{department?.name ?? 'Unassigned'}</td>
                      <td>{lead?.name ?? 'Unassigned'}</td>
                      <td>{members.length}</td>
                      <td>
                        <div className="row gap-6">
                          <button className="btn ghost icon sm" title="View team details" aria-label={`View details for ${team.name}`} onClick={() => setViewTeamId(team.id)}><Eye size={17} /></button>
                          <button className="btn secondary sm" aria-label={`Edit ${team.name}`} onClick={() => setEditor({ deptId: team.departmentId, team })}>Edit team</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="card-body muted small" role="status">{state.teams.length ? 'No teams match your search.' : 'No teams yet.'}</div>}
        </section>
      )}
      {editor && <CreateTeamModal {...editor} onClose={() => setEditor(null)} />}
      {viewTeamId && <TeamDetails teamId={viewTeamId} onClose={() => setViewTeamId(null)} />}
    </div>
  )
}

function TeamDetails({ teamId, onClose }) {
  const { state, changeTeamMembership } = useStore()
  const { toast } = useFeedback()
  const [change, setChange] = useState(null)
  const [destinationId, setDestinationId] = useState('')
  const team = byId(state.teams, teamId)
  const department = byId(state.departments, team.departmentId)
  const members = state.staff.filter((person) => person.teamId === teamId && person.active !== false)
  const person = change && byId(members, change.staffId)
  const destinations = person ? state.teams.filter((item) => item.id !== teamId && item.departmentId === person.departmentId) : []
  const otherTeams = state.teams.some((item) => item.id !== teamId && item.departmentId === team.departmentId)
  const moving = change?.type === 'move'

  const select = (staffId, type) => {
    setChange({ staffId, type })
    setDestinationId('')
  }
  const save = () => {
    const destination = byId(destinations, destinationId)
    if (!person || (moving && !destination)) return
    changeTeamMembership(person.id, teamId, moving ? destination.id : null)
    toast(moving ? `${person.name} moved to ${destination.name}.` : `${person.name} removed from ${team.name}.`)
    setChange(null)
  }

  return (
    <Modal title={team.name} sub={department?.name} icon={<UsersRound size={20} />} onClose={onClose}
      footer={<button className="btn secondary" onClick={onClose}>Close</button>}>
      <div className="col gap-16">
        {team.description && <p>{team.description}</p>}
        <div><strong>Team lead:</strong> {byId(state.staff, team.leadId)?.name ?? 'Unassigned'}</div>
        {members.length ? (
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th scope="col">Member</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td><div className="semi">{member.name}</div><div className="small muted">{member.title}</div></td>
                    <td><div className="row wrap gap-6">
                      <button className="btn secondary sm" disabled={!otherTeams} aria-label={`Move ${member.name}`} onClick={() => select(member.id, 'move')}>Move</button>
                      <button className="btn ghost sm" aria-label={`Remove ${member.name} from team`} onClick={() => select(member.id, 'remove')}>Remove</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="small muted">This team has no members.</p>}
        {person && (
          <section className="card card-body col gap-10">
            <h3>{moving ? `Move ${person.name}` : `Remove ${person.name} from ${team.name}?`}</h3>
            {moving && (
              <Field label="Destination team">
                <select className="select" value={destinationId} onChange={(event) => setDestinationId(event.target.value)}>
                  <option value="">Select a team</option>
                  {destinations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
            )}
            {person.id === team.leadId && <p className="small muted">{team.name} will need a new lead.</p>}
            <div className="row gap-6">
              <button className="btn secondary sm" onClick={() => setChange(null)}>Cancel</button>
              <button className="btn primary sm" disabled={moving && !destinationId} onClick={save}>{moving ? 'Move member' : 'Remove member'}</button>
            </div>
          </section>
        )}
      </div>
    </Modal>
  )
}

function DepartmentsTable({ state }) {
  const [viewDepartmentId, setViewDepartmentId] = useState(null)
  const selectedDepartment = byId(state.departments, viewDepartmentId)

  return (
    <>
      <div className="card scroll-x">
        <table className="table">
          <thead>
            <tr><th scope="col">Department</th><th scope="col">Department head</th><th scope="col">Teams</th><th scope="col">Actions</th></tr>
          </thead>
          <tbody>
            {state.departments.map((department) => {
              const teams = state.teams.filter((team) => team.departmentId === department.id)
              return (
                <tr key={department.id}>
                  <td className="semi">{department.name}</td>
                  <td>{byId(state.staff, department.headId)?.name ?? 'Unassigned'}</td>
                  <td>{teams.length}</td>
                  <td>
                    <button className="btn ghost icon sm" title="View department details"
                      aria-label={`View details for ${department.name}`} onClick={() => setViewDepartmentId(department.id)}><Eye size={17} /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {selectedDepartment && <DepartmentDetails state={state} department={selectedDepartment} onClose={() => setViewDepartmentId(null)} />}
    </>
  )
}

function DepartmentDetails({ state, department, onClose }) {
  const teams = state.teams.filter((team) => team.departmentId === department.id)
  const head = byId(state.staff, department.headId)

  return (
    <Modal title={department.name} sub="Department details" icon={<Building2 size={20} />} onClose={onClose}
      footer={<button className="btn secondary" onClick={onClose}>Close</button>}>
      <div className="col gap-16">
        <div><strong>Department head:</strong> {head?.name ?? 'Unassigned'}</div>
        {teams.length ? (
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th scope="col">Team</th><th scope="col">Team lead</th></tr></thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.id}>
                    <td className="semi">{team.name}</td>
                    <td>{byId(state.staff, team.leadId)?.name ?? 'Unassigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="small muted">This department has no teams.</p>}
      </div>
    </Modal>
  )
}
