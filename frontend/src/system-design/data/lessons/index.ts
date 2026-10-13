import type { Lesson } from '../../types'
import { cacheStampedeLesson } from './cacheStampede'

const LESSON_MAP: Record<string, Lesson> = {
  'cache-stampede': cacheStampedeLesson,
}

export function getLessonBySlug(slug: string): Lesson | undefined {
  return LESSON_MAP[slug]
}

export function getAllLessons(): Lesson[] {
  return Object.values(LESSON_MAP)
}
