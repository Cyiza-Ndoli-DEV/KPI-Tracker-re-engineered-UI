import { useRef, useState } from 'react'
import { Mail, Plus, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { Field, Modal, useFeedback } from '../components/ui'
import { uid } from '../lib/utils'
import defaults from '../data/emailTemplates.json'
import { examples, hasUnfilledFields, mergeEmail } from '../lib/email'

export default function EmailTemplates() {
  const { state, saveEmailTemplate } = useStore()
  const { toast, confirm } = useFeedback()
  const templates = state.emailTemplates ?? defaults
  const [query, search] = useState('')
  const [draft, edit] = useState(null)
  const visible = templates.filter(t => [t.name, t.subject].some(value =>
    value.toLowerCase().includes(query.trim().toLowerCase())))

  async function remove(t) {
    if (await confirm({ title: 'Delete email template?', message: 'Delete “' + t.name + '” from the template library?', danger: true, okLabel: 'Delete' })) {
      saveEmailTemplate(t, true)
      toast('Email template deleted')
    }
  }

  return <div className="card">
    <div className="card-head" style={{ flexWrap: 'wrap' }}>
      <Mail size={18} /><h3>Email Templates ({templates.length})</h3>
      <input className="input" style={{ width: 230, marginLeft: 'auto' }} aria-label="Search templates"
        placeholder="Search templates" value={query} onChange={e => search(e.target.value)} />
      <button className="btn primary" onClick={() => edit({ name: '', subject: '', body: '' })}><Plus size={16} />New template</button>
    </div>
    <div className="scroll-x">
      <table className="table">
        <thead><tr><th>Template</th><th>Subject</th><th>Actions</th></tr></thead>
        <tbody>{visible.map(t => <tr key={t.id}>
          <td style={{ overflowWrap: 'anywhere' }}><strong>{t.name}</strong></td>
          <td style={{ overflowWrap: 'anywhere' }}>{t.subject}</td>
          <td><div className="row gap-8">
            <button className="btn secondary sm" onClick={() => edit(t)}>Edit</button>
            <button className="btn ghost sm" aria-label={'Delete ' + t.name} title="Delete" onClick={() => remove(t)}><Trash2 size={16} /></button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
    {!visible.length && <p style={{ padding: 20 }}>{query ? 'No matching templates.' : 'Create a template to get started.'}</p>}
    {draft && <Editor initial={draft} templates={templates} close={() => edit(null)} save={t => {
      saveEmailTemplate(t)
      edit(null)
      search('')
      toast('Email template saved')
    }} />}
  </div>
}

function Editor({ initial, templates, close, save }) {
  const [item, set] = useState(initial)
  const [target, focus] = useState('body')
  const [filter, setFilter] = useState('')
  const matches = Object.keys(examples).sort().filter(k => k.toLowerCase().includes(filter.trim().toLowerCase()))
  const partial = el => el.value.slice(0, el.selectionStart).match(/(?:\{\{|\\)(\w*)$/)
  const refs = useRef({})
  const change = (key, value) => set(prev => ({ ...prev, [key]: value }))
  const preview = key => mergeEmail(item[key], examples)
  const duplicate = templates.some(t => t.id !== item.id && t.name.toLowerCase() === item.name.trim().toLowerCase())
  const invalid = hasUnfilledFields(preview('subject') + preview('body'))
  const error = duplicate ? 'Choose a different template name.' : invalid ? 'Use the wildcard list to replace unknown or incomplete fields.' : ''
  function insert(key) {
    if (!key) return
    const el = refs.current[target]
    const token = '{{' + key + '}}'
    const pos = el.selectionStart - (partial(el)?.[0].length ?? 0)
    setFilter('')
    change(target, el.value.slice(0, pos) + token + el.value.slice(el.selectionEnd))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(pos + token.length, pos + token.length)
    })
  }
  return <Modal size="xl" title={item.id ? 'Edit email template' : 'New email template'} onClose={close}
    footer={<><button className="btn secondary" onClick={close}>Cancel</button>
      <button className="btn primary" disabled={!!error || ![item.name, item.subject, item.body].every(v => v.trim())}
        onClick={() => save({ subject: item.subject, body: item.body, id: item.id || uid('mail'), name: item.name.trim() })}>Save template</button></>}>
    <div className="email-editor">
    <div className="col gap-12">
      {Object.entries({ name: 'Template name', subject: 'Subject', body: 'Message' }).map(([key,label]) => {
        const Control = key === 'body' ? 'textarea' : 'input'
        return <Field key={key} label={label} required htmlFor={'email-' + key}>
          <Control id={'email-' + key} ref={node => { refs.current[key] = node }}
            className={key === 'body' ? 'textarea' : 'input'} rows={8}
            onFocus={() => { if (key !== 'name') focus(key) }}
            onSelect={e => { if (key !== 'name') setFilter(partial(e.currentTarget)?.[1] ?? '') }}
            value={item[key]} onChange={e => change(key, e.target.value)} />
        </Field>
      })}
      {error && <div role="alert" style={{ color: '#ae2736' }}>{error}</div>}
      <details style={{ overflowWrap: 'anywhere' }}>
        <summary style={{ cursor: 'pointer' }}>Preview with sample data</summary>
        <h4>{preview('subject')}</h4><div style={{ whiteSpace: 'pre-wrap' }}>{preview('body')}</div>
      </details>
    </div>
    <aside className="email-wildcards col gap-8" aria-label="Wildcards">
      <h3>Wildcards</h3>
      <span className="small">Click to insert into the {target === 'body' ? 'message' : 'subject'}. Type {'{{'} or \ to filter as you write.</span>
      <input className="input" type="search" aria-label="Search wildcards" placeholder="Search wildcards"
        value={filter} onChange={e => setFilter(e.target.value)} />
      <div className="email-tokens" key={filter}>
        {matches.map(k => <button key={k} type="button" className="btn ghost sm" title={examples[k]}
          onMouseDown={e => e.preventDefault()} onClick={() => insert(k)}>{'{{' + k + '}}'}</button>)}
        {!matches.length && <span className="small">No matching wildcards.</span>}
      </div>
    </aside>
    </div>
  </Modal>
}
