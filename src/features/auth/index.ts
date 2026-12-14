// Public entry of the auth feature: what the app shell and routes may import. The forms live in
// ./forms so the sign-in pages (react-hook-form, zod) stay out of the initial bundle.
export { AuthProvider } from './components/AuthProvider'
export { PublicOnly } from './components/PublicOnly'
export { RequireAuth } from './components/RequireAuth'
export { SignOutButton } from './components/SignOutButton'
export { useAuth } from './hooks/use-auth'
export type { AuthService } from './services/auth-service'
export type { AuthChangeEvent, AuthStatus, AuthUser } from './types'
