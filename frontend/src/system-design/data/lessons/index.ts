import type { Lesson } from '../../types'
import { cacheStampedeLesson } from './cacheStampede'
import { celebrityProblemLesson } from './celebrityProblem'
import { dualWriteOutboxLesson } from './dualWriteOutbox'
import { retryStormLesson } from './retryStorm'

const LESSON_MAP: Record<string, Lesson> = {
  'cache-stampede': cacheStampedeLesson,
  'celebrity-problem': celebrityProblemLesson,
  'dual-write-problem': dualWriteOutboxLesson,
  'retry-storm': retryStormLesson,
}

export function getLessonBySlug(slug: string): Lesson | undefined {
  return LESSON_MAP[slug]
}

export function getAllLessons(): Lesson[] {
  return Object.values(LESSON_MAP)
}
