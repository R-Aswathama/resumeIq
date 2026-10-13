import type { Lesson } from '../../types'
import { MODULES } from '../modules'
import { cacheStampedeLesson } from './cacheStampede'
import { celebrityProblemLesson } from './celebrityProblem'
import { dualWriteOutboxLesson } from './dualWriteOutbox'
import { retryStormLesson } from './retryStorm'
import { generateCurriculumLesson } from './catalog'

const LESSON_MAP: Record<string, Lesson> = {
  'cache-stampede': cacheStampedeLesson,
  'celebrity-problem': celebrityProblemLesson,
  'dual-write-problem': dualWriteOutboxLesson,
  'retry-storm': retryStormLesson,
}

export function getLessonBySlug(slug: string, moduleSlug?: string): Lesson | undefined {
  if (LESSON_MAP[slug]) {
    return LESSON_MAP[slug]
  }

  // Find module owning this lesson
  let targetModuleSlug = moduleSlug
  if (!targetModuleSlug) {
    const foundModule = MODULES.find((m) => m.lessons.some((l) => l.slug === slug))
    if (foundModule) {
      targetModuleSlug = foundModule.slug
    }
  }

  if (targetModuleSlug) {
    const generated = generateCurriculumLesson(targetModuleSlug, slug)
    LESSON_MAP[slug] = generated
    return generated
  }

  return undefined
}

export function getAllLessons(): Lesson[] {
  // Ensure all module lessons are populated
  for (const mod of MODULES) {
    for (const l of mod.lessons) {
      if (!LESSON_MAP[l.slug]) {
        LESSON_MAP[l.slug] = generateCurriculumLesson(mod.slug, l.slug)
      }
    }
  }
  return Object.values(LESSON_MAP)
}
