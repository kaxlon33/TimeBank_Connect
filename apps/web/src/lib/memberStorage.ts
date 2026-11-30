import { useSyncExternalStore } from 'react'
import { sessionStore } from './api'

/**
 * A storage name that belongs to the signed-in member. Saved skills, recent searches and drafts use it,
 * so two people sharing one browser never see each other's.
 */
export function useMemberKey(name: string): string {
  const { me } = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot)
  return `member.${me.id}.${name}`
}
