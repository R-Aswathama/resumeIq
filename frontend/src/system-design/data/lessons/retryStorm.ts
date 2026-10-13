import type { Lesson } from '../../types'

export const retryStormLesson: Lesson = {
  slug: 'retry-storm',
  title: 'The Retry Storm & Cascading Failures',
  moduleSlug: 'reliability',
  moduleTitle: 'Module 10 — Reliability & Fault Tolerance',
  difficulty: 'intermediate',
  estimatedMinutes: 16,
  badge: 'failure-mode',
  summary:
    'When a downstream dependency experiences a temporary slow-down or momentary glitch, upstream clients immediately retry failed requests in tight loops. This causes incoming traffic to multiply 5x to 10x, creating a destructive feedback loop that prevents the recovering service from ever coming back online.',
  prerequisites: [
    { title: 'Load Balancing & Reverse Proxies', path: '/system-design/scaling/load-balancing' },
    { title: 'Latency vs Throughput', path: '/system-design/prerequisites/latency-vs-throughput' },
  ],

  intuition: {
    overview:
      'Retrying a failed network request is the most intuitive error-handling instinct for software engineers. However, when millions of distributed clients all retry failed requests at the same time, the collective behavior transforms a tiny 2-second hiccup into a multi-hour sitewide outage.',
    analogy: {
      title: 'The Crowded Elevator Button',
      story:
        'Imagine an elevator in a 50-story office building. Normally, people press the call button once and wait. One morning, the elevator motor experiences a 10-second safety diagnostic check and pauses.\n\nTwenty people waiting on Floor 1 become impatient and start pressing the button over and over again, 5 times every second. At the same time, people on floors 2 through 10 see the delay and also begin jamming the buttons repeatedly. Instead of receiving 1 call request, the elevator control computer is flooded with 3,000 rapid button presses per minute.\n\nThe elevator computer’s memory overflows, its circuit fuses blow, and the elevator shuts down completely. By frantically trying to summon the elevator faster, the crowd guaranteed nobody would ride it at all.',
      takeaway:
        'A single client retrying helps that client. 100,000 clients retrying simultaneously is a distributed denial-of-service attack (DDoS) against your own backend services.',
    },
  },

  beforeArchitecture: {
    description: 'Under normal load, the upstream API gateway talks to the backend service with headroom:',
    flow: [
      'Client issues HTTP request to API Gateway.',
      'API Gateway forwards request to Downstream Service (e.g. Auth or Catalog Service).',
      'Downstream Service processes query in 25ms and responds with 200 OK.',
      'Total traffic is 5,000 req/sec; downstream CPU is comfortable at 35%.',
    ],
  },

  whatGoesWrong: {
    trigger: 'Downstream service encounters a transient 2-second hiccup (e.g. JVM garbage collection pause, DB failover, or short network blip).',
    realWorldScenario:
      'An authentication microservice experiences a brief spike in database lock contention for 3 seconds. Responses exceed the client timeout threshold of 1,000ms. 50,000 active mobile app clients receive timeouts and immediately fire 3 retries each without jitter. Incoming traffic surges from 5,000 req/sec to 45,000 req/sec, crushing the recovering auth service.',
    symptoms: [
      'Downstream service cannot recover even after engineers restart all containers.',
      'Total incoming request volume multiplies 3x to 10x during an ongoing outage.',
      'CPU of the downstream service instantly pegs to 100% within 1 second of booting up.',
      'Cascading failure: load balancer connection queues fill up, dropping health checks and killing healthy pods.',
      'Self-inflicted Denial of Service (DoS): your own client fleet is taking down your infrastructure.',
    ],
  },

  failureFlow: {
    title: 'The Anatomy of a Retry Storm',
    description: 'Observe how naive retries amplify a minor blip into an unrecoverable crash loop:',
    steps: [
      {
        step: 1,
        actor: 'App Server',
        action: 'Auth Service experiences a 2-second GC pause; response latency reaches 1,200ms.',
        status: 'warning',
        note: 'Normal traffic is 5,000 req/sec.',
      },
      {
        step: 2,
        actor: 'Client',
        action: '10,000 client timeouts trigger simultaneously. All 10,000 clients fire immediate Retry #1.',
        status: 'critical',
        note: 'Traffic instantly jumps to 15,000 req/sec.',
      },
      {
        step: 3,
        actor: 'App Server',
        action: 'Auth Service finishes GC, but is hit with a wall of 15,000 queued requests.',
        status: 'critical',
        note: 'Thread pools saturate; thread context switching consumes 95% CPU.',
      },
      {
        step: 4,
        actor: 'Client',
        action: 'Retry #1 times out. All 10,000 clients fire Retry #2 at the exact same millisecond.',
        status: 'critical',
        note: 'Total incoming traffic peaks at 30,000 req/sec.',
      },
      {
        step: 5,
        actor: 'Load Balancer',
        action: 'Health check probe times out. Kubernetes marks pods unhealthy and kills them.',
        status: 'critical',
        note: 'System enters permanent crash loop.',
      },
    ],
  },

  rootCause:
    'Synchronized request amplification without dampening. When thousands of clients retry at fixed or non-jittered intervals, their retry attempts synchronize into massive sinusoidal waves (peaks and troughs) of traffic that hammer downstream systems repeatedly.',

  naiveSolution: {
    title: 'Naive Solution: Just Use Fixed Exponential Backoff (1s, 2s, 4s)',
    explanation:
      'Having clients wait 1 second on failure, then 2 seconds, then 4 seconds: `sleep(base * 2^attempt)`.',
    whyItFails:
      'While exponential backoff increases delays, it does NOT de-synchronize the clients! If 10,000 clients all fail at 12:00:00, all 10,000 will sleep for exactly 1,000ms and attack the server simultaneously at 12:00:01. Then all 10,000 will sleep for 2,000ms and attack together at 12:00:03. This creates rhythmic pulses of death.',
  },

  correctApproaches: [
    {
      name: 'Exponential Backoff with Full Jitter',
      summary: 'Add uniform random jitter to randomize retry timings evenly across the delay window.',
      howItWorks:
        'Delay = random(0, min(max_delay, base * 2 ^ attempt)). Instead of clustering into synchronized traffic spikes, retry requests are smoothed out into an even, flat distribution across time, allowing the recovering server to breathe.',
      bestFor: 'All client-to-server and inter-service HTTP/gRPC communication.',
    },
    {
      name: 'Circuit Breaker Pattern',
      summary: 'Fail fast and stop sending requests when a downstream service is known to be failing.',
      howItWorks:
        'When the failure rate exceeds a threshold (e.g. 50% errors over 10 seconds), the circuit trips to OPEN. Subsequent requests fail immediately without placing any network load on the downstream service. After a cool-down period, a few trial requests are allowed (HALF-OPEN) to test if the service has recovered.',
      bestFor: 'Preventing cascading failures across microservice dependency chains.',
    },
    {
      name: 'Client-Side Retry Budgets',
      summary: 'Limit the percentage of total requests that are allowed to be retries (e.g. max 10%).',
      howItWorks:
        'Clients maintain a token bucket where each normal request grants a fraction of a retry token. If downstream errors surge, the client runs out of retry budget and fails requests immediately rather than amplifying traffic.',
      bestFor: 'Large-scale microservice service meshes (Envoy, Finagle, gRPC).',
    },
  ],

  implementation: {
    language: 'typescript',
    title: 'Resilient HTTP Client with Full Jitter and Circuit Breaker',
    filename: 'resilientClient.ts',
    code: `export class ResilientHttpClient {
  private circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED'
  private failureCount = 0
  private lastFailureTime = 0
  private readonly FAILURE_THRESHOLD = 5
  private readonly RECOVERY_TIMEOUT_MS = 10_000

  // 1. Calculate Exponential Backoff with FULL JITTER
  private calculateBackoffWithJitter(attempt: number, baseMs = 100, maxMs = 5000): number {
    const exponentialLimit = Math.min(maxMs, baseMs * Math.pow(2, attempt))
    // Full Jitter: Uniform random between 0 and exponentialLimit
    return Math.floor(Math.random() * exponentialLimit)
  }

  // 2. Execute Request with Circuit Breaker and Resilient Retries
  async executeWithRetry<T>(
    requestFn: () => Promise<T>,
    maxRetries = 3
  ): Promise<T> {
    // Check Circuit Breaker
    if (this.circuitState === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.RECOVERY_TIMEOUT_MS) {
        this.circuitState = 'HALF_OPEN'
      } else {
        throw new Error('Circuit Breaker is OPEN: downstream service failing. Request rejected fast.')
      }
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await requestFn()

        // Success: Reset circuit breaker
        if (this.circuitState === 'HALF_OPEN') {
          this.circuitState = 'CLOSED'
          this.failureCount = 0
        }
        return result
      } catch (err) {
        this.failureCount++
        this.lastFailureTime = Date.now()

        // Trip circuit breaker if failure threshold breached
        if (this.failureCount >= this.FAILURE_THRESHOLD) {
          this.circuitState = 'OPEN'
        }

        if (attempt === maxRetries || this.circuitState === 'OPEN') {
          throw err
        }

        // Wait with Full Jitter before next attempt
        const delayMs = this.calculateBackoffWithJitter(attempt)
        await new Promise((resolve) => setTimeout(resolve, delayMs))
      }
    }

    throw new Error('All retries exhausted.')
  }
}`,
    explanation:
      'Notice the full jitter calculation: `Math.floor(Math.random() * exponentialLimit)`. If 10,000 clients fail, their first retry delays are scattered randomly between 0ms and 200ms, completely smoothing out the traffic wave and preventing synchronized retry spikes.',
  },

  tradeoffs: {
    benefits: [
      'Eliminates self-inflicted Denial of Service outages.',
      'Full Jitter smooths traffic waves into flat, manageable distributions.',
      'Circuit breakers protect thread pools and allow struggling services to recover safely.',
    ],
    drawbacks: [
      'Jitter adds non-deterministic latency to individual failed requests.',
      'Circuit breaker fallbacks require design effort (e.g. returning cached or empty recommendations).',
    ],
  },

  debugging: {
    metrics: [
      'Retry Amplification Ratio (`retries_total / original_requests_total`): Anything above 1.1x indicates potential storm.',
      'Circuit Breaker State (`circuit_breaker_state` [0=Closed, 1=Open, 2=HalfOpen]).',
      'Downstream Request Queue Depth (`upstream_rq_pending_total`).',
    ],
    logs: [
      'WARN: Request failed on attempt 1. Sleeping 138ms (Full Jitter) before retry.',
      'CRIT: Circuit breaker tripped to OPEN after 5 consecutive downstream timeouts.',
    ],
    alerts: [
      'Alert: RetryRatio > 25% of total ingress traffic (P0 - Imminent Retry Storm).',
      'Alert: CircuitBreakerOpen on critical downstream path for > 1 minute.',
    ],
  },

  commonPitfalls: [
    'Retrying non-retryable errors (e.g. 400 Bad Request or 401 Unauthorized): retrying a bad password 3 times is pure waste.',
    'Implementing exponential backoff without jitter (creates synchronized pulsing waves).',
    'Retrying at every layer of the microservice stack (e.g. mobile retries 3x, gateway retries 3x, service A retries 3x = 27 requests!).',
  ],

  quiz: [
    {
      id: 'q1',
      question: 'What is the primary danger of retrying failed requests without jitter?',
      options: [
        'It uses up too much mobile battery.',
        'All failed clients retry at the exact same intervals, creating synchronized traffic spikes that hammer the downstream service repeatedly.',
        'HTTP headers will exceed the 8KB limit.',
        'The database will change its collation settings.',
      ],
      correctIndex: 1,
      explanation:
        'Fixed or deterministic backoff causes clients to synchronize their retry attempts into massive waves, keeping the struggling service in a permanent crash loop.',
    },
    {
      id: 'q2',
      question: 'How does Full Jitter differ from standard exponential backoff?',
      options: [
        'It increases the number of retries to 100.',
        'It selects a random delay uniformly between 0 and the exponential maximum, spreading retry traffic evenly across time.',
        'It only retries on Tuesdays.',
        'It runs the retry on the client’s GPU.',
      ],
      correctIndex: 1,
      explanation:
        'Full Jitter chooses `random(0, exponential_max)`, breaking the synchronization between independent clients and flattening the traffic curve.',
    },
    {
      id: 'q3',
      question: 'What does a Circuit Breaker do when its state is OPEN?',
      options: [
        'It increases the database connection pool.',
        'It immediately fails incoming requests fast without forwarding them to the struggling downstream dependency.',
        'It restarts the entire Kubernetes cluster.',
        'It doubles the request timeout to 60 seconds.',
      ],
      correctIndex: 1,
      explanation:
        'When OPEN, the circuit breaker fails fast instantly, giving the struggling downstream service room to breathe and recover without load.',
    },
    {
      id: 'q4',
      question: 'Why should you avoid multi-tier retries across microservice chains?',
      options: [
        'Because retrying at every layer results in exponential multiplication (e.g. 3x at 3 tiers = 27 duplicate requests).',
        'Because microservices cannot read JSON.',
        'Because Docker containers do not support HTTP retries.',
        'Because DNS servers will block the IP address.',
      ],
      correctIndex: 0,
      explanation:
        'If a mobile client retries 3x, the API gateway retries 3x, and an internal service retries 3x, a single failure cascades into 3 x 3 x 3 = 27 requests on the database!',
    },
  ],

  practiceLab: {
    title: 'Lab Challenge: Mitigate a Cascading Retry Storm',
    scenario:
      'A downstream payment authorization service encounters a 1.5-second GC pause. Upstream web servers fire immediate retries, causing incoming traffic to spike from 1,000 to 9,000 req/sec and crashing the auth service.',
    challenge:
      'Equip the upstream client with Full Jitter and a 3-state Circuit Breaker. Run a chaos test injecting a 3-second delay, and verify that the downstream service recovers without traffic amplification.',
  },

  navigation: {
    prev: { title: 'The Dual Write Problem & Outbox', path: '/system-design/transactions/dual-write-problem' },
    next: { title: 'Double Booking & Inventory Overselling', path: '/system-design/concurrency/double-booking' },
    relatedProblems: [
      { title: 'Cache Stampede', path: '/system-design/caching/cache-stampede', tag: 'Caching' },
      { title: 'Poison Message & Consumer Crash Loops', path: '/system-design/messaging/poison-messages-dlq', tag: 'Messaging' },
    ],
    relatedPatterns: [
      { title: 'Exponential Backoff with Full Jitter', path: '/system-design/patterns#backoff-jitter', tag: 'Reliability' },
      { title: 'Circuit Breaker Pattern', path: '/system-design/patterns#circuit-breaker', tag: 'Resilience' },
    ],
  },
}
