import { useState } from 'react'
import { useTrip } from '../context/TripContext.jsx'

/**
 * Et bilde med signert adresse (live) eller data-URL (demo). Lastes det ikke (for eksempel fordi adressen er utløpt),
 * vises en kort melding i stedet for et ødelagt bilde, og turen hentes på nytt hvis adressene trolig er utløpt
 * (`refreshExpiredMedia`). Kommer en ny `src`, prøves bildet igjen. Andre props sendes videre til `<img>`.
 */
export default function SignedImage({ src, onError, ...props }) {
  const { refreshExpiredMedia } = useTrip()
  const [failedSrc, setFailedSrc] = useState(null)

  // <span>, ikke <p>: bildet står ofte inne i en <button>, der bare tekstinnhold er gyldig.
  if (src && failedSrc === src) return <span className="image-error">Bildet kunne ikke lastes.</span>

  return <img {...props} src={src} onError={(event) => {
    setFailedSrc(src)
    refreshExpiredMedia()
    onError?.(event)
  }} />
}
