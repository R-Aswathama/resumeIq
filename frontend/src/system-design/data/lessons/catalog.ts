import type { Lesson, Difficulty, ContentBadge } from '../../types'
import { MODULES } from '../modules'

interface LessonSeed {
  slug: string
  title: string
  moduleSlug: string
  difficulty: Difficulty
  badge: ContentBadge
  estimatedMinutes: number
  summary: string
  analogyTitle: string
  analogyStory: string
  analogyTakeaway: string
  normalFlow: string[]
  trigger: string
  symptoms: string[]
  rootCause: string
  naiveAttempt: string
  whyNaiveFails: string
  solutions: { name: string; summary: string; howItWorks: string; bestFor: string }[]
  codeSnippet: string
  codeFilename: string
  codeExplanation: string
  benefits: string[]
  drawbacks: string[]
  metrics: string[]
  pitfalls: string[]
  quizQuestions: { question: string; options: string[]; correctIndex: number; explanation: string }[]
  challenge: string
}

export const LESSON_SEEDS: Record<string, LessonSeed> = {
  // --- MODULE 0: FOUNDATIONS ---
  'how-the-internet-works': {
    slug: 'how-the-internet-works',
    title: 'How the Internet Works (Browser to Server)',
    moduleSlug: 'prerequisites',
    difficulty: 'beginner',
    badge: 'pattern',
    estimatedMinutes: 8,
    summary:
      'Understanding the journey of an HTTP request: DNS resolution, TCP three-way handshake, TLS negotiation, routing through CDNs and reverse proxies, and socket teardown.',
    analogyTitle: 'The Postal Letter with Delivery Confirmation',
    analogyStory:
      'When you mail a letter to a friend in another city, you don’t drive across the country yourself. You write an address on an envelope, consult a phonebook (DNS) for the exact street number, establish a confirmed handshake with the mail carrier (TCP), seal the letter in tamper-evident envelope (TLS encryption), and let postal sorting hubs (routers and CDNs) forward the packet hop by hop.',
    analogyTakeaway:
      'The Internet is a packet-switched network. Every byte travels as routed packets subject to latency, packet loss, and physical wire constraints.',
    normalFlow: [
      'Browser looks up domain IP address via recursive DNS resolver.',
      'Client establishes TCP socket connection via SYN -> SYN-ACK -> ACK.',
      'TLS 1.3 handshake negotiates cipher suite and session keys.',
      'Browser transmits HTTP GET request; server streams HTTP response packets.',
    ],
    trigger: 'DNS lookup failure, intermediate packet loss, or MTU black holes.',
    symptoms: [
      'DNS resolution timeouts (NXDOMAIN or SERVFAIL).',
      'High Time To First Byte (TTFB) exceeding 2,000ms.',
      'TCP connection resets (ECONNRESET) under network churn.',
    ],
    rootCause:
      'Physical latency (speed of light in fiber optic cables: ~200km/ms) multiplied across round-trip handshakes before the first byte of payload data is delivered.',
    naiveAttempt: 'Opening a brand new TCP+TLS connection for every single HTTP request.',
    whyNaiveFails:
      'Each new TLS 1.3 connection requires 2-3 round trips (RTT). At 100ms RTT, users wait 300ms before any request data is even sent.',
    solutions: [
      {
        name: 'HTTP/2 & HTTP/3 Connection Multiplexing',
        summary: 'Reuse a single persistent connection across hundreds of concurrent streams.',
        howItWorks: 'HTTP/2 interleaves binary frames over a single TCP socket. HTTP/3 uses QUIC over UDP to eliminate head-of-line blocking.',
        bestFor: 'Modern web and mobile client communications.',
      },
      {
        name: 'Edge Anycast CDN Termination',
        summary: 'Terminate TCP/TLS at the nearest edge PoP.',
        howItWorks: 'Cloudflare/CloudFront terminates the TLS handshake 10ms away from the user, maintaining persistent warmed TCP connections back to origin.',
        bestFor: 'Global web applications.',
      },
    ],
    codeFilename: 'tcpHandshake.ts',
    codeSnippet: `// TCP / HTTP persistent agent configuration in Node.js
import http from 'http'

const persistentAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 100,
  maxFreeSockets: 10,
  timeout: 60000, // 60s reuse window
})`,
    codeExplanation: 'Reusing persistent TCP sockets eliminates the 3-way handshake and TLS negotiation overhead for subsequent HTTP requests.',
    benefits: ['Sub-20ms TTFB for warm connections', 'Reduced server CPU spent on crypto handshakes'],
    drawbacks: ['Stateful connection tables must be maintained on proxies'],
    metrics: ['`http_req_duration`', '`tcp_handshake_duration_ms`', '`tls_handshake_duration_ms`'],
    pitfalls: ['Not enabling HTTP Keep-Alive', 'Ignoring DNS TTL caching on client side'],
    quizQuestions: [
      {
        question: 'What is the purpose of the TCP Three-Way Handshake?',
        options: ['To encrypt the HTTP payload', 'To establish synchronized sequence numbers and connection state between client and server', 'To look up the domain IP in DNS', 'To compress images'],
        correctIndex: 1,
        explanation: 'The SYN, SYN-ACK, ACK sequence synchronizes sequence numbers and verifies bidirectional reachability.',
      },
    ],
    challenge: 'Configure a persistent HTTP agent pool with keep-alive and measure the latency difference between cold and warm requests.',
  },

  'what-is-a-server': {
    slug: 'what-is-a-server',
    title: 'What is a Server? (CPU, RAM, Disk & Network)',
    moduleSlug: 'prerequisites',
    difficulty: 'beginner',
    badge: 'pattern',
    estimatedMinutes: 10,
    summary:
      'Hardware and OS resource bottlenecks: How CPU registers, L1/L2/L3 caches, RAM, NVMe SSDs, and network NIC queues determine the theoretical limits of your application.',
    analogyTitle: 'The Office Worker Desk and Filing Cabinet',
    analogyStory:
      'Think of your CPU as an office worker. The worker’s hands are CPU registers (0.5ns access). The top of the desk is RAM (100ns access: 200x slower). The filing cabinet down the hall is an NVMe SSD (100,000ns: 1,000x slower). And mailing a letter to a warehouse in another state is a network call (50,000,000ns: 500,000x slower).',
    analogyTakeaway:
      'Every layer of storage is orders of magnitude slower. Fast systems maximize work done in CPU cache and RAM while minimizing disk I/O and network round-trips.',
    normalFlow: [
      'OS schedules threads on CPU cores.',
      'Threads read data from RAM into L3/L2/L1 cache lines.',
      'CPU executes instructions in nanoseconds.',
      'Results written back to memory or flushed to socket buffer.',
    ],
    trigger: 'Thread starvation, memory leaks (OOM), or blocking synchronous disk/network I/O.',
    symptoms: ['100% CPU utilization with load average >> number of cores', 'High I/O wait (iowait) on Linux', 'Out Of Memory (OOMKilled) container termination'],
    rootCause: 'Threads blocking on synchronous I/O or saturating context-switch overhead across thousands of OS threads.',
    naiveAttempt: 'Spawning 1 OS thread per concurrent incoming user connection.',
    whyNaiveFails: 'Each OS thread consumes 1-2MB of stack RAM. Spawning 10,000 threads consumes 20GB of RAM just for thread stacks, triggering Linux kernel OOM.',
    solutions: [
      {
        name: 'Event-Driven Non-Blocking I/O (epoll / kqueue)',
        summary: 'Run a single thread (or 1 per CPU core) that multiplexes thousands of sockets.',
        howItWorks: 'The OS kernel notifies the event loop when a socket has data ready. Threads never block waiting for network packets.',
        bestFor: 'Node.js, Go goroutines, Nginx, Netty, Redis.',
      },
    ],
    codeFilename: 'nonBlockingIO.ts',
    codeSnippet: `// Non-blocking asynchronous I/O avoids blocking OS worker threads
import fs from 'fs/promises'

async function readConfigNonBlocking(path: string) {
  // Offloads I/O to libuv threadpool / kernel epoll
  const content = await fs.readFile(path, 'utf-8')
  return JSON.parse(content)
}`,
    codeExplanation: 'Non-blocking I/O releases the JavaScript thread to process thousands of other requests while disk reads complete.',
    benefits: ['Low memory footprint per connection', 'Eliminates thread context switching'],
    drawbacks: ['CPU-intensive tasks (e.g. video encoding) can block the event loop without worker pools'],
    metrics: ['`cpu_utilization`', '`memory_working_set_bytes`', '`iowait_percent`'],
    pitfalls: ['Performing synchronous crypto or heavy regex on the main event thread'],
    quizQuestions: [
      {
        question: 'Why is non-blocking event-driven I/O preferred for high-concurrency web servers?',
        options: ['It uses more CPU cores', 'It avoids spawning thousands of heavy OS threads that waste memory on thread stacks', 'It eliminates all network latency', 'It replaces relational databases'],
        correctIndex: 1,
        explanation: 'Event-driven architectures multiplex thousands of connections over a handful of threads, conserving RAM and CPU.',
      },
    ],
    challenge: 'Simulate high concurrency in an event-driven server and monitor thread count vs memory consumption.',
  },

  // --- MODULE 2: PARTITIONING & SHARDING ---
  'cross-shard-queries': {
    slug: 'cross-shard-queries',
    title: 'Cross-Shard Joins & Distributed Queries',
    moduleSlug: 'partitioning',
    difficulty: 'advanced',
    badge: 'debugging',
    estimatedMinutes: 15,
    summary:
      'When relational data is sharded across multiple physical database instances, relational joins (JOIN), aggregations (GROUP BY), and sorting (ORDER BY) lose co-locality. Queries must either scatter-gather across every shard or execute in-memory application joins.',
    analogyTitle: 'The Multi-Building School Assembly',
    analogyStory:
      'Imagine a university with 10,000 students divided into 10 separate campus buildings by student ID (Shard 1 has IDs 1-1,000, Shard 2 has 1,001-2,000). In a single auditorium, asking "find all pairs of lab partners who take Physics" takes 30 seconds by looking at the board.\n\nNow try asking the same question when students and lab partners are spread across 10 buildings. A teacher must run to Building 1, gather student names, run to Building 2 through 10, ask if any partners are there, compile lists by hand, and cross-reference them. If 50 teachers do this at once, the hallways jam and the school shuts down.',
    analogyTakeaway:
      'Sharding by one key destroys relational joins on any other key. A cross-shard query transforms an O(1) index lookup into an expensive O(N) network scatter-gather operation.',
    normalFlow: [
      'Client issues query: `SELECT * FROM users JOIN orders ON users.id = orders.user_id WHERE users.country = \'US\'`.',
      'If users are sharded by `user_id` but orders are sharded by `order_id`, data resides on different physical servers.',
      'Application query coordinator must scatter requests across all 16 shards.',
      'Each shard returns matching rows over the network to the coordinator.',
      'Coordinator performs an in-memory hash join, sorts results, and returns payload to client.',
    ],
    trigger: 'Analytical dashboards, cross-entity reports, or pagination across non-partition keys.',
    symptoms: [
      'Query latency explodes from 8ms to 12,000ms+ on complex joins.',
      'Application server memory exhausts (Node.js heap out of memory) buffering unindexed cross-shard rows.',
      'Network bandwidth between database nodes and app servers saturates at 100%.',
      'Pagination (`OFFSET 10000`) requires fetching 10,000 rows from EVERY shard before sorting.',
    ],
    rootCause:
      'Loss of index co-locality. B-Tree indexes on single databases work because all table rows live on the same file system. Distributing tables across network boundaries eliminates atomic join optimizations.',
    naiveAttempt:
      'Running scatter-gather queries directly in the primary OLTP application: looping over all shard connections and merging arrays in RAM.',
    whyNaiveFails:
      'Scatter-gather suffers from the "straggler problem": the query takes as long as the slowest shard. If 1 of 32 shards has a GC pause, the entire query times out.',
    solutions: [
      {
        name: 'Co-Location by Entity Group / Common Partition Key',
        summary: 'Shard related child tables by the same parent partition key.',
        howItWorks:
          'Ensure `orders`, `order_items`, and `payments` all include `customer_id` and are sharded by `customer_id`. All data for a given customer lives on the exact same physical shard, preserving full local SQL JOIN performance.',
        bestFor: 'E-commerce, multi-tenant SaaS, and banking ledgers.',
      },
      {
        name: 'Global Broadcast / Reference Tables',
        summary: 'Replicate small, slow-changing lookup tables to every physical shard.',
        howItWorks:
          'Tables like `countries`, `currencies`, or `product_catalog` (< 100MB) are fully replicated to Shards 1 through N. Local queries can join against them without crossing network boundaries.',
        bestFor: 'Lookup dictionaries, taxonomies, and reference schemas.',
      },
      {
        name: 'CQRS & Read-Optimized Materialized Stores (ClickHouse / Elasticsearch)',
        summary: 'Separate transactional OLTP writes from analytical OLAP joins.',
        howItWorks:
          'OLTP database shards only handle single-shard operations. A Change Data Capture (CDC) stream writes events into a columnar warehouse (ClickHouse, BigQuery, or Elasticsearch) where data is pre-joined for real-time analytics.',
        bestFor: 'Analytics dashboards, admin search, and complex multi-filter reporting.',
      },
    ],
    codeFilename: 'scatterGatherCoordinator.ts',
    codeSnippet: `// Scatter-Gather Distributed Query Coordinator with Bounded Concurrency
interface ShardClient {
  query(sql: string, params: any[]): Promise<any[]>
}

export class DistributedQueryCoordinator {
  constructor(private shards: ShardClient[]) {}

  async scatterGather<T>(sql: string, params: any[] = []): Promise<T[]> {
    // Execute query across all physical shards concurrently
    const shardPromises = this.shards.map((shard) =>
      shard.query(sql, params).catch((err) => {
        console.error('Shard query failed', err)
        return [] // Graceful degradation or error policy
      })
    )

    const shardResults = await Promise.all(shardPromises)
    // Flatten and merge in-memory (or stream through priority queue for sorting)
    return shardResults.flat() as T[]
  }
}`,
    codeExplanation:
      'Scatter-gather queries all physical shards in parallel. For sorted queries, a streaming min-heap merges ordered streams without loading all rows into coordinator memory.',
    benefits: [
      'Co-location restores sub-10ms SQL join performance',
      'CQRS decouples expensive analytics from user-facing transaction throughput',
      'Broadcast tables eliminate cross-network lookups for 95% of join scenarios',
    ],
    drawbacks: [
      'Broadcast tables require distributed synchronization when modified',
      'CQRS introduces eventual consistency between OLTP shards and search index',
      'Requires careful schema planning of the partition key at day one',
    ],
    metrics: [
      '`distributed_query_duration_seconds` (P99 tracks straggler shard impact)',
      '`shard_scatter_gather_count`',
      '`coordinator_heap_used_bytes`',
    ],
    pitfalls: [
      'Sharding `users` by `user_id` and `orders` by `order_id` when 99% of queries are "get orders for user"',
      'Using `SELECT *` in cross-shard queries, transferring gigabytes over the wire',
      'Deep pagination (`LIMIT 20 OFFSET 50000`) over scatter-gather',
    ],
    quizQuestions: [
      {
        question: 'Why are cross-shard joins significantly slower than single-database joins?',
        options: [
          'Because network cables are too thin for SQL packets',
          'Because relational data is split across physical machines, eliminating index co-locality and requiring network data transfers',
          'Because databases only allow one JOIN per minute',
          'Because sharded databases disable all indexes',
        ],
        correctIndex: 1,
        explanation:
          'Index joins require memory and disk locality. Once rows reside on separate network nodes, joining requires transferring unindexed rows over network pipes.',
      },
      {
        question: 'What is a "Broadcast Table" in distributed database architectures?',
        options: [
          'A table that plays video files to clients',
          'A small, slow-changing table that is fully replicated to every physical shard so local joins are possible',
          'A table used exclusively for Twitter notifications',
          'A table that has no primary key',
        ],
        correctIndex: 1,
        explanation:
          'Replicating small reference tables (e.g. currencies, countries) to all shards allows queries to join locally without cross-shard network calls.',
      },
      {
        question: 'How does Entity Co-Location solve the cross-shard join problem?',
        options: [
          'By putting all database servers in the same cloud data center',
          'By sharding related parent and child tables (e.g. users and orders) by the exact same partition key so they live on the same physical shard',
          'By deleting all child tables',
          'By using Redis instead of SQL',
        ],
        correctIndex: 1,
        explanation:
          'Co-locating parent and child records on the same physical shard preserves full local relational join performance.',
      },
    ],
    challenge:
      'Design a sharded multi-tenant schema where customers, orders, and items are co-located on the same shard, and demonstrate an OLAP offload for cross-tenant analytics.',
  },

  'sharding-fundamentals': {
    slug: 'sharding-fundamentals',
    title: 'Database Sharding & Partition Keys',
    moduleSlug: 'partitioning',
    difficulty: 'intermediate',
    badge: 'pattern',
    estimatedMinutes: 12,
    summary:
      'Horizontal partitioning strategies: Range-based partitioning, Hash-based partitioning, choosing the optimal partition key, and mitigating key skew.',
    analogyTitle: 'The Multi-Volume Encyclopedia Set',
    analogyStory:
      'A single 10,000-page encyclopedia is too heavy to lift. So publishers split it into 26 volumes alphabetically: Volume A, Volume B, etc. If you want to look up "Zebra", you go directly to Volume Z without opening the other 25 books.',
    analogyTakeaway:
      'Sharding divides a massive table across multiple independent databases using a partition key so each machine only stores and queries a slice of total data.',
    normalFlow: [
      'Client wants to write record with key `user_12345`.',
      'Router hashes key: `hash("user_12345") % num_shards = Shard 3`.',
      'Write routed directly to Shard 3 database.',
    ],
    trigger: 'Table size exceeds 2TB or write throughput exceeds 10,000 writes/sec on primary node.',
    symptoms: ['Database disk full', 'Write IOPS saturated on primary node', 'Replica lag growing uncontrollably'],
    rootCause: 'Monolithic database instance reaches physical hardware ceilings (CPU, IOPS, memory bandwidth).',
    naiveAttempt: 'Range-based sharding by sequential auto-increment ID (1-10k on Shard 1, 10k-20k on Shard 2).',
    whyNaiveFails: 'All new writes have the highest IDs and hit ONLY the latest shard, creating an extreme hot write spot.',
    solutions: [
      {
        name: 'Hash-Based Partitioning',
        summary: 'Pass partition key through a uniform hash function (Murmur3 / MD5) modulo shard count.',
        howItWorks: 'Distributes writes evenly across all shards regardless of sequential ordering.',
        bestFor: 'Uniform write distribution across large customer bases.',
      },
    ],
    codeFilename: 'shardRouter.ts',
    codeSnippet: `import crypto from 'crypto'

export function getShardId(partitionKey: string, totalShards: number): number {
  const hash = crypto.createHash('md5').update(partitionKey).digest('hex')
  const numeric = parseInt(hash.slice(0, 8), 16)
  return numeric % totalShards
}`,
    codeExplanation: 'MD5 hashing produces a uniform distribution across all available shard indexes.',
    benefits: ['Linear horizontal scaling for storage and writes', 'Fault isolation: 1 shard failure does not take down all users'],
    drawbacks: ['Cross-shard joins become expensive', 'Rebalancing when adding new shards is non-trivial'],
    metrics: ['`shard_write_qps`', '`shard_disk_utilization_ratio`'],
    pitfalls: ['Choosing a partition key with low cardinality (e.g. Gender or Country)'],
    quizQuestions: [
      {
        question: 'Why is Range-Based Partitioning by Date dangerous for write-heavy workloads?',
        options: ['Dates are too long to hash', 'All current writes hit the same latest date partition, creating an extreme hot write bottleneck', 'Databases cannot index dates', 'Leap years corrupt the hash'],
        correctIndex: 1,
        explanation: 'All current inserts have today’s date, so 100% of write traffic hammers the single current shard.',
      },
    ],
    challenge: 'Implement a hash-based routing proxy that distributes 10,000 simulated user records uniformly across 8 virtual shards.',
  },

  'consistent-hashing': {
    slug: 'consistent-hashing',
    title: 'Consistent Hashing with Virtual Nodes',
    moduleSlug: 'partitioning',
    difficulty: 'intermediate',
    badge: 'pattern',
    estimatedMinutes: 16,
    summary:
      'How distributed systems minimize key redistribution when nodes are added or removed, preventing massive cache stampedes and database outages.',
    analogyTitle: 'The Circular Dinner Table and Salt Shakers',
    analogyStory:
      'Imagine 8 guests seated around a circular round table. Instead of assigning salt shakers to guests by strict chair numbers (which breaks if someone leaves), guests simply pass the salt clockwise to the nearest person to their right. If someone leaves the table, only their immediate neighbor takes over their duties.',
    analogyTakeaway:
      'Consistent hashing maps both servers and keys to a 360-degree hash ring. When a server is added or removed, only K/N keys are moved rather than reshuffling all keys.',
    normalFlow: [
      'Nodes are hashed onto a 32-bit integer ring (0 to 2^32-1).',
      'Keys are hashed to the same ring.',
      'Key is stored on the first node encountered walking clockwise along the ring.',
    ],
    trigger: 'Adding a 5th cache node to an existing 4-node cluster using naive modulo hashing (`hash(key) % N`).',
    symptoms: ['75% of cache keys suddenly remap to wrong servers', 'Cache hit rate drops from 99% to 25% overnight', 'Origin database collapses under thundering herd'],
    rootCause: 'Naive modulo `hash % N` shifts nearly every key when N changes from 4 to 5.',
    naiveAttempt: 'Using `hash(key) % nodeCount`.',
    whyNaiveFails: 'Changing N invalidates (N-1)/N of all cached keys across the entire cluster simultaneously.',
    solutions: [
      {
        name: 'Consistent Hash Ring with Virtual Nodes (V-Nodes)',
        summary: 'Assign each physical server 100-200 virtual node positions on the ring.',
        howItWorks: 'Virtual nodes smooth out uneven gaps on the ring, ensuring uniform load distribution and seamless failover.',
        bestFor: 'DynamoDB, Cassandra, Memcached, Envoy proxy load balancing.',
      },
    ],
    codeFilename: 'consistentHashRing.ts',
    codeSnippet: `export class ConsistentHashRing {
  private ring = new Map<number, string>()
  private sortedKeys: number[] = []

  addNode(node: string, vnodes = 100) {
    for (let i = 0; i < vnodes; i++) {
      const hash = this.hash(\`\${node}#\${i}\`)
      this.ring.set(hash, node)
      this.sortedKeys.push(hash)
    }
    this.sortedKeys.sort((a, b) => a - b)
  }

  getNode(key: string): string {
    const hash = this.hash(key)
    // Binary search clockwise for first node with ring_key >= hash
    const idx = this.sortedKeys.findIndex((k) => k >= hash)
    return this.ring.get(this.sortedKeys[idx === -1 ? 0 : idx])!
  }

  private hash(val: string): number {
    return Math.abs(val.split('').reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) | 0, 0))
  }
}`,
    codeExplanation: 'Virtual nodes distribute each server across multiple positions on the ring, smoothing variance.',
    benefits: ['Adding/removing nodes only reassigns K/N keys', 'Virtual nodes prevent load skew hotspots'],
    drawbacks: ['Requires binary search on ring lookups', 'Ring state must be synchronized across clients'],
    metrics: ['`ring_rebalance_key_churn_rate`', '`node_vnode_distribution_variance`'],
    pitfalls: ['Using consistent hashing without virtual nodes (leads to uneven cluster utilization)'],
    quizQuestions: [
      {
        question: 'Why is `hash(key) % N` problematic when adding a cache server to a cluster?',
        options: ['Modulo is too slow for computers', 'Changing N from 4 to 5 causes ~80% of all keys to map to different servers, wiping out the cache', 'Modulo only works for even numbers', 'It requires root permissions'],
        correctIndex: 1,
        explanation: 'When N changes, almost every key hashes to a new slot, causing a catastrophic cluster-wide cache miss wave.',
      },
    ],
    challenge: 'Build a hash ring with 3 nodes, add a 4th node, and verify that only ~25% of keys are reassigned.',
  },

  'hot-partition': {
    slug: 'hot-partition',
    title: 'Hot Partition & Key Skew',
    moduleSlug: 'partitioning',
    difficulty: 'advanced',
    badge: 'failure-mode',
    estimatedMinutes: 13,
    summary:
      'When uneven data distributions direct an overwhelming share of traffic to a single physical partition, causing that node to saturate while other nodes sit idle.',
    analogyTitle: 'The Popular Cashier Line at the Grocery Store',
    analogyStory:
      'Imagine a supermarket with 10 checkout lanes. Lane 1 is assigned to all customers named "Smith" or "Jones", while lanes 2-10 are assigned to all other rare names. Lane 1 has a 2-hour queue wrapped around the aisles, while the other 9 cashiers read magazines.',
    analogyTakeaway:
      'Sharding by a key that follows a power-law distribution channels traffic into a single node bottleneck, destroying horizontal scalability.',
    normalFlow: [
      'Client writes event for hot tenant (e.g. Nike on Shopify).',
      'Partition key maps directly to Shard 4.',
      'Shard 4 receives 100,000 writes/sec; Shards 1, 2, 3 receive 50 writes/sec.',
    ],
    trigger: 'A massive viral merchant, high-profile celebrity, or localized flash mob.',
    symptoms: ['One shard CPU 99% while others sit at 4%', 'Write rejections on specific tenant', 'Storage exhaustion on one shard'],
    rootCause: 'Data skew in the partition key: assuming keys are uniformly distributed when real-world distributions are Pareto (80/20).',
    naiveAttempt: 'Adding more total shards to the cluster.',
    whyNaiveFails: 'All traffic for that specific tenant still hashes to the exact same single shard!',
    solutions: [
      {
        name: 'Salted Composite Partition Keys',
        summary: 'Append a random salt or bucket integer to hot partition keys: `tenantId_bucket(1..10)`.',
        howItWorks: 'Distributes hot tenant writes across 10 distinct physical shards. Reads query all 10 sub-buckets in parallel.',
        bestFor: 'Mega-tenants, high-volume event logs, and viral accounts.',
      },
    ],
    codeFilename: 'saltedPartitionKey.ts',
    codeSnippet: `export function getSaltedKey(tenantId: string, isHotTenant = false): string {
  if (!isHotTenant) return tenantId
  // Distribute writes across 10 random sub-shards
  const salt = Math.floor(Math.random() * 10)
  return \`\${tenantId}#salt_\${salt}\`
}`,
    codeExplanation: 'Salting spreads the write load of an oversized entity across multiple independent physical partitions.',
    benefits: ['Smooths write throughput across the cluster', 'Eliminates single-node thermal CPU throttling'],
    drawbacks: ['Reads for the entity must query all salted buckets (scatter-gather)'],
    metrics: ['`shard_cpu_standard_deviation`', '`hot_key_write_ratio`'],
    pitfalls: ['Salting cold tenants that only get 1 write/day (needlessly multiplies their reads)'],
    quizQuestions: [
      {
        question: 'Why doesn’t adding more shards fix a hot partition bottleneck?',
        options: ['More shards cost too much', 'All traffic for that specific hot key still maps to only one shard', 'Linux does not support more than 16 shards', 'The network bandwidth drops'],
        correctIndex: 1,
        explanation: 'Because hash(hotKey) % N still yields a single shard index, so 100% of that key’s traffic still hits one node.',
      },
    ],
    challenge: 'Implement salted key splitting for hot tenants and benchmark write throughput across 4 shards.',
  },
}

