import { Link } from 'react-router-dom'

// Start-flaten i live-modus (Story 2.1): arrangøren lager en tur, deltakeren åpner lenken sin.
export default function LiveStart() {
  return (
    <main className="start">
      <div className="start-panel">
        <span className="eyebrow">TRIPBUILDER AI</span>
        <h1>Lag en tur.</h1>
        <p className="muted">Beskriv turen, så får du et utkast du kan redigere og dele.</p>
        <div className="role-choice">
          <Link className="button primary full role-button" to="/logg-inn">Lag en tur</Link>
        </div>
        <p className="micro">Har du fått en lenke? Åpne den.</p>
      </div>
    </main>
  )
}
