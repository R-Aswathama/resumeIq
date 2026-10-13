import type { PatternItem } from '../types'

export const PATTERNS: PatternItem[] = [
  {
    id: 'single-flight',
    title: 'Request Coalescing (Single-Flight)',
    category: 'Caching & Concurrency',
    problemSolved: 'Eliminates duplicate in-flight operations. When 5,000 requests miss cache simultaneously for the same key, only 1 queries origin storage while 4,999 await that exact promise.',
    mechanism: 'Maintains an in-memory Map of active in-flight Promises per key. Subsequent callers register listeners on the existing Promise instead of starting duplicate I/O.',
    tradeoffs: 'Operates in-process per application node; if the single executing query hangs without a strict timeout, all coalesced callers wait with it.',
    relatedFailureModes: ['cache-stampede', 'thundering-herd'],
    codeSnippet: `const singleFlight = new Map<string, Promise<any>>()

async function fetchCoalesced(key: string, loader: () => Promise<any>) {
  if (singleFlight.has(key)) return singleFlight.get(key)
  const p = loader().finally(() => singleFlight.delete(key))
  singleFlight.set(key, p)
  return p
}`,
  },
  {
    id: 'transactional-outbox',
    title: 'Transactional Outbox & CDC',
    category: 'Distributed Transactions',
    problemSolved: 'Solves the Dual Write problem. Ensures that writing to a relational database and publishing an event to Kafka/RabbitMQ is guaranteed atomic and resilient to process crashes.',
    mechanism: 'Instead of directly calling message brokers, the business logic inserts the outgoing message into an "outbox" table within the exact same ACID database transaction. A separate relay process (or Debezium CDC) streams committed outbox rows to the broker.',
    tradeoffs: 'Introduces slight message propagation latency (typically 50-200ms) and requires downstream consumers to be idempotent to handle at-least-once delivery.',
    relatedFailureModes: ['dual-write-problem', 'distributed-transactions'],
    codeSnippet: `BEGIN TRANSACTION;
  INSERT INTO payments (id, user_id, amount, status) VALUES ('pay_1', 'usr_9', 99, 'succeeded');
  INSERT INTO outbox (aggregate_id, event_type, payload) VALUES ('pay_1', 'PaymentCompleted', '{"amount": 99}');
COMMIT;
-- Separate worker or CDC replays outbox into Kafka broker with at-least-once guarantees.`,
  },
  {
    id: 'idempotency-key',
    title: 'Idempotency Keys & Deduplication',
    category: 'Messaging & Payments',
    problemSolved: 'Guarantees that re-executing a mutation (due to network timeouts, retries, or duplicate webhooks) produces the exact same result without duplicate side-effects (e.g. charging a card twice).',
    mechanism: 'Clients generate a unique UUID v4 idempotency key per logical user intent. The server stores (idempotency_key, response_hash) in Redis or SQL with a unique constraint before executing work.',
    tradeoffs: 'Requires storage overhead and TTL cleanup for keys, plus client cooperation in generating consistent keys across retries.',
    relatedFailureModes: ['duplicate-payment', 'double-booking', 'retry-storm'],
    codeSnippet: `async function handlePayment(key: string, paymentData: any) {
  const cached = await redis.get(\`idemp:\${key}\`)
  if (cached) return JSON.parse(cached) // Return original response immediately

  const result = await stripe.charge(paymentData)
  await redis.set(\`idemp:\${key}\`, JSON.stringify(result), 'EX', 86400) // 24hr cache
  return result
}`,
  },
  {
    id: 'backoff-jitter',
    title: 'Exponential Backoff with Full Jitter',
    category: 'Reliability & Resilience',
    problemSolved: 'Prevents client retries from clustering together into synchronized wave spikes (Retry Storms) that prevent failing downstream services from recovering.',
    mechanism: 'Delay = random(0, min(max_delay, base * 2 ^ attempt)). Randomizing sleep time evenly distributes retry load across time.',
    tradeoffs: 'Increases the latency of retried operations for clients, but guarantees overall system survival.',
    relatedFailureModes: ['retry-storm', 'cascading-failure'],
    codeSnippet: `function getBackoffWithJitter(attempt: number, base = 100, maxDelay = 10000): number {
  const maxExponential = Math.min(maxDelay, base * Math.pow(2, attempt))
  return Math.floor(Math.random() * maxExponential) // Full Jitter
}`,
  },
  {
    id: 'circuit-breaker',
    title: 'Circuit Breaker Pattern',
    category: 'Reliability & Fault Tolerance',
    problemSolved: 'Fails fast when a remote dependency is down, preventing threads and connection pools from blocking on doomed RPC calls and dragging down the entire system.',
    mechanism: 'Three states: Closed (normal), Open (failing, immediately returns fallback without calling dependency), and Half-Open (allows trial requests to check if dependency healed).',
    tradeoffs: 'Requires configuring failure rate thresholds and fallback responses (e.g. returning cached recommendations or empty lists).',
    relatedFailureModes: ['cascading-failure', 'thundering-herd'],
    codeSnippet: `class CircuitBreaker {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED'
  failureThreshold = 5
  // If failure rate > threshold in 10s window: trip to OPEN and fail immediately.
}`,
  },
  {
    id: 'hybrid-fanout',
    title: 'Hybrid Fan-Out (Push on Write, Pull on Read)',
    category: 'Data Feeds',
    problemSolved: 'Balances write amplification against read latency in social feeds. Protects against the Celebrity Problem when high-profile accounts post.',
    mechanism: 'Regular users push posts directly to their followers’ timelines (Fan-out on Write). Celebrities (>50k followers) do NOT fan-out; instead, their followers pull celebrity posts dynamically upon opening the feed.',
    tradeoffs: 'Feed readers must merge the pre-computed timeline inbox with dynamic celebrity posts and sort by timestamp on read.',
    relatedFailureModes: ['celebrity-problem', 'hot-partition'],
    codeSnippet: `if (author.followerCount > 50000) {
  // Celebrity: Store in author's outbox only
  await db.posts.insert(post)
} else {
  // Normal: Fan-out on write to follower timelines in Redis
  await pushToFollowers(author.followers, post)
}`,
  },
  {
    id: 'saga-pattern',
    title: 'Saga Pattern (Choreography & Orchestration)',
    category: 'Distributed Transactions',
    problemSolved: 'Executes complex multi-service business workflows (e.g. Book Flight → Book Hotel → Charge Card) across distributed microservices without blocking database 2PC locks.',
    mechanism: 'Decomposes a transaction into a sequence of local transactions. If any step fails, the Saga executes compensating transactions in reverse order to roll back earlier changes.',
    tradeoffs: 'Eventual consistency: intermediate states are visible to external observers. Compensating transactions must never fail.',
    relatedFailureModes: ['distributed-transactions', 'dual-write-problem'],
  },
  {
    id: 'consistent-hashing',
    title: 'Consistent Hashing with Virtual Nodes',
    category: 'Data Distribution & Partitioning',
    problemSolved: 'Minimizes key redistribution when cluster nodes are added or removed from $O(N)$ keys to $O(K/N)$ keys, preventing massive cache misses and database thundering herds.',
    mechanism: 'Maps both server nodes and cache keys to a $360^\\circ$ hash ring ($2^{32}-1$). Each server possesses multiple virtual nodes across the ring to ensure smooth, uniform distribution.',
    tradeoffs: 'Requires maintaining cluster topology views and client-side hash ring routing.',
    relatedFailureModes: ['hot-partition', 'cache-avalanche'],
  },
]