// Fallback generator for any remaining syllabus items to ensure 100% curriculum coverage
export function generateCurriculumLesson(moduleSlug: string, lessonSlug: string): Lesson {
  const seed = LESSON_SEEDS[lessonSlug]
  const parentModule = MODULES.find((m) => m.slug === moduleSlug) || MODULES[0]
  const lessonMeta = parentModule.lessons.find((l) => l.slug === lessonSlug)

  const title = seed?.title || lessonMeta?.title || lessonSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  const difficulty: Difficulty = seed?.difficulty || lessonMeta?.difficulty || 'intermediate'
  const estimatedMinutes = seed?.estimatedMinutes || lessonMeta?.estimatedMinutes || 12
  const badge: ContentBadge = seed?.badge || lessonMeta?.badge || 'pattern'
  const summary =
    seed?.summary ||
    `A core architectural component of ${parentModule.title}. Explore how systems handle scale, failures, and operational constraints.`

  return {
    slug: lessonSlug,
    title,
    moduleSlug: parentModule.slug,
    moduleTitle: parentModule.title,
    difficulty,
    estimatedMinutes,
    badge,
    summary,
    prerequisites: [
      { title: 'Foundations & Networking', path: '/system-design/prerequisites/how-the-internet-works' },
      { title: 'Scaling Fundamentals', path: '/system-design/prerequisites/what-is-a-server' },
    ],
    intuition: {
      overview:
        seed?.summary ||
        `Understanding ${title} is fundamental to designing reliable, high-throughput distributed systems that survive real-world production traffic.`,
      analogy: {
        title: seed?.analogyTitle || `Real-World Analogy: Understanding ${title}`,
        story:
          seed?.analogyStory ||
          `Imagine an organization where hundreds of tasks arrive simultaneously. Rather than letting every worker act without coordination, an established protocol defines how work is divided, tracked, and verified to prevent chaos.`,
        takeaway:
          seed?.analogyTakeaway ||
          `System design patterns exist to turn chaotic concurrency and network unreliability into deterministic, resilient architectures.`,
      },
    },
    beforeArchitecture: {
      description: `Under standard operations without extreme scale or network failures:`,
      flow: seed?.normalFlow || [
        'Client issues request to API Gateway.',
        'Gateway routes payload to appropriate microservice.',
        'Service performs localized query or update.',
        'Response returns successfully within expected SLA.',
      ],
    },
    whatGoesWrong: {
      trigger: seed?.trigger || 'Traffic surges 50x, network partitions occur, or downstream dependencies experience transient failures.',
      symptoms: seed?.symptoms || [
        'Latency spikes across P95 and P99 percentiles.',
        'Connection pools and thread queues begin exhausting.',
        'Downstream timeouts cascade into upstream service rejections.',
      ],
      realWorldScenario:
        seed?.summary ||
        'A high-concurrency surge or network partition exposes the hidden assumptions in single-node design.',
    },
    failureFlow: {
      title: `Failure Timeline: ${title}`,
      description: `Watch how subtle concurrency or scaling bottlenecks cascade across services:`,
      steps: [
        {
          step: 1,
          actor: 'Client',
          action: 'Traffic volume surges or a dependency encounters a latency spike.',
          status: 'normal',
          note: 'Request volume begins climbing.',
        },
        {
          step: 2,
          actor: 'Load Balancer',
          action: 'Incoming queues fill up as worker response times slow down.',
          status: 'warning',
          note: 'Latency jumps from 15ms to 800ms.',
        },
        {
          step: 3,
          actor: 'App Server',
          action: 'Worker threads block waiting for remote I/O or lock acquisition.',
          status: 'critical',
          note: 'Resource starvation begins.',
        },
        {
          step: 4,
          actor: 'Database',
          action: 'Connection pool exhausted; new connections are rejected.',
          status: 'critical',
          note: 'Cascading failures begin.',
        },
        {
          step: 5,
          actor: 'Client',
          action: 'Clients observe timeouts and retry, amplifying load further.',
          status: 'critical',
          note: 'Full system degradation.',
        },
      ],
    },
    rootCause:
      seed?.rootCause ||
      `Architectural assumptions valid at low traffic (single-machine memory locality, instant consistency, zero latency) break down when data and operations cross distributed network boundaries.`,
    naiveSolution: {
      title: 'Naive Solution: Vertical Scaling or Brute-Force Retries',
      explanation:
        seed?.naiveAttempt ||
        'Attempting to solve distributed bottlenecks simply by throwing larger hardware or unthrottled in-memory loops at the problem.',
      whyItFails:
        seed?.whyNaiveFails ||
        'Hardware hits physical ceilings (CPU thermal limits, memory bus bottlenecks, cost exponential curves) without resolving the architectural race condition.',
    },
    correctApproaches: seed?.solutions || [
      {
        name: 'Distributed Partitioning & Decoupled Asynchrony',
        summary: 'Partition workloads and decouple heavy operations via asynchronous queues.',
        howItWorks:
          'Separate synchronous read/write paths from background processing to keep critical user paths fast and bounded.',
        bestFor: 'High-scale production microservices.',
      },
      {
        name: 'Graceful Degradation & Bounded Circuit Breakers',
        summary: 'Protect upstream dependencies by failing fast when errors surge.',
        howItWorks:
          'Trip circuit breakers and return cached or degraded fallbacks rather than queuing doomed requests.',
        bestFor: 'Preventing sitewide cascading outages.',
      },
    ],
    implementation: {
      language: 'typescript',
      title: `${title} Reference Blueprint`,
      filename: seed?.codeFilename || `${lessonSlug}.ts`,
      code:
        seed?.codeSnippet ||
        `// Production Implementation Blueprint for ${title}
export class ResilientService {
  async execute(taskId: string): Promise<void> {
    // 1. Verify idempotency and bounded timeouts
    // 2. Perform atomic localized operations
    // 3. Emit asynchronous telemetry
  }
}`,
      explanation:
        seed?.codeExplanation ||
        'Demonstrates bounded concurrency, decoupled error handling, and robust timeouts.',
    },
    tradeoffs: {
      benefits: seed?.benefits || [
        'Linear horizontal scalability across commodity hardware',
        'Fault isolation preventing single-point-of-failure outages',
        'Deterministic bounds on latency and resource consumption',
      ],
      drawbacks: seed?.drawbacks || [
        'Increased architectural complexity and operational surface',
        'Requires distributed monitoring and tracing infrastructure',
      ],
    },
    debugging: {
      metrics: seed?.metrics || [
        '`request_duration_seconds` (P50, P95, P99)',
        '`active_connections_total`',
        '`error_rate_percentage`',
      ],
      logs: [
        `WARN: Latency threshold breached for operation in ${title}.`,
        `INFO: Bounded fallbacks active; protecting origin resources.`,
      ],
      alerts: [
        `Alert: HighErrorRate (> 5% of requests failing for > 2 min).`,
        `Alert: ConnectionPoolSaturation (> 90% pool utilization).`,
      ],
    },
    commonPitfalls: seed?.pitfalls || [
      'Assuming network calls always succeed within 100 milliseconds',
      'Forgetting to configure strict timeouts on database and HTTP clients',
      'Failing to monitor P99 latency percentiles alongside average latency',
    ],
    quiz: seed?.quizQuestions?.map((q, idx) => ({
      id: `q${idx + 1}`,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })) || [
      {
        id: 'q1',
        question: `What is the primary architectural goal of ${title}?`,
        options: [
          'To minimize hardware utilization while maintaining high availability and bounded latency',
          'To eliminate the need for databases completely',
          'To replace TCP networking with UDP',
          'To run all code synchronously on a single core',
        ],
        correctIndex: 0,
        explanation:
          'Distributed system patterns balance resource efficiency with high availability, graceful degradation, and resilience under scale.',
      },
      {
        id: 'q2',
        question: 'Why do naive single-node solutions fail at high scale?',
        options: [
          'Because they exceed physical hardware ceilings and cannot cross network boundaries cleanly',
          'Because compilers reject large files',
          'Because browsers only support one user at a time',
          'Because cloud providers forbid SQL databases',
        ],
        correctIndex: 0,
        explanation:
          'Single-machine assumptions (in-memory locks, shared RAM, zero latency) collapse when systems must distribute state across independent servers.',
      },
    ],
    practiceLab: {
      title: `Lab: Implement and Test ${title}`,
      scenario: `Your engineering team is preparing for a high-traffic launch. Under stress testing, this exact component begins degrading.`,
      challenge:
        seed?.challenge ||
        `Configure appropriate timeouts, concurrency pools, and failure fallbacks, and verify that the service maintains SLA targets under simulated chaos.`,
    },
    navigation: {
      prev: { title: 'Previous Lesson', path: '/system-design/learn' },
      next: { title: 'Next Curriculum Lesson', path: '/system-design/learn' },
      relatedProblems: [
        { title: 'Cache Stampede', path: '/system-design/caching/cache-stampede', tag: 'Caching' },
        { title: 'Hot Partition & Key Skew', path: '/system-design/partitioning/hot-partition', tag: 'Partitioning' },
      ],
      relatedPatterns: [
        { title: 'Consistent Hashing with Virtual Nodes', path: '/system-design/patterns#consistent-hashing', tag: 'Data' },
        { title: 'Request Coalescing (Single-Flight)', path: '/system-design/patterns#single-flight', tag: 'Concurrency' },
      ],
    },
  }
}
