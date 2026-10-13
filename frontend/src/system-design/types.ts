export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export type ContentBadge =
  | 'failure-mode'
  | 'pattern'
  | 'lab'
  | 'case-study'
  | 'debugging'
  | 'interview'

export interface QuizQuestion {
  id: string
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface FailureStep {
  step: number
  actor: 'Client' | 'Load Balancer' | 'App Server' | 'Cache' | 'Database' | 'Queue' | 'Worker'
  action: string
  status?: 'normal' | 'warning' | 'critical'
  note?: string
}

export interface Lesson {
  slug: string
  title: string
  moduleSlug: string
  moduleTitle: string
  difficulty: Difficulty
  estimatedMinutes: number
  prerequisites: { title: string; path?: string }[]
  badge: ContentBadge
  summary: string

  // 14 Essential Pedagogy Sections
  intuition: {
    overview: string
    analogy: {
      title: string
      story: string
      takeaway: string
    }
  }
  beforeArchitecture: {
    description: string
    flow: string[]
  }
  whatGoesWrong: {
    trigger: string
    symptoms: string[]
    realWorldScenario: string
  }
  failureFlow: {
    title: string
    description: string
    steps: FailureStep[]
  }
  rootCause: string
  naiveSolution: {
    title: string
    explanation: string
    whyItFails: string
  }
  correctApproaches: {
    name: string
    summary: string
    howItWorks: string
    bestFor: string
  }[]
  implementation: {
    language: string
    title: string
    filename: string
    code: string
    explanation: string
  }
  tradeoffs: {
    benefits: string[]
    drawbacks: string[]
  }
  debugging: {
    metrics: string[]
    logs: string[]
    alerts: string[]
  }
  commonPitfalls: string[]
  quiz: QuizQuestion[]
  practiceLab: {
    title: string
    scenario: string
    challenge: string
  }
  navigation: {
    prev?: { title: string; path: string }
    next: { title: string; path: string }
    relatedProblems: { title: string; path: string; tag: string }[]
    relatedPatterns: { title: string; path: string; tag: string }[]
  }
}

export interface ModuleItem {
  slug: string
  title: string
  tagline: string
  lessons: {
    slug: string
    title: string
    difficulty: Difficulty
    badge?: ContentBadge
    estimatedMinutes: number
    isGoldStandard?: boolean
  }[]
}

export interface LearningTrack {
  id: 'beginner' | 'interview' | 'production'
  title: string
  headline: string
  audience: string
  description: string
  accentColor: string
  firstLessonPath: string
  highlights: string[]
}

export interface FailureModeItem {
  id: string
  title: string
  category: 'Scaling' | 'Consistency' | 'Concurrency' | 'Reliability' | 'Transactions' | 'Messaging'
  symptoms: string[]
  rootCause: string
  triggerExample: string
  standardPattern: string
  lessonPath: string
  severity: 'critical' | 'high' | 'medium'
}

export interface PatternItem {
  id: string
  title: string
  category: string
  problemSolved: string
  mechanism: string
  tradeoffs: string
  codeSnippet?: string
  relatedFailureModes: string[]
}

export interface CaseStudyItem {
  id: string
  title: string
  companyRef: string
  category: string
  difficulty: Difficulty
  scaleContext: string
  coreChallenge: string
  functionalRequirements: string[]
  nonFunctionalRequirements: string[]
  keyBottlenecks: string[]
  failureModesEncountered: string[]
  architecturalPatternsUsed: string[]
  architectureSummary: string
  architectureSteps: { step: number; title: string; detail: string }[]
  tradeoffs: string[]
  interviewTips: string[]
}

export interface ProgressState {
  completedLessons: string[]
  bookmarkedLessons: string[]
  quizScores: Record<string, number>
}
