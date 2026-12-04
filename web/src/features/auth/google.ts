// X8: Google Identity Services (GIS) sign-in, loaded only when "Continue with SSO" is clicked.
// Returns the Google ID token; the backend verifies it at POST /auth/google.

const GIS_SRC = 'https://accounts.google.com/gsi/client'

type PromptNotification = {
  isNotDisplayed?: () => boolean
  isSkippedMoment?: () => boolean
}

type GoogleId = {
  initialize: (config: {
    client_id: string
    callback: (res: { credential?: string }) => void
    cancel_on_tap_outside?: boolean
  }) => void
  prompt: (listener?: (n: PromptNotification) => void) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

let loading: Promise<void> | null = null

function loadGis(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      loading = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(script)
  })
  return loading
}

export async function getGoogleIdToken(clientId: string): Promise<string> {
  await loadGis()
  const gis = window.google?.accounts.id
  if (!gis) throw new Error('Google sign-in is unavailable')
  return new Promise<string>((resolve, reject) => {
    gis.initialize({
      client_id: clientId,
      cancel_on_tap_outside: true,
      callback: (res) =>
        res.credential ? resolve(res.credential) : reject(new Error('Google sign-in failed')),
    })
    gis.prompt((n) => {
      if (n.isNotDisplayed?.() || n.isSkippedMoment?.()) {
        reject(new Error('Google sign-in was cancelled or blocked by the browser'))
      }
    })
  })
}
