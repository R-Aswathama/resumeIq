import type { Lesson } from '../../types'

export const dualWriteOutboxLesson: Lesson = {
  slug: 'dual-write-problem',
  title: 'The Dual Write Problem & Transactional Outbox',
  moduleSlug: 'transactions',
  moduleTitle: 'Module 9 — Distributed Transactions & Consistency',
  difficulty: 'advanced',
  estimatedMinutes: 18,
  badge: 'failure-mode',
  summary:
    'When an application needs to update a database and publish an event to a message broker (Kafka, RabbitMQ, SQS), doing so in two separate steps inevitably leads to data inconsistency. If the application crashes or network times out between steps, either the database update is committed without the event, or the event is sent without the database update.',
  prerequisites: [
    { title: 'ACID Database Transactions', path: '/system-design/databases/acid-transactions' },
    { title: 'Message Queues & Event-Driven Systems', path: '/system-design/messaging/queues-vs-streams' },
  ],

  intuition: {
    overview:
      'In modern microservice architectures, business state lives in databases (PostgreSQL, MySQL), while inter-service workflows rely on message streams (Kafka). Keeping both systems 100% in sync without expensive distributed 2-Phase Commit (2PC) locks is one of the most critical engineering problems in distributed systems.',
    analogy: {
      title: 'The Restaurant Cash Register and Kitchen Ticket',
      story:
        'Imagine a busy diner. A customer orders a steak dinner and pays $30 at the cash register. The cashier enters the charge into the register, and then intends to turn around and slide a paper ticket into the kitchen window so the chef cooks the meal.\n\nNow imagine right as the cashier enters the payment into the register, the power suddenly flickers or the cashier suffers a fainting spell. The cash register committed the $30 charge, but the paper ticket was never passed to the chef. The customer waits 45 minutes for a steak that will never be cooked.\n\nAlternatively, what if the cashier slipped the ticket to the kitchen first, but the register crashed before recording the payment? The customer gets free steak and the restaurant loses money.',
      takeaway:
        'The cash register is your database; the kitchen window is your Kafka topic. You cannot guarantee two independent operations succeed together across independent systems without an atomic mechanism.',
    },
  },

  beforeArchitecture: {
    description: 'A naive microservice updating DB and publishing events directly:',
    flow: [
      'Client issues POST /orders/checkout with order details.',
      'Order Service begins SQL transaction: `INSERT INTO orders ...` and commits.',
      'Order Service calls message broker: `kafkaProducer.send("order_created", payload)`.',
      'Shipping Service and Notification Service consume event and fulfill the order.',
    ],
  },

  whatGoesWrong: {
    trigger: 'A process crash, container OOMKilled, deployment restart, or network partition occurs between the database commit and the broker call.',
    realWorldScenario:
      'A customer places an order. Their credit card is charged and saved to PostgreSQL. Right after the DB commit, the Kubernetes node evicts the pod due to memory pressure. The Kafka message is never emitted. Downstream fulfillment never ships the goods, leading to lost revenue and angry customers.',
    symptoms: [
      'Database records exist with status "PAID" or "APPROVED", but downstream microservices have zero record of the event.',
      'Ghost orders where customers are billed but never receive shipment or confirmation emails.',
      'Manual database patch scripts run by engineers during weekly reconciliation to fix orphaned rows.',
      'Silent cross-service state desynchronization that only surfaces days later in customer support tickets.',
    ],
  },

  failureFlow: {
    title: 'The Anatomy of a Dual Write Inconsistency',
    description: 'Examine the fatal race window between Step 2 and Step 3:',
    steps: [
      {
        step: 1,
        actor: 'App Server',
        action: 'Service receives checkout mutation and opens DB transaction.',
        status: 'normal',
        note: 'Payload validated; order row prepared.',
      },
      {
        step: 2,
        actor: 'Database',
        action: 'Database executes `COMMIT TRANSACTION`. Order is permanently saved to disk.',
        status: 'normal',
        note: 'Point of no return: DB transaction has committed.',
      },
      {
        step: 3,
        actor: 'App Server',
        action: 'App server tries to call `kafkaProducer.send()`, but network socket times out.',
        status: 'critical',
        note: 'Exception thrown or process killed before packet reaches broker.',
      },
      {
        step: 4,
        actor: 'Queue',
        action: 'Kafka topic never receives the event.',
        status: 'critical',
        note: 'Downstream workers remain completely oblivious.',
      },
      {
        step: 5,
        actor: 'Worker',
        action: 'Fulfillment microservice never triggers warehouse packaging.',
        status: 'critical',
        note: 'Customer money is taken; product is never dispatched.',
      },
    ],
  },

  rootCause:
    'Lack of distributed atomicity. A relational database commit and an external network RPC to Kafka reside in two distinct failure domains. In the absence of heavy Two-Phase Commit (2PC) distributed transactions (which kill throughput and introduce single-point-of-failure coordinators), standard two-step writes cannot be atomic.',

  naiveSolution: {
    title: 'Naive Solution: Just wrap the Kafka call in a Try-Catch Retry Loop',
    explanation:
      'Wrapping the Kafka call in a while loop with retries inside the request handler: `try { kafka.send() } catch { retry() }`.',
    whyItFails:
      'If the application process itself crashes (e.g. SIGKILL, container eviction, hardware fault), in-memory retry loops vanish instantly. Furthermore, reversing the order (publish to Kafka first, then DB commit) is equally flawed: if the DB commit fails, Kafka already emitted a phantom event for an order that does not exist in the database!',
  },

  correctApproaches: [
    {
      name: 'The Transactional Outbox Pattern + Change Data Capture (CDC)',
      summary: 'Store outgoing events in an "outbox" table inside the same local database transaction.',
      howItWorks:
        'Instead of calling Kafka directly, the business logic inserts the outgoing message payload into an `outbox` table within the exact same ACID database transaction as the order record. If the transaction rolls back, neither row is saved. If it commits, both are saved atomically. A separate CDC relay (e.g. Debezium) tails the database Write-Ahead Log (WAL) and publishes rows to Kafka reliably.',
      bestFor: 'Gold-standard enterprise architectures requiring 100% reliable event publication.',
    },
    {
      name: 'Transactional Outbox with Scheduled Poller',
      summary: 'A simpler alternative to CDC using an indexed outbox table and scheduled worker.',
      howItWorks:
        'Business code writes to the outbox table atomically. A background worker periodically queries `SELECT * FROM outbox WHERE processed = false ORDER BY id LIMIT 100`, publishes them to Kafka, and marks them processed.',
      bestFor: 'Small to medium architectures where deploying Kafka Connect and Debezium adds excessive operational overhead.',
    },
    {
      name: 'Idempotent Consumer Deduplication',
      summary: 'Ensure downstream consumers handle at-least-once delivery duplicates gracefully.',
      howItWorks:
        'Because outbox relays guarantee at-least-once delivery, consumers must check an idempotency record or message ID unique constraint before processing events.',
      bestFor: 'Mandatory pairing with any outbox implementation to prevent duplicate business side-effects.',
    },
  ],

  implementation: {
    language: 'typescript',
    title: 'Transactional Outbox SQL Commit with Polling Relay',
    filename: 'transactionalOutbox.ts',
    code: `import { PoolClient } from 'pg'

interface OrderPayload {
  orderId: string
  userId: string
  amount: number
}

export class OrderService {
  constructor(
    private dbPool: any,
    private kafkaProducer: any
  ) {}

  // 1. ATOMIC BUSINESS COMMIT: Write Order + Outbox in one ACID transaction
  async createOrder(payload: OrderPayload): Promise<void> {
    const client: PoolClient = await this.dbPool.connect()
    try {
      await client.query('BEGIN')

      // Insert domain entity
      await client.query(
        \`INSERT INTO orders (id, user_id, amount, status) VALUES ($1, $2, $3, 'PAID')\`,
        [payload.orderId, payload.userId, payload.amount]
      )

      // Insert outgoing event into the OUTBOX table in the SAME transaction!
      const outboxEvent = {
        aggregate_id: payload.orderId,
        event_type: 'OrderCreated',
        payload: JSON.stringify(payload),
        created_at: new Date(),
      }

      await client.query(
        \`INSERT INTO outbox (id, aggregate_id, event_type, payload, processed)
         VALUES (gen_random_uuid(), $1, $2, $3, false)\`,
        [outboxEvent.aggregate_id, outboxEvent.event_type, outboxEvent.payload]
      )

      // Atomically commit both records together
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  // 2. BACKGROUND OUTBOX RELAY: Reads committed outbox rows and publishes to Kafka
  async relayOutboxMessages(): Promise<number> {
    const client = await this.dbPool.connect()
    try {
      // Lock rows to prevent multiple relay workers from racing
      const { rows } = await client.query(
        \`SELECT id, aggregate_id, event_type, payload
         FROM outbox
         WHERE processed = false
         ORDER BY created_at ASC
         LIMIT 50
         FOR UPDATE SKIP LOCKED\`
      )

      for (const event of rows) {
        // Publish to Kafka broker with at-least-once delivery
        await this.kafkaProducer.send({
          topic: 'order_events',
          key: event.aggregate_id,
          value: event.payload,
        })

        // Mark as processed in database
        await client.query(
          \`UPDATE outbox SET processed = true, processed_at = NOW() WHERE id = $1\`,
          [event.id]
        )
      }

      return rows.length
    } finally {
      client.release()
    }
  }
}`,
    explanation:
      'Notice that the business mutation never talks to Kafka directly. Both the order record and the outbox event commit together in an atomic SQL boundary. Even if the node crashes immediately after COMMIT, the outbox record sits safely on disk ready to be relayed on reboot.',
  },

  tradeoffs: {
    benefits: [
      'Eliminates the Dual Write problem entirely: 100% guarantee that every committed order generates an event.',
      'No 2-Phase Commit (2PC) overhead: uses standard local database transactions.',
      'Survives catastrophic server crashes and network partitions without data loss.',
    ],
    drawbacks: [
      'Introduces slight event delivery latency (typically 50ms-200ms) compared to immediate in-process publishing.',
      'Guarantees at-least-once delivery: downstream consumers MUST be idempotent to handle potential duplicate relays.',
      'Requires maintenance of the outbox table (e.g. purging processed rows older than 7 days).',
    ],
  },

  debugging: {
    metrics: [
      'Unprocessed Outbox Count (`outbox_lag_count`): Number of rows with `processed = false`. A rising trend indicates a relay bottleneck.',
      'Outbox Relay Duration (`outbox_publish_latency_ms`): Time elapsed between `created_at` and `processed_at`.',
      'Kafka Publish Error Rate (`kafka_producer_failures_total`): Indicates broker reachability issues.',
    ],
    logs: [
      'INFO: Order [ord_901] committed with outbox event [evt_112] in 8ms.',
      'WARN: Kafka relay disconnected while publishing [evt_112]. Retrying next cycle.',
    ],
    alerts: [
      'Alert: OutboxBacklog > 500 unprocessed rows for > 5 minutes (P1 - Event delivery delay).',
      'Alert: OutboxTableSize > 10,000,000 rows (Indicates purge cron is failing).',
    ],
  },

  commonPitfalls: [
    'Publishing to Kafka inside the DB transaction before the COMMIT: if the DB commit fails due to a constraint violation, the event was already published to the world!',
    'Forgetting to implement consumer-side idempotency keys: at-least-once relays will cause duplicate charges if consumers do not deduplicate.',
    'Allowing the outbox table to grow infinitely without automated table partitioning or TTL cleanup jobs.',
  ],

  quiz: [
    {
      id: 'q1',
      question: 'Why is publishing directly to Kafka right after committing a DB write inherently unsafe?',
      options: [
        'Kafka does not support JSON payloads.',
        'If the application crashes or network fails between the DB commit and Kafka call, the event is permanently lost while the DB keeps the state.',
        'Relational databases automatically delete rows if Kafka is not reachable.',
        'Kafka requires all messages to be written synchronously on the main UI thread.',
      ],
      correctIndex: 1,
      explanation:
        'Two separate remote operations cannot be made atomic without distributed locking. A crash in between produces silent state desynchronization.',
    },
    {
      id: 'q2',
      question: 'How does the Transactional Outbox pattern achieve atomic consistency?',
      options: [
        'By disabling database transactions completely.',
        'By inserting the event payload into an "outbox" table within the exact same local ACID database transaction as the business entity.',
        'By calling Kafka first, waiting 5 seconds, and then writing to SQL.',
        'By using DNS round-robin to balance writes.',
      ],
      correctIndex: 1,
      explanation:
        'Because both the business entity and the outbox event are written within the same local database transaction, they succeed or fail together atomically.',
    },
    {
      id: 'q3',
      question: 'What delivery guarantee does the Transactional Outbox pattern provide?',
      options: [
        'At-most-once delivery (events can be lost).',
        'Strictly zero delivery.',
        'At-least-once delivery (events are guaranteed to arrive, but potential duplicates must be deduplicated by consumers).',
        'Instantaneous zero-latency delivery.',
      ],
      correctIndex: 2,
      explanation:
        'The relay guarantees events will not be lost (at-least-once). If the relay crashes right after publishing to Kafka before marking the DB row processed, it may re-send the message on reboot. Downstream consumers must be idempotent.',
    },
    {
      id: 'q4',
      question: 'What is Change Data Capture (CDC) in the context of the Outbox pattern?',
      options: [
        'A tool that automatically deletes customer passwords.',
        'A mechanism (like Debezium) that reads the database Write-Ahead Log (WAL) directly and streams outbox insertions to Kafka without polling queries.',
        'A CSS framework for responsive data tables.',
        'A browser cookie used for session tracking.',
      ],
      correctIndex: 1,
      explanation:
        'CDC tools inspect low-level database transaction logs (PostgreSQL WAL or MySQL binlog) to stream changes to Kafka with near-zero latency and minimal DB query overhead.',
    },
  ],

  practiceLab: {
    title: 'Lab Challenge: Build an Outbox Relay with At-Least-Once Delivery',
    scenario:
      'You are building a payment processing gateway. During load testing, 1.2% of orders have money deducted in PostgreSQL, but the shipping fulfillment service never receives the event due to pod restarts.',
    challenge:
      'Refactor the checkout endpoint to write to an outbox table inside the same transaction, implement a concurrent-safe worker using `FOR UPDATE SKIP LOCKED`, and verify zero lost events under chaos testing.',
  },

  navigation: {
    prev: { title: 'The Celebrity Problem', path: '/system-design/news-feeds/celebrity-problem' },
    next: { title: 'The Retry Storm & Cascading Failures', path: '/system-design/reliability/retry-storm' },
    relatedProblems: [
      { title: 'The Retry Storm', path: '/system-design/reliability/retry-storm', tag: 'Reliability' },
      { title: 'Double Booking & Inventory Overselling', path: '/system-design/concurrency/double-booking', tag: 'Concurrency' },
    ],
    relatedPatterns: [
      { title: 'Transactional Outbox & CDC', path: '/system-design/patterns#transactional-outbox', tag: 'Transactions' },
      { title: 'Saga Pattern', path: '/system-design/patterns#saga-pattern', tag: 'Distributed' },
    ],
  },
}
