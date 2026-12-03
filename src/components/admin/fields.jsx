/** Felles biter for skjemaene i Admin: felt med feilmelding, feil for hele skjemaet og lagret-status. */

/** Etikett, felt og feilmelding. `field` er navnet validateChange bruker; uten det vises ingen feil. */
export function Field({ id, label, errors, field, as: Tag = 'input', ...props }) {
  const message = field ? errors.find((e) => e.field === field)?.message : undefined
  const aria = message ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}
  return <>
    <label htmlFor={id}>{label}</label>
    <Tag id={id} {...props} {...aria} />
    {message && <p className="field-error" id={`${id}-error`}>{message}</p>}
  </>
}

/** Feil som ikke hører til ett felt. */
export function FormErrors({ errors }) {
  const general = errors.filter((e) => !e.field)
  if (!general.length) return null
  return <div className="form-error" role="alert">{general.map((e) => <p key={e.message}>{e.message}</p>)}</div>
}

/** Skjermlesere får beskjeden; ellers er elementet skjult til noe er lagret. */
export function SavedStatus({ saved }) {
  return <p className={saved ? 'save-status' : 'sr-only'} role="status">{saved}</p>
}

export const SAVED_TEXT = 'Lagret. Deltakerne ser endringen nå.'
