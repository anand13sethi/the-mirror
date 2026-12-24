// Public entry of the profile feature: the member's own display name, preferences and sign-out.
// Only the display name is read or written, and never an email.
export { ProfilePage } from './components/ProfilePage'
export { ProfileServiceContext } from './hooks/profile-service-context'
export { profileKeys, useDisplayName, useProfile } from './hooks/use-profile'
export type { ProfileService } from './services'
export type { Profile } from './types'
export { DISPLAY_NAME_MAX } from './display-name'
