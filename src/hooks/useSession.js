import { useEffect, useState } from 'react'
import { getSession, onAuthChange } from '../lib/api.js'

/**
 * Økten til den innloggede brukeren utenfor TripProvider (Story 2.1). Bare for live-modus.
 * Når brukeren kommer fra en magisk lenke, plukker supabase-js opp økten fra adressen og varsler via onAuthChange.
 *
 * @returns {{ session: object | null, loading: boolean, error: unknown }}
 */
export default function useSession() {
  const [state, setState] = useState({ session: null, loading: true, error: null })

  useEffect(() => {
    let active = true
    getSession()
      .then((session) => { if (active) setState({ session, loading: false, error: null }) })
      .catch((error) => { if (active) setState({ session: null, loading: false, error }) })
    const stop = onAuthChange((session) => { if (active) setState({ session, loading: false, error: null }) })
    return () => { active = false; stop() }
  }, [])

  return state
}
