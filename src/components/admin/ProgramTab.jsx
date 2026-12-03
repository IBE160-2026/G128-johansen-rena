import { useEffect, useState } from 'react'
import { formatDate, sortEvents } from '../../lib/core.js'
import { TEXT_LIMITS } from '../../lib/validate.js'
import { Field, FormErrors, SavedStatus, SAVED_TEXT } from './fields.jsx'

export default function ProgramTab({ data, write, destroy, form }) {
  const { errors, setErrors, saved, setSaved, checkChange, perform, working } = form
  const blank = () => ({ event_date: data.trip.start_date, start_time: '12:00', title: '', description: '' })
  const [open, setOpen] = useState(false) // skjemaet er skjult til arrangøren ber om det
  const [editing, setEditing] = useState(null)
  const [values, setValues] = useState(blank)
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value })

  useEffect(() => { // elementet som redigeres kan slettes (av meg eller en annen enhet)
    if (editing && !data.program.some((item) => item.id === editing)) { setEditing(null); setOpen(false) }
  }, [data.program, editing])

  function create() { setErrors([]); setSaved(''); setEditing(null); setValues(blank()); setOpen(true) }
  function close() { setErrors([]); setEditing(null); setValues(blank()); setOpen(false) }
  function edit(event) {
    setErrors([]); setSaved('')
    setEditing(event.id)
    setOpen(true)
    setValues({ event_date: event.event_date, start_time: event.start_time.slice(0, 5), title: event.title, description: event.description ?? '' })
  }
  async function save(e) {
    e.preventDefault()
    await perform(async () => {
      if (!checkChange('program', values, editing)) return
      await write('program', values, editing)
      close()
      setSaved(SAVED_TEXT)
    })
  }

  return <div className={open ? 'split-admin' : 'page-stack'}>
    {!open && <SavedStatus saved={saved} />}
    {open && <section className="surface">
      <span className="eyebrow">{editing ? 'REDIGER' : 'NYTT PUNKT'}</span>
      <h2 className="h3">{editing ? 'Rediger aktivitet' : 'Legg til aktivitet'}</h2>
      <form className="form-stack" onSubmit={save} noValidate>
        <FormErrors errors={errors} />
        <SavedStatus saved={saved} />
        <Field id="event-date" label="Dato" errors={errors} field="event_date" type="date" min={data.trip.start_date} max={data.trip.end_date} required value={values.event_date} onChange={set('event_date')} />
        <Field id="event-time" label="Tid" errors={errors} field="start_time" type="time" required value={values.start_time} onChange={set('start_time')} />
        <Field id="event-title" label="Tittel" errors={errors} field="title" required maxLength={TEXT_LIMITS.program_items.title} value={values.title} onChange={set('title')} />
        <Field id="event-description" label="Beskrivelse" errors={errors} as="textarea" rows="3" maxLength={TEXT_LIMITS.program_items.description} value={values.description} onChange={set('description')} />
        <button className="button primary" disabled={working}>{editing ? 'Lagre endringer' : 'Legg til'}</button>
        <button type="button" className="button ghost" onClick={() => { setSaved(''); close() }}>Avbryt</button>
      </form>
    </section>}
    <section className="surface">
      <div className="admin-actions"><button type="button" className="button primary" onClick={create}>+ Programpost</button></div>
      <h2 className="h3">Programmet</h2>
      {sortEvents(data.program).map((event) => <div className="admin-row" key={event.id}>
        <div><small>{formatDate(event.event_date)} · {event.start_time.slice(0, 5)}</small><strong>{event.title}</strong></div>
        <div className="row-buttons">
          <button onClick={() => edit(event)}>Rediger</button>
          <button className="delete" disabled={working} onClick={() => { if (window.confirm('Slette punktet?')) perform(() => destroy('program', event.id)) }}>Slett</button>
        </div>
      </div>)}
    </section>
  </div>
}
