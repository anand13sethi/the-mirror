/**
 * Whether this browser can receive phone notifications, and what the member must do first.
 *
 * iPhone and iPad only deliver web push to an app added to the Home Screen (iOS 16.4 or later), so a
 * Safari tab gets `needs-home-screen` rather than `unsupported`: the fix is to add the app.
 */

export type PushSupport = 'supported' | 'needs-home-screen' | 'unsupported'

/** The facts the decision needs. Read from the browser by `readPushEnvironment`, or faked in tests. */
export type PushEnvironment = {
  serviceWorker: boolean
  pushManager: boolean
  notification: boolean
  /** Running as an installed app (Home Screen or standalone window). */
  standalone: boolean
  /** An iPhone, iPad or iPod, including iPadOS reporting itself as a Mac. */
  ios: boolean
}

export function pushSupportFor(environment: PushEnvironment): PushSupport {
  if (environment.ios && !environment.standalone) return 'needs-home-screen'
  if (!environment.serviceWorker || !environment.pushManager || !environment.notification) {
    return 'unsupported'
  }
  return 'supported'
}

/** Reads the facts from the running browser. Safe to call where `window` or `navigator` is missing. */
export function readPushEnvironment(): PushEnvironment {
  const nav: (Partial<Navigator> & { standalone?: boolean }) | undefined =
    typeof navigator === 'undefined' ? undefined : navigator
  const win: Window | undefined = typeof window === 'undefined' ? undefined : window
  const userAgent = nav?.userAgent ?? ''
  // iPadOS 13 and later reports a desktop Mac user agent, so a Mac with a touch screen is an iPad.
  const ios =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (nav?.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1)
  const standalone =
    nav?.standalone === true || (win?.matchMedia?.('(display-mode: standalone)').matches ?? false)
  return {
    serviceWorker: nav !== undefined && 'serviceWorker' in nav,
    pushManager: win !== undefined && 'PushManager' in win,
    notification: win !== undefined && 'Notification' in win,
    standalone,
    ios,
  }
}
