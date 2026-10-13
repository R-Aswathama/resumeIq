import type { LearningTrack, ModuleItem } from '../types'

export const MODULES: ModuleItem[] = [
  {
    slug: 'prerequisites',
    title: 'Module 0 — Foundations & Networking',
    tagline: 'HTTP, servers, latency vs throughput, vertical vs horizontal scaling, and core building blocks.',
    lessons: [
      { slug: 'how-the-internet-works', title: 'How the Internet Works (Browser to Server)', difficulty: 'beginner', estimatedMinutes: 8 },
      { slug: 'what-is-a-server', title: 'What is a Server? (CPU, RAM, Disk & Network)', difficulty: 'beginner', estimatedMinutes: 10 },
      { slug: 'apis-and-protocols', title: 'APIs & HTTP Methods (REST, RPC, Status Codes)', difficulty: 'beginner', estimatedMinutes: 9 },
      { slug: 'scaling-basics', title: 'Vertical vs Horizontal Scaling & Load Balancers', difficulty: 'beginner', estimatedMinutes: 12 },
    ],
  },
  {
    slug: 'caching',
    title: 'Module 1 — Caching & Failure Modes',
    tagline: 'Cache-aside, eviction strategies, cache stampedes, penetration, and TTL jitter.',
    lessons: [
      { slug: 'caching-fundamentals', title: 'Caching Fundamentals & Cache-Aside', difficulty: 'beginner', estimatedMinutes: 10 },
      { slug: 'cache-stampede', title: 'Cache Stampede (Thundering Herd on Expired Key)', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 15, isGoldStandard: true },
      { slug: 'cache-avalanche', title: 'Cache Avalanche (Simultaneous Bulk Expiration)', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 11 },
      { slug: 'cache-penetration', title: 'Cache Penetration & Bloom Filters', difficulty: 'intermediate', badge: 'pattern', estimatedMinutes: 12 },
      { slug: 'hot-key', title: 'The Hot Key Problem (Single-Node Overload)', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 14 },
    ],
  },
  {
    slug: 'partitioning',
    title: 'Module 2 — Partitioning & Sharding',
    tagline: 'Horizontal partitioning, consistent hashing rings, hot partitions, and rebalancing.',
    lessons: [
      { slug: 'sharding-fundamentals', title: 'Database Sharding & Partition Keys', difficulty: 'intermediate', estimatedMinutes: 12 },
      { slug: 'consistent-hashing', title: 'Consistent Hashing with Virtual Nodes', difficulty: 'intermediate', badge: 'pattern', estimatedMinutes: 16 },
      { slug: 'hot-partition', title: 'Hot Partition (Uneven Key Distribution)', difficulty: 'advanced', badge: 'failure-mode', estimatedMinutes: 13 },
      { slug: 'cross-shard-queries', title: 'Cross-Shard Joins & Distributed Queries', difficulty: 'advanced', badge: 'debugging', estimatedMinutes: 15 },
    ],
  },
  {
    slug: 'news-feeds',
    title: 'Module 3 — News Feeds & Celebrity Problem',
    tagline: 'Fan-out on write vs read, hybrid fan-out, timeline merging, and high-follower bottlenecks.',
    lessons: [
      { slug: 'fanout-write-vs-read', title: 'Fan-out on Write vs Fan-out on Read', difficulty: 'intermediate', estimatedMinutes: 12 },
      { slug: 'celebrity-problem', title: 'The Celebrity Problem (100M Follower Write Amplification)', difficulty: 'advanced', badge: 'failure-mode', estimatedMinutes: 18, isGoldStandard: true },
      { slug: 'feed-pagination', title: 'Feed Caching & Cursor-Based Pagination', difficulty: 'intermediate', badge: 'pattern', estimatedMinutes: 11 },
    ],
  },
  {
    slug: 'concurrency',
    title: 'Module 4 — Concurrency & Race Conditions',
    tagline: 'Atomic operations, optimistic locking, double booking, and inventory overselling.',
    lessons: [
      { slug: 'race-conditions', title: 'Race Conditions & Lost Updates in Databases', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 12 },
      { slug: 'optimistic-vs-pessimistic-locking', title: 'Optimistic vs Pessimistic Locking', difficulty: 'intermediate', badge: 'pattern', estimatedMinutes: 14 },
      { slug: 'double-booking', title: 'Double Booking & Atomic Conditional Writes', difficulty: 'advanced', badge: 'case-study', estimatedMinutes: 16 },
    ],
  },
  {
    slug: 'replication',
    title: 'Module 5 — Replication & Consistency',
    tagline: 'Single-leader, multi-leader, replica lag, eventual consistency, and quorums.',
    lessons: [
      { slug: 'replication-models', title: 'Leader-Follower Replication & Failover', difficulty: 'intermediate', estimatedMinutes: 12 },
      { slug: 'replica-lag', title: 'Replica Lag & Read-After-Write Inconsistency', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 14 },
      { slug: 'quorum-consistency', title: 'Quorum Reads and Writes (W + R > N)', difficulty: 'advanced', badge: 'pattern', estimatedMinutes: 15 },
    ],
  },
  {
    slug: 'transactions',
    title: 'Module 6 — Distributed Transactions & Outbox',
    tagline: 'Dual write problem, 2-phase commit drawbacks, and the Transactional Outbox pattern.',
    lessons: [
      { slug: 'dual-write-problem', title: 'The Dual Write Problem (DB vs Message Broker)', difficulty: 'advanced', badge: 'failure-mode', estimatedMinutes: 16, isGoldStandard: true },
      { slug: 'transactional-outbox', title: 'Transactional Outbox & Change Data Capture (CDC)', difficulty: 'advanced', badge: 'pattern', estimatedMinutes: 18 },
    ],
  },
  {
    slug: 'saga',
    title: 'Module 7 — Saga Pattern & Workflows',
    tagline: 'Multi-service business transactions, orchestration vs choreography, and compensations.',
    lessons: [
      { slug: 'saga-pattern', title: 'The Saga Pattern (Distributed Transactions Without 2PC)', difficulty: 'advanced', badge: 'pattern', estimatedMinutes: 17 },
      { slug: 'compensating-transactions', title: 'Compensating Actions & Partial Failure Recovery', difficulty: 'advanced', badge: 'debugging', estimatedMinutes: 15 },
    ],
  },
  {
    slug: 'messaging',
    title: 'Module 8 — Messaging Systems & Queues',
    tagline: 'Queues vs Event Streams, delivery semantics, poison messages, DLQs, and consumer lag.',
    lessons: [
      { slug: 'message-queues-vs-streams', title: 'Message Queues vs Event Streams (RabbitMQ vs Kafka)', difficulty: 'intermediate', estimatedMinutes: 14 },
      { slug: 'idempotent-consumers', title: 'Duplicate Messages & Idempotency Keys', difficulty: 'intermediate', badge: 'pattern', estimatedMinutes: 15 },
      { slug: 'poison-messages-dlq', title: 'Poison Messages & Dead Letter Queues (DLQ)', difficulty: 'intermediate', badge: 'debugging', estimatedMinutes: 12 },
    ],
  },
  {
    slug: 'reliability',
    title: 'Module 9 — Reliability & Cascading Failures',
    tagline: 'Cascading outages, retry storms, exponential backoff + jitter, circuit breakers, and bulkheads.',
    lessons: [
      { slug: 'retry-storm', title: 'The Retry Storm & Exponential Backoff with Jitter', difficulty: 'intermediate', badge: 'failure-mode', estimatedMinutes: 15, isGoldStandard: true },
      { slug: 'cascading-failure', title: 'Cascading Failures & The Thundering Herd', difficulty: 'advanced', badge: 'failure-mode', estimatedMinutes: 16 },
      { slug: 'circuit-breaker-bulkhead', title: 'Circuit Breakers & Bulkhead Isolation', difficulty: 'advanced', badge: 'pattern', estimatedMinutes: 18 },
    ],
  },
]

