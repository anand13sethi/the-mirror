// Public entry of the composer feature: the page at /update (an Update, a Showing Off post, a poll, or the
// weekly body metrics). The database decides who may post and what; the forms check what they can
// see first. The photo rules and resize are exported for features with their own private photos.
export { Composer } from './components/Composer'
export { UpdatePage } from './components/UpdatePage'
export { ComposerServiceContext } from './hooks/composer-service-context'
export { PHOTO_ACCEPT, PHOTO_EXTENSIONS, PHOTO_MAX_BYTES, photoProblem } from './photo'
export { resizePhoto } from './photo-resize'
export type { ComposerService } from './services'
export type { ComposerKind, NewPoll, NewPost } from './types'
