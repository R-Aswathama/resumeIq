import type { Lesson } from '../../types'

export const cacheStampedeLesson: Lesson = {
  slug: 'cache-stampede',
  title: 'Cache Stampede (Thundering Herd on Expired Key)',
  moduleSlug: 'caching',
  moduleTitle: 'Module 1 — Caching & Failure Modes',
  difficulty: 'intermediate',
  estimatedMinutes: 15,
  badge: 'failure-mode',
  summary:
    'When a high-traffic cache key expires, thousands of concurrent requests miss the cache at the exact same millisecond. Instead of 1 read, the database receives thousands of duplicate heavy queries simultaneously, causing connection pool exhaustion and cascading outages.',
  prerequisites: [
    { title: 'Caching Fundamentals & Cache-Aside', path: '/system-design/caching/caching-fundamentals' },
    { title: 'What is a Server & Resource Bottlenecks', path: '/system-design/prerequisites/what-is-a-server' },
  ],

  intuition: {
    overview:
      'Caching exists so expensive database queries are executed once, stored in fast memory, and served to millions of users in milliseconds. But what happens during the exact fraction of a second when that cached item expires?',
    analogy: {
      title: 'The Cafeteria Menu on the Bulletin Board',
      story:
        'Imagine a school cafeteria with 1,000 hungry students. Every day, the head chef writes today’s lunch menu on a bulletin board outside the kitchen. Students glance at the board in 1 second and walk into line. The chef cooks peacefully in the back.\n\nNow imagine the wind blows the paper menu away at 12:00 PM right when 500 students arrive. Finding the board blank, all 500 students march directly into the small kitchen simultaneously to ask the chef what is for lunch. The chef cannot answer 500 people at once, cooking halts completely, the kitchen descends into chaos, and nobody gets fed.',
      takeaway:
        'The bulletin board is your cache. The chef is your relational database. A cache stampede occurs when the board goes blank and every single user runs directly into the kitchen at the exact same moment.',
    },
  },

  beforeArchitecture: {
    description: 'Under normal operation, the cache-aside pattern absorbs 99.9% of all traffic:',
    flow: [
      'Client requests item (e.g. GET /products/hot-deal-42).',
      'App Server checks Cache (Redis / Memcached).',
      'Cache Hit: Redis returns serialized JSON in 1.2ms.',
      'App Server returns 200 OK to client without ever contacting the Database.',
    ],
  },

  whatGoesWrong: {
    trigger: 'A hot cache key expires (TTL reaches 0) or is actively invalidated while receiving 5,000+ requests per second.',
    realWorldScenario:
      'A breaking news article on a news site, the current top item on a Black Friday sale, or the homepage hero banner for a sports event finals.',
    symptoms: [
      'Database CPU spikes from 12% to 100% in under 500 milliseconds.',
      'Database connection pool becomes completely exhausted (max_connections reached).',
      'API P99 response times jump from 45ms to 12,000ms+ (timeouts begin).',
      'Unrelated queries (user logins, checkouts) begin failing because database worker threads are stalled.',
    ],
  },

  failureFlow: {
    title: 'The Anatomy of a Stampede',
    description: 'Notice the race window between key expiration and the moment the first query finishes repopulating the cache:',
    steps: [
      {
        step: 1,
        actor: 'Cache',
        action: 'Key "deal:42" reaches its 60-second TTL and is evicted from memory.',
        status: 'warning',
        note: 'Cache is now empty for this key.',
      },
      {
        step: 2,
        actor: 'Client',
        action: '1,500 concurrent incoming requests arrive within a 20ms window.',
        status: 'normal',
      },
      {
        step: 3,
        actor: 'App Server',
        action: 'All 1,500 app threads query Redis for "deal:42" and receive NIL (Cache Miss).',
        status: 'warning',
      },
      {
        step: 4,
        actor: 'App Server',
        action: 'All 1,500 threads execute: SELECT * FROM deals JOIN products ON ... in SQL.',
        status: 'critical',
        note: '1,500 identical heavy queries fired simultaneously.',
      },
      {
        step: 5,
        actor: 'Database',
        action: 'Connection pool exhausted. Queries queue up. Memory and CPU saturate to 100%.',
        status: 'critical',
        note: 'Database stalls; health-check probes begin timing out.',
      },
    ],
  },

  rootCause:
    'The root cause is the lack of coordination among concurrent readers. When a cache miss occurs, every thread independently assumes it is responsible for fetching the fresh data from origin storage. During the 150ms execution time of that SQL query, thousands of new incoming readers also miss the cache and issue duplicate queries.',

  naiveSolution: {
    title: 'Naive Fix: "Just set TTL to Infinity or 24 Hours"',
    explanation:
      'A common junior engineer instinct is to drastically increase the TTL or remove expiration altogether so the key never expires.',
    whyItFails:
      '1. Stale Data: Price changes, stock counts, or typo fixes will never reflect.\n2. Memory Leak: Memory in Redis is finite; unevicted keys eventually trigger out-of-memory eviction policies.\n3. The Eventual Crash: When the server is restarted or an admin purges cache, the stampede still occurs—now with even higher catastrophic impact.',
  },

  correctApproaches: [
    {
      name: '1. Request Coalescing (Single-Flight)',
      summary: 'Ensure only 1 in-flight query reaches the database per key; all other concurrent callers await that single promise.',
      howItWorks:
        'When a cache miss occurs, the application records an active in-flight request token for that key. Subsequent requests arriving for the same key do NOT call the DB; they hook into the existing promise and share the result when it resolves.',
      bestFor: 'High-read APIs where duplicate simultaneous work can be collapsed within the same app server.',
    },
    {
      name: '2. Probabilistic Early Expiration (XFetch Algorithm)',
      summary: 'Background refresh triggered randomly slightly before TTL expires, proportional to query load.',
      howItWorks:
        'Computes: -beta * delta * ln(random()) > (TTL - now). If true, the current reader kicks off an asynchronous background refresh before the key actually dies. Highly trafficked keys are refreshed early, so they never experience a synchronous miss!',
      bestFor: 'Ultra-high-throughput systems where waiting for a lock would introduce tail latency.',
    },
    {
      name: '3. Stale-While-Revalidate (SWR)',
      summary: 'Serve the slightly expired value instantly from cache while an asynchronous worker updates the fresh value in the background.',
      howItWorks:
        'Cache stores both "hard TTL" and "soft TTL". After soft TTL passes, readers get the cached data in 1ms with a background job scheduled to fetch and overwrite.',
      bestFor: 'Content where eventual consistency of 1-2 seconds is completely acceptable (e-commerce catalog, news feeds).',
    },
  ],

  implementation: {
    language: 'typescript',
    title: 'In-Memory Single-Flight Request Coalescer',
    filename: 'SingleFlightCoalescer.ts',
    explanation:
      'This battle-tested utility ensures that even if 10,000 requests hit this node for the same key while cache is empty, the database loader function executes exactly ONCE.',
    code: `export class SingleFlight<T> {
  private inFlight = new Map<string, Promise<T>>()

  /**
   * Executes the loader only if another call with the same key
   * is not already in flight. Otherwise, reuses the pending promise.
   */
  async do(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key)
    if (existing) {
      // Coalesce: wait for the already running query
      return existing
    }

    const promise = (async () => {
      try {
        return await loader()
      } finally {
        // Always clean up after resolution or failure
        this.inFlight.delete(key)
      }
    })()

    this.inFlight.set(key, promise)
    return promise
  }
}

// ==========================================
// Usage Example in an Express / Fastify API:
// ==========================================
const dealFlight = new SingleFlight<DealData>()

async function getDealDetails(dealId: string): Promise<DealData> {
  // 1. Check Redis Cache
  const cached = await redis.get(\`deal:\${dealId}\`)
  if (cached) return JSON.parse(cached)

  // 2. Collapse concurrent cache misses into 1 DB query
  return dealFlight.do(\`deal:\${dealId}\`, async () => {
    // Double check cache in case a previous coalesced call just filled it
    const recheck = await redis.get(\`deal:\${dealId}\`)
    if (recheck) return JSON.parse(recheck)

    // 3. Exactly 1 query hits PostgreSQL
    const freshData = await db.query('SELECT * FROM deals WHERE id = $1', [dealId])

    // 4. Save to Redis with a 60s TTL + random jitter (55s - 65s) to prevent sync expiration
    const jitter = Math.floor(Math.random() * 10) - 5
    await redis.set(\`deal:\${dealId}\`, JSON.stringify(freshData), 'EX', 60 + jitter)

    return freshData
  })
}`,
  },

  tradeoffs: {
    benefits: [
      'Protects database connections: DB load stays flat regardless of whether 100 or 100,000 requests arrive.',
      'Slashes P99 latency: 9,999 callers wait only as long as the 1st caller instead of queuing up behind a crashed DB.',
      'Cost-efficient: Eliminates the need to overprovision database read-replicas solely for expiration bursts.',
    ],
    drawbacks: [
      'In-memory SingleFlight operates per application instance (e.g., 20 Kubernetes pods still issue up to 20 queries rather than 1). Distributed locking is required for strict global deduplication.',
      'If the single loader hangs indefinitely without a timeout, all coalesced callers hang with it. Always enforce strict DB timeouts.',
    ],
  },

  debugging: {
    metrics: [
      'db.connection_pool.active_connections: Watch for rapid spikes approaching max_pool_size.',
      'redis.cache.miss_rate: Filter by specific hot keys; a sudden jump in miss rate matching a traffic surge signals a stampede.',
      'http.server.requests.latency.p99: Sharp divergence between P50 (cache hits) and P99 (stampeded cache misses).',
    ],
    logs: [
      'PostgreSQL: "FATAL: remaining connection slots are reserved for non-replication superuser connections"',
      'Redis: "NIL returned for key deal:42"',
      'App Logs: Multiple identical SQL queries with timestamps within the exact same millisecond.',
    ],
    alerts: [
      'Alert: DB Active Connections > 85% for more than 15 seconds.',
      'Alert: API P99 Latency > 1,500ms over 1-minute window.',
    ],
  },

  commonPitfalls: [
    'Static Expiration Clumping: Setting all cache keys to expire at exact hour boundaries (e.g. 12:00:00). Always apply TTL Jitter (+/- 10%).',
    'Unbounded Timeouts: If the single query hangs, thousands of clients hold open HTTP connections and run the app server out of memory.',
    'Overusing Distributed Locks: Acquiring a Redlock for every single cache miss introduces Redis latency and complex lock-renewal bugs. In-process single-flight + SWR is usually 10x faster and simpler.',
  ],

  quiz: [
    {
      id: 'q1',
      question: 'Why does a Cache Stampede cause a database crash even if overall system traffic has NOT increased?',
      options: [
        'Because the database cache memory is wiped when Redis expires a key.',
        'Because concurrent requests for the same expired key all miss simultaneously and duplicate the heavy query at the same instant.',
        'Because Redis shuts down automatically when a key reaches 0 TTL.',
        'Because the network bandwidth between Redis and PostgreSQL becomes saturated with delete events.',
      ],
      correctIndex: 1,
      explanation:
        'Correct! Under steady traffic (e.g. 2,000 req/sec), 99.9% of traffic is normally absorbed by cache. The moment the key expires, all 2,000 req/sec abruptly slam the database at once instead of 1-2 req/sec, causing a 1,000x instantaneous query multiplication.',
    },
    {
      id: 'q2',
      question: 'How does Request Coalescing (Single-Flight) solve the problem without increasing data staleness?',
      options: [
        'It disables cache expiration permanently.',
        'It forces all clients to retry their requests 10 seconds later.',
        'It allows only the first request to query the DB while other concurrent requests wait on that exact same in-flight promise.',
        'It replicates the database to 50 read replicas on demand.',
      ],
      correctIndex: 2,
      explanation:
        'Correct! Single-Flight tracks pending operations. If 500 requests arrive for "product-123" while query #1 is executing, all 500 requests pause and share query #1’s result the millisecond it returns, reducing DB load by 99.8%.',
    },
    {
      id: 'q3',
      question: 'Why is adding "Jitter" to TTL values a recommended best practice?',
      options: [
        'It encrypts the cache key in memory.',
        'It prevents millions of keys created at the same time from expiring at the exact same second in the future.',
        'It speeds up the Redis network protocol.',
        'It prevents SQL injection in cache queries.',
      ],
      correctIndex: 1,
      explanation:
        'Correct! If 100,000 product keys are cached during a midnight batch job with 1-hour TTL, all 100,000 expire together at 1:00 AM (Cache Avalanche). Jitter (e.g. 3600s +/- random(300s)) spreads expirations over a 10-minute window.',
    },
  ],

  practiceLab: {
    title: 'Lab Challenge: Flash Sale Inventory Lock',
    scenario:
      'You are leading engineering for a ticket booking portal. 100,000 users will visit the event page at exactly 10:00:00 AM. The event details key has a 60-second TTL.',
    challenge:
      'Design a multi-layered cache mitigation plan combining Stale-While-Revalidate, Request Coalescing, and TTL Jitter to guarantee that database queries remain under 10 QPS even during the 10:00 AM surge.',
  },

  navigation: {
    prev: {
      title: 'Caching Fundamentals & Cache-Aside',
      path: '/system-design/caching/caching-fundamentals',
    },
    next: {
      title: 'Cache Avalanche (Simultaneous Bulk Expiration)',
      path: '/system-design/caching/cache-avalanche',
    },
    relatedProblems: [
      { title: 'The Thundering Herd Problem', path: '/system-design/reliability/cascading-failure', tag: 'Concurrency' },
      { title: 'The Hot Key Problem', path: '/system-design/caching/hot-key', tag: 'Data Skew' },
      { title: 'The Retry Storm', path: '/system-design/reliability/retry-storm', tag: 'Reliability' },
    ],
    relatedPatterns: [
      { title: 'Request Coalescing (Single-Flight)', path: '/system-design/patterns#request-coalescing', tag: 'Deduplication' },
      { title: 'Stale-While-Revalidate (SWR)', path: '/system-design/patterns#swr', tag: 'Resilience' },
      { title: 'Probabilistic Early Expiration', path: '/system-design/patterns#xfetch', tag: 'Algorithm' },
    ],
  },
}
