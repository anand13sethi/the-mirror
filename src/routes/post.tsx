import { useParams } from 'react-router'
import { PostPage } from '@/features/feed'

/** One post by id: where a notification or a "Waiting for your rating" row opens. */
export function Component() {
  const { id = '' } = useParams()
  return <PostPage key={id} postId={id} />
}
