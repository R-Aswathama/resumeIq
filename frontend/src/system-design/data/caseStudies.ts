import type { CaseStudyItem } from '../types'

export const CASE_STUDIES: CaseStudyItem[] = [
  {
    id: 'url-shortener',
    title: 'TinyURL / Bitly Scalable Shortener',
    companyRef: 'Bitly / TinyURL',
    category: 'Foundations & Scaling',
    difficulty: 'beginner',
    scaleContext: '100M URLs generated/year, 10B clicks/month (100:1 Read-to-Write ratio), ~4,000 read QPS average (peak 20,000 QPS).',
    coreChallenge: 'Produce short, collision-free 7-character aliases, achieve sub-10ms redirect latency worldwide, and ensure 99.999% availability under massive read skew.',
    functionalRequirements: [
      'Given a long URL, generate a unique 7-character alphanumeric short link (e.g., bit.ly/3x8Kq9Z).',
      'Given a short link, redirect user to the original destination with minimum latency.',
      'Allow optional custom aliases (e.g., bit.ly/my-launch).',
      'Track click telemetry (timestamp, country, referer).',
    ],
    nonFunctionalRequirements: [
      'Read latency < 10ms P99 via global CDN and Redis caching.',
      'High availability (99.999% uptime) — redirects must never fail.',
      'No key collisions or race conditions during alias creation.',
    ],
    keyBottlenecks: [
      'Hash collisions if using MD5/SHA256 truncated hashes.',
      'Single auto-incrementing SQL ID becomes an extreme write bottleneck.',
      'Read skew: Top 0.1% of viral links account for 80% of all redirect queries.',
    ],
    failureModesEncountered: [
      'Cache Stampede when a viral celebrity tweet link expires from Redis.',
      'Database connection pool exhaustion under sudden traffic spikes.',
      'Key collision storms during distributed concurrent writes.',
    ],
    architecturalPatternsUsed: [
      'Distributed ID Generator (Snowflake / Pre-allocated Token Ranges)',
      'Base62 Encoding (62^7 = 3.5 trillion unique combinations)',
      'Redis Cache-Aside with Stale-While-Revalidate (SWR)',
      'HTTP 301 vs 302 Redirect Trade-off strategy',
    ],
    architectureSummary: 'A multi-region stateless API layer backed by distributed Base62 ID generators, a fast NoSQL/PostgreSQL store for URL mapping, and a hot Redis cluster with CDN caching at edge PoPs.',
    architectureSteps: [
      {
        step: 1,
        title: 'Token Range Allocation',
        detail: 'ZooKeeper assigns disjoint ID ranges (e.g. 1M to 2M) to each application node. Nodes increment locally in-memory without cross-node locking.',
      },
      {
        step: 2,
        title: 'Base62 Encoding',
        detail: 'The unique numeric ID is encoded into Base62 [0-9a-zA-Z], yielding a compact 7-character string without hashing collisions.',
      },
      {
        step: 3,
        title: 'Write Path Persistence',
        detail: 'The pair (short_key, long_url, user_id, created_at) is persisted to DynamoDB/PostgreSQL, and immediately populated into Redis with a 30-day TTL.',
      },
      {
        step: 4,
        title: 'Read Path Edge Routing',
        detail: 'Incoming short link hits Cloudflare CDN edge. If cached, HTTP 301/302 is returned directly. Otherwise, query hits Redis cache, falling back to database.',
      },
      {
        step: 5,
        title: 'Asynchronous Analytics',
        detail: 'Click events are emitted asynchronously to an Apache Kafka topic for real-time aggregation without blocking user redirect latency.',
      },
    ],
    tradeoffs: [
      'HTTP 301 (Permanent Redirect) vs 302 (Found): 301 offloads all repeat traffic to browser cache reducing server costs, but eliminates click analytics. 302 forces requests through your servers for 100% accurate tracking at the cost of server load.',
      'Pre-allocated ranges risk orphaned IDs if a worker restarts, but completely eliminates distributed database write locks.',
    ],
    interviewTips: [
      'Immediately clarify the 301 vs 302 redirect trade-off: interviewers love this as it demonstrates real business/analytics awareness.',
      'Do not propose MD5 + truncation without explaining collision handling; distributed token ranges + Base62 is much cleaner and collision-free.',
      'Show that you know 62^7 is ~3.52 trillion combinations, plenty for 100 years of URLs.',
    ],
  },
  {
    id: 'twitter-feed',
    title: 'Twitter / X Real-Time Feed',
    companyRef: 'Twitter / X',
    category: 'Data Feeds & Social Graphs',
    difficulty: 'intermediate',
    scaleContext: '500M Daily Active Users, 500M tweets/day (avg 6,000 tweets/sec, peak 150,000 tweets/sec), 100:1 read-to-write ratio.',
    coreChallenge: 'Deliver a reverse-chronological or ranked home feed within 150ms when some users have 5 followers and others have 120 million followers.',
    functionalRequirements: [
      'Post a tweet with text, media, and mentions.',
      'Follow other users to subscribe to their timeline.',
      'View Home Timeline (merged stream of tweets from all followed accounts) in reverse-chronological order.',
      'Real-time delivery to active connected users.',
    ],
    nonFunctionalRequirements: [
      'Read Home Timeline P99 latency < 150ms.',
      'Fast post availability: a tweet should appear in followers feeds within 5 seconds.',
      'High availability over strict consistency (eventual consistency is acceptable).',
    ],
    keyBottlenecks: [
      'Fan-Out on Write for high-follower accounts: writing 1 tweet to 100M user inboxes requires 100M Redis operations and clogs message brokers for hours.',
      'Timeline storage explosion: storing pre-computed timelines in Redis for millions of inactive users wastes Terabytes of RAM.',
      'Hot keys: when a breaking news tweet receives 1M likes/minute, read replicas for that tweet overheat.',
    ],
    failureModesEncountered: [
      'The Celebrity Problem (High-Follower Fan-out bottleneck).',
      'Hot Partition & Key Skew in Redis cluster.',
      'Thundering herd on cache miss when rendering timeline fallback.',
    ],
    architecturalPatternsUsed: [
      'Hybrid Fan-Out (Push for normal users, Pull for celebrities)',
      'Timeline Service in Redis (capped to 800 recent tweet IDs per user)',
      'Request Coalescing (Single-Flight) for tweet metadata hydration',
      'Graph Storage for Follow relationships (FlockDB / Neo4j / MySQL)',
    ],
    architectureSummary: 'A hybrid fan-out architecture combining pre-computed Redis timelines for standard accounts with on-the-fly timeline merging for celebrity accounts.',
    architectureSteps: [
      {
        step: 1,
        title: 'Tweet Ingestion',
        detail: 'User posts tweet. Tweet Service writes tweet metadata and content to primary relational/NoSQL cluster and publishes event to Kafka topic `tweet_created`.',
      },
      {
        step: 2,
        title: 'Follower Classification',
        detail: 'Fan-Out worker checks author follower count. If author is a normal user (< 50,000 followers), worker fetches follower IDs from the Social Graph Service.',
      },
      {
        step: 3,
        title: 'Push Fan-Out to Redis',
        detail: 'Worker pushes tweet_id to each active follower’s Redis timeline list (LPUSH, LTRIM to 800 items). Inactive users (not logged in for 14 days) are skipped.',
      },
      {
        step: 4,
        title: 'Celebrity Exception (Pull Path)',
        detail: 'If author has > 50,000 followers, worker does NOT push to follower timelines. Tweet is simply placed into the celebrity author’s outbox.',
      },
      {
        step: 5,
        title: 'Dynamic Feed Merge on Read',
        detail: 'When reader opens app, Timeline Service fetches reader’s Redis inbox, queries recent posts from followed celebrities, merges both streams in memory, sorts by timestamp, and hydrates full tweet content.',
      },
    ],
    tradeoffs: [
      'Pure Fan-out on Write: Instant reads ($O(1)$) but catastrophically expensive writes for celebrities.',
      'Pure Fan-out on Read: Zero write amplification, but reads require querying $N$ followed accounts and doing an $N$-way merge sort ($O(N \\log N)$), causing unacceptable 500ms+ read latency.',
      'Hybrid Fan-Out strikes the optimal balance by segregating traffic based on follower distribution.',
    ],
    interviewTips: [
      'Never propose pure Fan-out on Write or pure Fan-out on Read without immediately highlighting the Celebrity Problem.',
      'Explain that Redis timelines store ONLY tweet IDs, not full tweet objects. Full tweet objects are cached separately in Memcached/Redis and hydrated in a single multi-get.',
      'Mention inactive user pruning: never fan out to accounts that have not logged in for 30 days.',
    ],
  },
  {
    id: 'ticketmaster-booking',
    title: 'Ticketmaster Flash Crowd Booking',
    companyRef: 'Ticketmaster / BookMyShow',
    category: 'Concurrency & Transactions',
    difficulty: 'intermediate',
    scaleContext: '50,000 arena seats sold out in 90 seconds. 500,000 concurrent fans vying for tickets simultaneously at 10:00:00 AM.',
    coreChallenge: 'Prevent double-booking of physical seats, absorb 100x traffic surge without crashing, and maintain fair customer queues with temporary reservation holds.',
    functionalRequirements: [
      'Users view seating maps with live availability status (Available, Held, Sold).',
      'User selects seats and places a temporary hold (10-minute reservation window).',
      'User completes payment during hold window; seats convert to confirmed booking.',
      'If payment fails or timer expires, held seats automatically release back to inventory.',
    ],
    nonFunctionalRequirements: [
      'Zero double-booking guarantee (strict serializability for seat inventory).',
      'Graceful degradation: system must never crash under 500,000 simultaneous clicks.',
      'Idempotent payment capture: card is never charged without securing seat confirmation.',
    ],
    keyBottlenecks: [
      'Database row locking contention on the `seats` table: 50,000 requests/sec competing to lock the same front-row seat rows in SQL.',
      'Payment gateway latency (3-5 seconds): holding DB transactions open during external API calls exhausts DB connection pools.',
      'DDoS-like flash crowd surge at exact opening second.',
    ],
    failureModesEncountered: [
      'Double Booking & Inventory Overselling (race conditions).',
      'Database Connection Pool Exhaustion from slow payment webhooks.',
      'The Retry Storm from frustrated users frantically refreshing.',
    ],
    architecturalPatternsUsed: [
      'Virtual Waiting Room (Cloudflare Waiting Room / Kafka Queue)',
      'Distributed Locks with Leases (Redis Redlock / SET NX PX)',
      'Optimistic Locking with Versioning on SQL seat rows',
      'Idempotency Keys for checkout processing',
      'Outbox & Delayed Task Queues for reservation expiration',
    ],
    architectureSummary: 'A multi-tier architecture with a Virtual Waiting Room throttling ingress, Redis distributed leases managing 10-minute seat reservations, and transactional SQL commits ensuring zero overselling.',
    architectureSteps: [
      {
        step: 1,
        title: 'Virtual Waiting Room Throttling',
        detail: 'Before the ticket drop, 500,000 users are assigned encrypted signed queue tokens at CDN edge. Only 2,000 users/minute are allowed into the checkout application.',
      },
      {
        step: 2,
        title: 'Atomic Seat Reservation',
        detail: 'User clicks "Select Seat 14B". App executes atomic Redis Lua script: `SET seat:14b:hold userId NX EX 600`. If key exists, return "Seat Already Selected".',
      },
      {
        step: 3,
        title: 'SQL Optimistic Hold',
        detail: 'App writes `UPDATE seats SET status=\'HELD\', hold_expires_at=NOW()+10min, version=version+1 WHERE id=14b AND version=expected_version`.',
      },
      {
        step: 4,
        title: 'Decoupled Payment Processing',
        detail: 'Payment Service processes card charge with user’s Idempotency Key. Payment API is completely decoupled from seat row locks.',
      },
      {
        step: 5,
        title: 'Hold Finalization or Auto-Release',
        detail: 'Upon payment success, seat converts to \'SOLD\'. If 10 minutes elapse without payment, a delayed queue event (or Redis keyspace notification) releases the hold back to available.',
      },
    ],
    tradeoffs: [
      'Virtual Waiting Room deliberately adds artificial wait time to smooth out traffic peaks, sacrificing instantaneous access to prevent complete system collapse.',
      'Redis Distributed Lease provides millisecond fast-path rejection, while relational DB provides the ultimate source of truth.',
    ],
    interviewTips: [
      'Never hold a database lock open while waiting for Stripe or PayPal to return! Always use a temporary reservation status with an expiration timestamp.',
      'Highlight the importance of the Virtual Waiting Room: without rate throttling at the edge, no database on earth can withstand 500k concurrent row lock attempts.',
    ],
  },
  {
    id: 'whatsapp-messaging',
    title: 'WhatsApp / Signal Real-Time Chat Engine',
    companyRef: 'WhatsApp / Signal',
    category: 'Real-Time Communication',
    difficulty: 'intermediate',
    scaleContext: '2 Billion active users, 100 Billion messages/day, average 1.1M messages/sec (peak 3M/sec), median delivery latency < 100ms.',
    coreChallenge: 'Maintain millions of concurrent open TCP/WebSocket connections, deliver messages reliably in strict order, handle intermittent mobile disconnections, and store zero unread messages once delivered.',
    functionalRequirements: [
      '1:1 direct messaging and group chat messaging.',
      'Real-time delivery status: Sent (single check), Delivered to device (double check), Read (blue checks).',
      'Offline message buffering: store messages until receiver reconnects.',
      'User presence and last seen indicators.',
    ],
    nonFunctionalRequirements: [
      'Sub-100ms end-to-end message delivery latency.',
      'At-least-once message delivery with strict client-side deduplication.',
      'Strict message ordering per conversation.',
      'End-to-End Encryption (E2EE): message content unreadable by backend servers.',
    ],
    keyBottlenecks: [
      'C10M problem: maintaining millions of long-lived open TCP sockets per connection server without memory exhaustion.',
      'Connection churn: mobile devices hopping between 5G, Wi-Fi, and dead zones trigger thousands of reconnect events per second.',
      'Group fan-out: a single message to a 256-member group requires 256 separate delivery pipelines.',
    ],
    failureModesEncountered: [
      'Connection Stampede when mobile towers reconnect simultaneously.',
      'Out-of-Order Message Delivery due to network path re-routing.',
      'Consumer lag in offline mailbox queues.',
    ],
    architecturalPatternsUsed: [
      'Erlang / Go Actor Model for stateful per-connection handling',
      'Ephemeral Session Registry in Redis (mapping userId -> gatewayServerId)',
      'Monotonically Increasing Sequence IDs per chat',
      'Store-and-Forward Offline Mailbox Queue',
    ],
    architectureSummary: 'Stateless Edge Connection Gateways running persistent WebSockets/TCP, backed by an in-memory session router, an ephemeral offline message store, and client-side message sequence ordering.',
    architectureSteps: [
      {
        step: 1,
        title: 'Connection Handshake',
        detail: 'Mobile client establishes long-lived TLS/TCP socket with an edge Connection Gateway. Gateway registers user session in distributed Redis: `userId -> gateway_ip`.',
      },
      {
        step: 2,
        title: 'Message Dispatch',
        detail: 'Sender transmits encrypted payload with client-generated message_id and sequence_number. Gateway validates token and sends ACK to sender (Single Check).',
      },
      {
        step: 3,
        title: 'Session Lookup',
        detail: 'Message Service queries session store for receiver’s current gateway location.',
      },
      {
        step: 4,
        title: 'Online Fast Path',
        detail: 'If receiver is online, message is routed directly to receiver’s Gateway node and pushed down the open socket. Receiver client emits ACK back (Double Check).',
      },
      {
        step: 5,
        title: 'Offline Store-and-Forward',
        detail: 'If receiver is offline, message is stored in an ephemeral Cassandra/DynamoDB mailbox. When receiver reconnects, unread messages are pulled, delivered, and deleted from server.',
      },
    ],
    tradeoffs: [
      'Store-and-forward vs Persistent History: WhatsApp deletes messages from servers once delivered to prioritize user privacy and minimize storage overhead. Contrast with Slack/Telegram which persist all history indefinitely in server-side DBs.',
      'Client-side vs Server-side fan-out for group messages: WhatsApp uses client-side or gateway-level multiplexing of E2EE encrypted copies.',
    ],
    interviewTips: [
      'Highlight the ephemeral nature of the architecture: servers act as routers, not databases. Once delivered, data is wiped from the server.',
      'Discuss heartbeat / keepalive intervals: pinging too often drains mobile battery; pinging too rarely causes stale ghost connections.',
    ],
  },
  {
    id: 'payment-system',
    title: 'Stripe-Grade Payment Engine',
    companyRef: 'Stripe / Adyen',
    category: 'Financial Systems & Transactions',
    difficulty: 'advanced',
    scaleContext: 'Millions of transactions/day, $10B+ volume, zero tolerance for lost money, double charging, or inconsistent balances.',
    coreChallenge: 'Coordinate distributed state across client apps, internal balance ledgers, and unreliable external banking networks with strict exactly-once payment semantics.',
    functionalRequirements: [
      'Process one-time credit card and bank payments.',
      'Support atomic multi-account ledger transfers (double-entry bookkeeping).',
      'Automatic retries against external payment gateways during temporary outages.',
      'Nightly reconciliation against banking settlement files.',
    ],
    nonFunctionalRequirements: [
      '100% Exactly-Once processing semantics: a customer is never billed twice.',
      'Auditability: every cent moved must have an immutable, cryptographically verifiable ledger entry.',
      'High reliability: external bank downtime must not lose customer transactions.',
    ],
    keyBottlenecks: [
      'Network timeouts to external acquiring banks: when a request to Visa times out at 30 seconds, did the charge succeed or fail?',
      'Dual write vulnerability between internal SQL database and Kafka event bus.',
      'Concurrent duplicate submissions from user double-clicking "Pay Now".',
    ],
    failureModesEncountered: [
      'The Dual Write Problem (DB vs Message Broker desynchronization).',
      'Silent Double-Charging from retry loops without idempotency keys.',
      'Zombie transactions remaining in indeterminate state.',
    ],
    architecturalPatternsUsed: [
      'Idempotency Keys with Redis pre-claim and SQL response caching',
      'Transactional Outbox Pattern with Change Data Capture (Debezium)',
      'Double-Entry Bookkeeping Ledger (sum of debits == sum of credits)',
      'Saga Pattern with Compensating Transactions',
      'Automated Asynchronous Reconciliation Engine',
    ],
    architectureSummary: 'An idempotent API gateway fronting a double-entry ledger database, backed by a Transactional Outbox pattern that streams payment events to Kafka and automated reconciliation workers.',
    architectureSteps: [
      {
        step: 1,
        title: 'Idempotency Key Verification',
        detail: 'Client passes `Idempotency-Key: <UUID>`. Gateway checks Redis/DB. If key exists with completed status, original cached response is returned immediately.',
      },
      {
        step: 2,
        title: 'Pending State Transaction',
        detail: 'Payment record is created in SQL with status `PENDING`. Double-entry ledger records a pending debit/credit pair within the same transaction.',
      },
      {
        step: 3,
        title: 'External Gateway Invocation',
        detail: 'Payment Worker calls external bank network (Visa/Mastercard) using the idempotency key as the gateway reference number.',
      },
      {
        step: 4,
        title: 'Atomic Transactional Outbox Commit',
        detail: 'Upon bank approval, local DB transaction updates payment status to `SUCCEEDED` and writes `PaymentSucceededEvent` into the `outbox` table in the exact same atomic transaction.',
      },
      {
        step: 5,
        title: 'CDC Relay & Reconciliation',
        detail: 'Debezium reads Postgres WAL logs and publishes the event to Kafka. Nightly reconciliation workers match bank statement CSVs against internal ledger rows.',
      },
    ],
    tradeoffs: [
      'Synchronous vs Asynchronous payments: Synchronous gives instant user feedback but risks thread pool exhaustion on bank slowdowns; asynchronous webhook-based flows are resilient but require complex client polling/WebSocket notifications.',
      'Strict double-entry bookkeeping increases database write volume (two rows per transaction), but provides mathematically unshakeable audit integrity.',
    ],
    interviewTips: [
      'Always start with Double-Entry Bookkeeping: money is never created or destroyed, only transferred from an Asset to an Equity/Liability account.',
      'Detail the 3-state resolution for external bank timeouts: never assume a timeout means failure! Query the bank’s status endpoint with your idempotency key before failing.',
    ],
  },
  {
    id: 'uber-matching',
    title: 'Uber Geospatial Ride Matching',
    companyRef: 'Uber / Lyft',
    category: 'Geospatial & High Throughput',
    difficulty: 'advanced',
    scaleContext: '5M active drivers sending GPS coordinates every 4 seconds (1.25M GPS updates/sec), millions of riders requesting rides simultaneously across 10,000 cities.',
    coreChallenge: 'Ingest massive streams of real-time GPS locations, perform geospatial radius searches within 50ms, and match riders with the optimal driver while avoiding hot-spot partition bottlenecks.',
    functionalRequirements: [
      'Drivers send GPS updates every 4 seconds.',
      'Riders request a pickup from their current coordinate.',
      'System queries available nearby drivers within a 3km radius.',
      'Matching algorithm pairs rider with optimal driver based on ETA and routing.',
    ],
    nonFunctionalRequirements: [
      'Radius query latency P99 < 50ms.',
      'High ingest write throughput (> 1M writes/sec) with low memory footprint.',
      'Graceful handling of extreme geospatial density (e.g. Times Square on New Year’s Eve).',
    ],
    keyBottlenecks: [
      'Traditional SQL spatial queries (`ST_DWithin` / B-Tree indexes) cannot sustain 1M updates/sec because spatial index rebalancing locks rows.',
      'Hot geographic cells: dense downtown centers produce millions of updates in a tiny geographic zone, causing partition key skew.',
      'Frequent state invalidation: by the time a geospatial query completes, candidate drivers have moved 50 meters.',
    ],
    failureModesEncountered: [
      'Hot Partition & Key Skew in geospatial shards.',
      'Lock contention during concurrent ride acceptance.',
      'Replica lag causing phantom drivers to be dispatched.',
    ],
    architecturalPatternsUsed: [
      'Uber H3 Hexagonal Hierarchical Spatial Indexing',
      'In-Memory Ring Buffers and Redis Geospatial Sharding',
      'Consistent Hashing on H3 Cell Identifiers',
      'Two-Phase Match Confirmation with Expiration Leases',
    ],
    architectureSummary: 'An in-memory geospatial matching engine powered by Uber H3 hexagonal indexing, partitioning real-time driver coordinates by cell IDs, and matching trips via distributed dispatch queues.',
    architectureSteps: [
      {
        step: 1,
        title: 'GPS Ingestion & Discretization',
        detail: 'Driver app transmits (driver_id, lat, lng, bearing). Location Gateway maps lat/lng into an H3 Resolution 8 Hexagon ID (~460-meter radius).',
      },
      {
        step: 2,
        title: 'Sharded Memory Store Update',
        detail: 'The location update updates an in-memory Redis cluster partitioned by H3 cell ID. Driver location is stored as an ephemeral point with an 8-second TTL.',
      },
      {
        step: 3,
        title: 'Rider Match Request',
        detail: 'Rider app requests pickup. Dispatch Service computes rider’s H3 cell and queries the 7 neighboring concentric hexagons (k-ring 1).',
      },
      {
        step: 4,
        title: 'ETA Ranking & Filtering',
        detail: 'Candidate drivers in the concentric hexagons are filtered for availability and ranked by real-world driving ETA using routing graph services.',
      },
      {
        step: 5,
        title: 'Dispatch Lock Offer',
        detail: 'Optimal driver receives ride offer with a 15-second acceptance lease. If driver declines or timer expires, offer cascades to next ranked driver.',
      },
    ],
    tradeoffs: [
      'Hexagons (H3) vs Squares (Geohash) vs Triangles (S2): Hexagons have the unique property that all adjacent neighbors are equidistant from the center cell, making radius expansions mathematically smooth and uniform.',
      'Storing GPS updates in persistent disk databases is unnecessary: current driver location is ephemeral state, so in-memory volatile storage with quick TTL is superior.',
    ],
    interviewTips: [
      'Explain why relational spatial databases fail at Uber scale: write locks on QuadTree/R-Tree indexes collapse when 1M updates hit every second.',
      'Contrast geocells: Geohash has edge distortion at poles and irregular neighbor distances; H3 hexagons solve this elegantly.',
    ],
  },
  {
    id: 'youtube-transcoding',
    title: 'YouTube-Scale Video Streaming Platform',
    companyRef: 'YouTube / Netflix',
    category: 'Large-Scale Media & Streaming',
    difficulty: 'advanced',
    scaleContext: '500 hours of video uploaded every minute, 2.5 Billion monthly users, 1 Billion hours of video watched per day, massive global bandwidth demands.',
    coreChallenge: 'Ingest arbitrary video formats (100MB to 50GB), encode them into adaptive bitrate formats (HLS/DASH across 1080p, 4k, mobile) in near-real-time, and stream efficiently without rebuffering.',
    functionalRequirements: [
      'Resumable chunked video uploads from creators.',
      'Transcode uploaded raw footage into multiple resolutions (240p up to 4K) and codecs (H.264, VP9, AV1).',
      'Adaptive Bitrate Streaming (ABR) adapting dynamically to client network bandwidth.',
      'Instant video discovery, recommendations, and analytics.',
    ],
    nonFunctionalRequirements: [
      'Zero rebuffering for 99% of global playback sessions.',
      'High availability and disaster recovery for video storage.',
      'Cost optimization: viral content cached at edge, long-tail archival stored cheaply in cold object storage.',
    ],
    keyBottlenecks: [
      'Monolithic video transcoding is slow: encoding a 2-hour 4K movie sequentially on one machine takes 4 hours and blocks processing.',
      'Extreme bandwidth costs: serving petabytes of raw video directly from origin data centers bankrupts infrastructure.',
      'Unreliable client uploads: a 10GB upload failing at 99% frustrates creators.',
    ],
    failureModesEncountered: [
      'Transcoding worker OOM and poison video crashes.',
      'Thundering herd on origin storage when a new video goes viral.',
      'Consumer lag in video processing DAG task queues.',
    ],
    architecturalPatternsUsed: [
      'Chunked Parallel DAG Transcoding (split video into 5-second GOP chunks)',
      'Adaptive Bitrate Streaming (HLS / MPEG-DASH manifest files)',
      'Multi-Tier CDN Caching (Edge PoPs, Regional Mid-Tier, Origin Storage)',
      'Dead Letter Queues for malformed video codec files',
    ],
    architectureSummary: 'An event-driven chunked media pipeline splitting raw video into parallel segments for distributed worker encoding, generating HLS/DASH manifests, and distributing segments globally via CDNs.',
    architectureSteps: [
      {
        step: 1,
        title: 'Resumable Chunked Ingest',
        detail: 'Client uploads video in 8MB chunks using presigned S3/GCS upload URLs. Chunks are assembled into a raw staging bucket.',
      },
      {
        step: 2,
        title: 'Video Segmentation & DAG Creation',
        detail: 'Pipeline splits raw video along keyframe boundaries (GOP - Group of Pictures) into 5-second standalone segments. A DAG orchestrator queues work items.',
      },
      {
        step: 3,
        title: 'Distributed Worker Transcoding',
        detail: 'Hundreds of spot worker instances process segments in parallel across multiple bitrates (360p, 720p, 1080p, 4K) using ffmpeg/GPU clusters.',
      },
      {
        step: 4,
        title: 'Manifest Assembly & Object Storage',
        detail: 'Transcoded chunks are saved to object storage. An `.m3u8` master manifest is generated linking all bitrate streams and chunk URLs.',
      },
      {
        step: 5,
        title: 'Adaptive Bitrate CDN Streaming',
        detail: 'Client video player downloads manifest, measures local downlink bandwidth, and dynamically requests optimal chunk resolutions from the nearest CDN edge node.',
      },
    ],
    tradeoffs: [
      'Pre-transcoding all resolutions vs Just-In-Time encoding: Pre-transcoding is expensive for long-tail videos that get 2 views, but essential for popular videos to prevent playback lag.',
      'Short chunk lengths (2s) reduce latency and allow rapid bandwidth switching, but increase HTTP request overhead; long chunks (10s) improve compression efficiency at the cost of slower adaptation.',
    ],
    interviewTips: [
      'Never propose transcoding an entire video file as a single job! Always segment the video into chunks so 100 workers can transcode in parallel.',
      'Explain how Adaptive Bitrate (ABR) works: the video player, not the server, selects the resolution chunk-by-chunk based on buffer fullness and measured network throughput.',
    ],
  },
]
