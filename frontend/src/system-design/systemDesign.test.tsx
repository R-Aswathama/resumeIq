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
import FailureModeExplorerPage from './pages/FailureModeExplorerPage'
import PatternLibraryPage from './pages/PatternLibraryPage'
import CaseStudiesPage from './pages/CaseStudiesPage'
import CaseStudyDetailPage from './pages/CaseStudyDetailPage'
import LabsPage from './pages/LabsPage'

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

  it('renders the LessonDetailPage for The Celebrity Problem', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/news-feeds/celebrity-problem']}>
        <Routes>
          <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /The Celebrity Problem/i })).toBeInTheDocument()
    expect(screen.getByText(/The Stadium Megaphone vs The Neighborhood Mailbox/i)).toBeInTheDocument()
    expect(screen.getByText('hybridFeedService.ts')).toBeInTheDocument()
  })

  it('renders the LessonDetailPage for The Dual Write Problem & Outbox', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/transactions/dual-write-problem']}>
        <Routes>
          <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /The Dual Write Problem & Transactional Outbox/i })).toBeInTheDocument()
    expect(screen.getByText(/The Restaurant Cash Register and Kitchen Ticket/i)).toBeInTheDocument()
    expect(screen.getByText('transactionalOutbox.ts')).toBeInTheDocument()
  })

  it('renders the LessonDetailPage for The Retry Storm', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/reliability/retry-storm']}>
        <Routes>
          <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /The Retry Storm & Cascading Failures/i })).toBeInTheDocument()
    expect(screen.getByText(/The Crowded Elevator Button/i)).toBeInTheDocument()
    expect(screen.getByText('resilientClient.ts')).toBeInTheDocument()
  })

  it('renders the LessonDetailPage for Cross-Shard Joins & Distributed Queries without falling back', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/partitioning/cross-shard-queries']}>
        <Routes>
          <Route path="/system-design/:moduleSlug/:lessonSlug" element={<LessonDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Cross-Shard Joins & Distributed Queries/i })).toBeInTheDocument()
    expect(screen.getByText(/The Multi-Building School Assembly/i)).toBeInTheDocument()
    expect(screen.getByText('scatterGatherCoordinator.ts')).toBeInTheDocument()
    expect(screen.queryByText(/Curriculum In Progress/i)).not.toBeInTheDocument()
  })
})

describe('FailureModeExplorerPage Component', () => {
  it('renders failure modes list and allows searching symptoms', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/failure-modes']}>
        <FailureModeExplorerPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Failure Mode/i })).toBeInTheDocument()
    expect(screen.getByText('Cache Stampede (Thundering Herd)')).toBeInTheDocument()
    expect(screen.getByText('The Celebrity Problem (High-Follower Fan-out)')).toBeInTheDocument()

    // Search for a specific symptom
    const searchInput = screen.getByPlaceholderText(/Search symptoms/i)
    fireEvent.change(searchInput, { target: { value: 'payment succeeded' } })

    expect(screen.getByText('Dual Write Problem (DB vs Message Broker Inconsistency)')).toBeInTheDocument()
    expect(screen.queryByText('The Celebrity Problem (High-Follower Fan-out)')).not.toBeInTheDocument()
  })
})

describe('PatternLibraryPage Component', () => {
  it('renders architectural patterns with code snippets and trade-offs', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/patterns']}>
        <PatternLibraryPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Pattern/i })).toBeInTheDocument()
    expect(screen.getByText('Request Coalescing (Single-Flight)')).toBeInTheDocument()
    expect(screen.getByText('Transactional Outbox & CDC')).toBeInTheDocument()
    expect(screen.getByText('Exponential Backoff with Full Jitter')).toBeInTheDocument()
    expect(screen.getByText('Circuit Breaker Pattern')).toBeInTheDocument()
  })
})

describe('CaseStudiesPage & CaseStudyDetailPage Components', () => {
  it('renders case studies overview catalog', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/case-studies']}>
        <CaseStudiesPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /System Design Case Studies/i })).toBeInTheDocument()
    expect(screen.getByText('Twitter / X Real-Time Feed')).toBeInTheDocument()
    expect(screen.getByText('Stripe-Grade Payment Engine')).toBeInTheDocument()
    expect(screen.getByText('Uber Geospatial Ride Matching')).toBeInTheDocument()
    expect(screen.getByText('YouTube-Scale Video Streaming Platform')).toBeInTheDocument()
  })

  it('renders CaseStudyDetailPage for Twitter / X with architecture steps', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/case-studies/twitter-feed']}>
        <Routes>
          <Route path="/system-design/case-studies/:studyId" element={<CaseStudyDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Twitter \/ X Real-Time Feed/i })).toBeInTheDocument()
    expect(screen.getByText(/Celebrity Exception \(Pull Path\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Dynamic Feed Merge on Read/i)).toBeInTheDocument()
    expect(screen.getByText(/Senior Interview Playbook & Pro Tips/i)).toBeInTheDocument()
  })
})

describe('LabsPage Component', () => {
  it('renders Cache Stampede simulator and triggers simulation', () => {
    render(
      <MemoryRouter initialEntries={['/system-design/labs']}>
        <LabsPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Interactive Labs/i })).toBeInTheDocument()
    expect(screen.getByText(/Cache Stampede & Single-Flight Simulator/i)).toBeInTheDocument()

    // Trigger stampede button
    const expireButton = screen.getByRole('button', { name: /Expire Cache Key Now!/i })
    expect(expireButton).toBeInTheDocument()
    fireEvent.click(expireButton)

    // Check log output appears
    expect(screen.getByText(/THUNDERING HERD/i)).toBeInTheDocument()

    // Switch to Retry Storm Lab
    const retryTabButton = screen.getByRole('button', { name: /Lab 2: The Retry Storm/i })
    fireEvent.click(retryTabButton)
    expect(screen.getByText(/The Retry Storm & Full Jitter Simulator/i)).toBeInTheDocument()
  })
})