export const LEARNING_TRACKS: LearningTrack[] = [
  {
    id: 'beginner',
    title: 'Start Here: Absolute Beginner',
    headline: 'From First Principles to Distributed Thinking',
    audience: 'First-year college students & developers new to backend architectures.',
    description: 'Build intuition with plain-English real-world analogies before diving into technical details. Learn how servers, networking, and databases interact under simple workloads.',
    accentColor: 'from-emerald-500/20 to-teal-500/20 border-teal-500/30 text-teal-700 dark:text-teal-300',
    firstLessonPath: '/system-design/prerequisites/how-the-internet-works',
    highlights: ['Zero prior distributed systems knowledge required', 'Physical world analogies (kitchens, libraries, mailboxes)', 'Core networking, HTTP, and single-server bottlenecks'],
  },
  {
    id: 'interview',
    title: 'Interview Preparation Track',
    headline: 'L4 / L5 / L6 System Design Interview Fluency',
    audience: 'Engineers preparing for top-tier tech system design rounds.',
    description: 'Master the named failure modes that interviewers test: Cache Stampedes, Celebrity Problems, Dual Writes, Consistent Hashing, and Idempotency.',
    accentColor: 'from-indigo-500/20 to-blue-500/20 border-indigo-500/30 text-indigo-700 dark:text-indigo-300',
    firstLessonPath: '/system-design/caching/cache-stampede',
    highlights: ['High-frequency interview failure patterns', 'Capacity estimations & trade-off articulation', 'Case studies: Twitter, Ticketmaster, Uber, and Payments'],
  },
  {
    id: 'production',
    title: 'Production Engineering & SRE Track',
    headline: 'Failure Mode Explorer, Outages & Debugging',
    audience: 'Working engineers and SREs debugging real-world production incidents.',
    description: 'Start from symptoms (high CPU, duplicate orders, replica lag) to find the likely root cause, inspect production metrics/logs, and implement battle-tested fixes.',
    accentColor: 'from-amber-500/20 to-orange-500/20 border-amber-500/30 text-amber-700 dark:text-amber-300',
    firstLessonPath: '/system-design/caching/cache-stampede#production-debugging',
    highlights: ['Symptom-first investigation matrix', 'Real Prometheus / Grafana metrics & alert rules', 'Resilience patterns: Circuit Breakers, Outbox, and Jitter'],
  },
]
