import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { MODULES, LEARNING_TRACKS } from './data/modules'
import { cacheStampedeLesson } from './data/lessons/cacheStampede'
import FailureVisualization from './components/FailureVisualization'
import QuizWidget from './components/QuizWidget'
import RelatedTopicsPanel from './components/RelatedTopicsPanel'
import SystemDesignHubPage from './pages/SystemDesignHubPage'
import LessonDetailPage from './pages/LessonDetailPage'

describe('System Design Data & Modules', () => {
  it('defines the core module catalogue with lessons', () => {
    expect(MODULES.length).toBeGreaterThanOrEqual(10)
    const cachingModule = MODULES.find((m) => m.slug === 'caching')
    expect(cachingModule).toBeDefined()
    expect(cachingModule?.lessons.some((l) => l.slug === 'cache-stampede')).toBe(true)
  })

  it('defines the 3 learning tracks (Beginner, Interview, Production)', () => {
    expect(LEARNING_TRACKS).toHaveLength(3)
    const trackIds = LEARNING_TRACKS.map((t) => t.id)
    expect(trackIds).toContain('beginner')
    expect(trackIds).toContain('interview')
    expect(trackIds).toContain('production')
  })

  it('validates the reference Cache Stampede lesson has all required 14 pedagogical sections', () => {
    expect(cacheStampedeLesson.title).toContain('Cache Stampede')
    expect(cacheStampedeLesson.intuition.analogy.story).toBeDefined()
    expect(cacheStampedeLesson.beforeArchitecture.flow.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.whatGoesWrong.symptoms.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.failureFlow.steps.length).toBe(5)
    expect(cacheStampedeLesson.rootCause).toBeDefined()
    expect(cacheStampedeLesson.naiveSolution.whyItFails).toBeDefined()
    expect(cacheStampedeLesson.correctApproaches.length).toBeGreaterThanOrEqual(3)
    expect(cacheStampedeLesson.implementation.code).toContain('SingleFlight')
    expect(cacheStampedeLesson.tradeoffs.benefits.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.debugging.metrics.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.commonPitfalls.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.quiz.length).toBe(3)
    expect(cacheStampedeLesson.practiceLab.challenge).toBeDefined()
    expect(cacheStampedeLesson.navigation.relatedProblems.length).toBeGreaterThan(0)
    expect(cacheStampedeLesson.navigation.relatedPatterns.length).toBeGreaterThan(0)
  })
})

describe('FailureVisualization Component', () => {
  it('renders failure steps and steps through timeline', async () => {
    render(
      <FailureVisualization
        title={cacheStampedeLesson.failureFlow.title}
        description={cacheStampedeLesson.failureFlow.description}
        steps={cacheStampedeLesson.failureFlow.steps}
      />,
    )

    expect(screen.getByText('Interactive Failure Timeline')).toBeInTheDocument()
    expect(screen.getByText('The Anatomy of a Stampede')).toBeInTheDocument()
    expect(screen.getByText(/Key "deal:42" reaches its 60-second TTL/i)).toBeInTheDocument()

    // Advance step
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }))
    expect(await screen.findByText(/1,500 concurrent incoming requests/i)).toBeInTheDocument()
  })
})

describe('QuizWidget Component', () => {
  it('handles question selection and displays explanation', () => {
    render(<QuizWidget lessonSlug="cache-stampede" questions={cacheStampedeLesson.quiz} />)

    expect(screen.getByText('Concept Check & Reasoning Quiz')).toBeInTheDocument()

    // Answer first question with the correct answer
    const correctOption = screen.getByText(
      /Because concurrent requests for the same expired key all miss simultaneously/i,
    )
    fireEvent.click(correctOption)

    // Verify explanation appears
    expect(screen.getByText(/Explanation/i)).toBeInTheDocument()
    expect(screen.getByText(/1,000x instantaneous query multiplication/i)).toBeInTheDocument()
  })
})

describe('RelatedTopicsPanel Component', () => {
  it('distinguishes between next course lesson and related failure modes/patterns', () => {
    render(
      <MemoryRouter>
        <RelatedTopicsPanel navigation={cacheStampedeLesson.navigation} />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Next in Course: Cache Avalanche/i)).toBeInTheDocument()
    expect(screen.getByText('The Thundering Herd Problem')).toBeInTheDocument()
    expect(screen.getByText('Request Coalescing (Single-Flight)')).toBeInTheDocument()
  })
})

describe('SystemDesignHubPage & LessonDetailPage', () => {
  it('renders the Hub landing page with the 3 tracks', () => {
    render(
      <MemoryRouter initialEntries={['/system-design']}>
        <Routes>
          <Route path="/system-design" element={<SystemDesignHubPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: /Learn System Design Through Failure Modes/i })).toBeInTheDocument()
    expect(screen.getByText('Start Here: Absolute Beginner')).toBeInTheDocument()
    expect(screen.getByText('Interview Preparation Track')).toBeInTheDocument()
    expect(screen.getByText('Production Engineering & SRE Track')).toBeInTheDocument()
  })

  it('renders the LessonDetailPage for Cache Stampede', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/caching/cache-stampede']}>
        <Routes>
          <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Cache Stampede/i })).toBeInTheDocument()
    expect(screen.getByText(/The Cafeteria Menu on the Bulletin Board/i)).toBeInTheDocument()
    expect(screen.getByText('SingleFlightCoalescer.ts')).toBeInTheDocument()
  })
})
