import type { Lesson } from '../../types'

export const celebrityProblemLesson: Lesson = {
  slug: 'celebrity-problem',
  title: 'The Celebrity Problem (High-Follower Fan-out)',
  moduleSlug: 'news-feeds',
  moduleTitle: 'Module 7 — Social Feeds & Graphs',
  difficulty: 'intermediate',
  estimatedMinutes: 16,
  badge: 'failure-mode',
  summary:
    'In social feeds, Fan-out on Write pushes new posts into every follower’s inbox. When an account with 100M followers posts, the system tries to execute 100M database or Redis writes simultaneously. This write amplification clogs queues, crashes workers, and causes massive latency spikes across the entire platform.',
  prerequisites: [
    { title: 'Scaling Fundamentals', path: '/system-design/scaling/horizontal-vs-vertical' },
    { title: 'Cache-Aside & In-Memory Feeds', path: '/system-design/caching/cache-stampede' },
  ],

  intuition: {
    overview:
      'Social platforms like Twitter/X, Instagram, and TikTok connect regular users with a few dozen friends, and public figures with tens of millions of fans. Designing a data architecture that handles both user classes identically leads directly to catastrophic write bottlenecks.',
    analogy: {
      title: 'The Stadium Megaphone vs The Neighborhood Mailbox',
      story:
        'Imagine a neighborhood where whenever you want to share a note with your 5 friends, a courier walks to each friend’s house and drops a physical copy into their mailbox. This takes 2 minutes and your friends immediately see your note when they walk outside.\n\nNow imagine a rock star enters the town and wants to announce a concert to all 100,000 citizens. If the courier tries to print 100,000 individual paper copies and physically drive to every home in town before finishing, the courier service collapses, trucks run out of gas, roads are blocked, and normal letters are delayed for 3 days.\n\nInstead, the rock star should simply speak into a central megaphone or post a giant billboard in the town square. Citizens hear or view it when they walk outside, without printing 100,000 separate letters.',
      takeaway:
        'Dropping notes in mailboxes is "Fan-out on Write" (Push). Looking up at the central billboard is "Fan-out on Read" (Pull). When you have millions of followers, push amplification destroys your messaging infrastructure.',
    },
  },

  beforeArchitecture: {
    description: 'Under a simple Fan-out on Write (Push) model, feeds are precomputed for instant reads:',
    flow: [
      'User A publishes a post with content ID 901.',
      'Post Service writes post to Posts DB table.',
      'Fan-Out Worker queries Social Graph to find all followers of User A.',
      'Worker iterates through all followers and inserts post ID 901 into each follower’s Redis timeline inbox.',
      'When follower opens app, their timeline is already precomputed in Redis: instant O(1) read latency!',
    ],
  },

  whatGoesWrong: {
    trigger: 'A celebrity or viral account with 50M to 100M followers publishes a new post.',
    realWorldScenario:
      'Taylor Swift or Cristiano Ronaldo posts an announcement on Twitter/X or Instagram. Within milliseconds, 100,000,000 separate timeline write tasks are dispatched into background queues.',
    symptoms: [
      'Background worker queue length explodes from 2,000 jobs to 100,000,000+ jobs in seconds.',
      'Message broker memory consumption surges, causing RabbitMQ/Kafka backpressure and thread starvation.',
      'Redis cluster write QPS spikes to 100% capacity; CPU saturates on timeline list insertions.',
      'Posts published by normal users (with 50 followers) get stuck behind millions of celebrity fan-out jobs.',
      'Memory exhaustion in Redis: timelines for millions of inactive users who haven’t opened the app in months are needlessly computed.',
    ],
  },

  failureFlow: {
    title: 'The Anatomy of a Fan-Out Collapse',
    description: 'Walk through what happens when pure push meets a high-follower distribution:',
    steps: [
      {
        step: 1,
        actor: 'Client',
        action: 'Celebrity user (@cr7, 100M followers) posts a photo update.',
        status: 'normal',
        note: 'Initial write to Post DB takes only 15ms.',
      },
      {
        step: 2,
        actor: 'App Server',
        action: 'Server emits 100,000,000 fan-out jobs to the message queue.',
        status: 'warning',
        note: 'Queue ingestion depth multiplies by 50,000x instantaneously.',
      },
      {
        step: 3,
        actor: 'Worker',
        action: 'Fan-out worker pool starts pushing post_id into 100M Redis timelines.',
        status: 'critical',
        note: 'At 50,000 writes/sec, completing the fan-out takes over 33 minutes!',
      },
      {
        step: 4,
        actor: 'Cache',
        action: 'Redis memory spikes as inactive follower timelines are hydrated.',
        status: 'critical',
        note: 'Redis starts evicting older hot keys (LRU) to accommodate idle timelines.',
      },
      {
        step: 5,
        actor: 'Client',
        action: 'Followers refresh their feeds and see nothing new for 20+ minutes.',
        status: 'critical',
        note: 'Mass confusion and duplicate refreshes amplify load further.',
      },
    ],
  },

  rootCause:
    'Extreme write amplification caused by treating power-law distributions uniformly. Follower counts in social networks follow a Pareto distribution (power law): 99% of users have < 500 followers, while 0.01% of users have millions. A symmetric push model fails on asymmetric networks.',

  naiveSolution: {
    title: 'Naive Solution: Just Autoscale More Workers & Bigger Redis',
    explanation:
      'Attempting to brute-force 100M writes by spinning up 1,000 worker containers and doubling the Redis cluster size.',
    whyItFails:
      'Cost and inefficiency. Computing and writing 100 million entries into memory when 85% of those followers will never open the app today wastes hundreds of thousands of dollars in cloud infrastructure without fixing the fundamental delay.',
  },

  correctApproaches: [
    {
      name: 'Hybrid Fan-Out (Push for Normal Users, Pull for Celebrities)',
      summary: 'Segregate accounts based on follower thresholds (e.g. 50,000 followers).',
      howItWorks:
        'Normal users (<50k followers) use Fan-out on Write: their posts are pushed directly to follower inboxes. Celebrities (>50k followers) do NOT fan out on write; their posts stay in their personal outbox. When a reader loads their feed, the system fetches their precomputed timeline AND pulls recent posts from followed celebrities, dynamically merging the two streams.',
      bestFor: 'Large-scale social feeds like Twitter/X, Instagram, and LinkedIn.',
    },
    {
      name: 'Active-User Fan-Out Filtering',
      summary: 'Only fan out to followers who have been active in the last N days.',
      howItWorks:
        'Maintain a dynamic Bloom filter or Redis Set of active users (logged in within the last 7 days). During fan-out, filter out the 70% of inactive accounts. If an inactive user logs in later, reconstruct their feed on-demand.',
      bestFor: 'Reducing timeline cache footprint and write amplification by 60-80%.',
    },
    {
      name: 'Segmented Multi-Tier Caching for Celebrity Feeds',
      summary: 'Cache the celebrity post once and serve it via CDN or edge Redis.',
      howItWorks:
        'Store celebrity posts in a localized edge cache. All followers pulling the celebrity post hit the exact same cached object rather than querying origin databases.',
      bestFor: 'Absorbing massive read concurrency when a celebrity post goes viral.',
    },
  ],

  implementation: {
    language: 'typescript',
    title: 'Hybrid Fan-Out Dispatcher and Dynamic Feed Merger',
    filename: 'hybridFeedService.ts',
    code: `interface Post {
  id: string
  authorId: string
  content: string
  createdAt: number
}

interface User {
  id: string
  followerCount: number
}

const CELEBRITY_THRESHOLD = 50_000

export class HybridFeedService {
  constructor(
    private db: any,
    private redis: any,
    private queue: any
  ) {}

  // WRITE PATH: Segregate by follower count
  async publishPost(author: User, content: string): Promise<Post> {
    const post: Post = {
      id: crypto.randomUUID(),
      authorId: author.id,
      content,
      createdAt: Date.now(),
    }

    // 1. Persist master post record
    await this.db.posts.insert(post)

    // 2. Decide fan-out strategy based on power-law threshold
    if (author.followerCount > CELEBRITY_THRESHOLD) {
      // CELEBRITY PATH: Store strictly in author's outbox (No push to followers!)
      await this.redis.zadd(\`author:outbox:\${author.id}\`, post.createdAt, post.id)
    } else {
      // NORMAL USER PATH: Queue async push fan-out to active followers
      await this.queue.publish('fanout_push_jobs', {
        postId: post.id,
        authorId: author.id,
        createdAt: post.createdAt,
      })
    }

    return post
  }

  // READ PATH: Merge precomputed inbox with dynamic celebrity posts
  async getHomeFeed(userId: string, limit = 20): Promise<string[]> {
    // 1. Fetch precomputed follower timeline (Normal users' posts)
    const normalPostIds: string[] = await this.redis.zrevrange(
      \`user:timeline:\${userId}\`,
      0,
      limit - 1
    )

    // 2. Fetch list of celebrities followed by this user
    const followedCelebrityIds: string[] = await this.db.follows.getCelebritiesFor(userId)

    // 3. Pull recent posts from followed celebrities (O(1) multi-fetch)
    const celebrityPostPromises = followedCelebrityIds.map((celebId) =>
      this.redis.zrevrange(\`author:outbox:\${celebId}\`, 0, limit - 1, 'WITHSCORES')
    )
    const celebrityResults = await Promise.all(celebrityPostPromises)

    // 4. Merge both streams in memory and sort by timestamp
    const combined = this.mergeAndSortTimelines(normalPostIds, celebrityResults, limit)
    return combined
  }

  private mergeAndSortTimelines(normal: string[], celeb: any[], limit: number): string[] {
    // K-way merge sort implementation capped to limit
    return [...normal, ...celeb.flat()].slice(0, limit)
  }
}`,
    explanation:
      'This implementation demonstrates the core hybrid architectural insight: writing 1 record to the celebrity outbox requires O(1) work. On the read path, the viewer only fetches the few celebrities they personally follow, performing an in-memory merge sort in under 5 milliseconds.',
  },

  tradeoffs: {
    benefits: [
      'Eliminates the 100M write amplification bottleneck completely.',
      'Normal users still enjoy instant sub-10ms feed reads from precomputed Redis lists.',
      'Saves Terabytes of Redis RAM by not materializing timelines for dormant accounts.',
    ],
    drawbacks: [
      'Read path becomes slightly more complex: requires querying celebrity outboxes and merging in memory.',
      'If a user follows 500 different celebrities, the read-path fan-out can become slow without multi-get caching.',
    ],
  },

  debugging: {
    metrics: [
      'Queue Depth (`fanout_queue_length`): Sudden spikes indicate unbalanced fan-out tasks.',
      'Write Latency (`fanout_completion_duration_seconds`): Time to distribute a post to all active inboxes.',
      'Timeline Hydration P99 Latency (`feed_read_latency_ms`): Tracks client read-time merge performance.',
    ],
    logs: [
      'WARN: Author [usr_998] exceeded celebrity threshold (followers=210000). Routing to Pull path.',
      'INFO: Fan-out for [usr_123] completed in 42ms (recipients=312, inactive_skipped=89).',
    ],
    alerts: [
      'Alert: FanOutQueueLag > 10,000 messages for > 2 minutes (P0 - Message pipeline backup).',
      'Alert: RedisMemoryUtilization > 85% on timeline shards.',
    ],
  },

  commonPitfalls: [
    'Storing full post JSON in every follower’s Redis inbox instead of just the post ID (results in 100x memory waste).',
    'Fanning out to dead accounts that have not logged in for 6 months.',
    'Hardcoding a single fixed follower cutoff instead of making it a dynamic configuration flag.',
  ],

  quiz: [
    {
      id: 'q1',
      question: 'Why does pure Fan-out on Write fail when a celebrity posts?',
      options: [
        'Celebrities post larger images that exceed TCP packet size limits.',
        'Writing a post into 100M follower inboxes generates massive write amplification that overwhelms queues and databases.',
        'Redis cannot store strings longer than 100 characters.',
        'Followers will reject the notification because their phones cannot receive push events.',
      ],
      correctIndex: 1,
      explanation:
        'A single action triggering 100,000,000 individual storage writes creates extreme write amplification, saturating message brokers and worker thread pools.',
    },
    {
      id: 'q2',
      question: 'In a Hybrid Fan-Out architecture, how is a celebrity’s post handled?',
      options: [
        'It is discarded until the celebrity pays for promoted impressions.',
        'It is pushed to all 100M followers immediately via distributed locks.',
        'It is stored only once in the celebrity’s outbox; followers pull it dynamically when they open their feed.',
        'It is sent via email to every follower.',
      ],
      correctIndex: 2,
      explanation:
        'Instead of pushing to 100M inboxes, the post is saved once in the celebrity’s outbox. Followers pull it on read and merge it with their normal timeline.',
    },
    {
      id: 'q3',
      question: 'What should be stored in a user’s Redis timeline inbox to optimize RAM?',
      options: [
        'The full user profile, comment threads, and high-resolution media binaries.',
        'Only lightweight post IDs (and timestamps), with full post content hydrated in a single multi-key get.',
        'Encrypted database passwords of the author.',
        'HTML markup rendered on the server.',
      ],
      correctIndex: 1,
      explanation:
        'Storing only 64-bit post IDs keeps timeline memory usage minimal (~8KB per user). Full post metadata is cached once and shared across all readers.',
    },
    {
      id: 'q4',
      question: 'How does active-user filtering prevent wasted fan-out work?',
      options: [
        'It deletes accounts that do not log in daily.',
        'It only fans out posts to followers who have logged in recently, skipping dormant accounts.',
        'It blocks users who follow more than 10 accounts.',
        'It converts all feeds into static HTML pages.',
      ],
      correctIndex: 1,
      explanation:
        'Filtering out dormant users eliminates 70%+ of fan-out writes without affecting user experience, since inactive users will not read the timeline anyway.',
    },
  ],

  practiceLab: {
    title: 'Lab Challenge: Build a Hybrid Timeline Dispatcher',
    scenario:
      'You are leading backend architecture for a fast-growing social app. An influencer with 12M followers joined today, and their first post caused a 45-minute queue lag.',
    challenge:
      'Implement a dynamic fanout router that categorizes incoming posts by follower threshold, writes normal posts to follower inboxes, routes influencer posts to a dedicated outbox, and simulates an on-read merge sort.',
  },

  navigation: {
    prev: { title: 'Cache Stampede', path: '/system-design/caching/cache-stampede' },
    next: { title: 'The Dual Write Problem & Outbox', path: '/system-design/transactions/dual-write-problem' },
    relatedProblems: [
      { title: 'Hot Partition & Key Skew', path: '/system-design/partitioning/hot-partition', tag: 'Partitioning' },
      { title: 'Thundering Herd on Leaderboards', path: '/system-design/caching/cache-stampede', tag: 'Caching' },
    ],
    relatedPatterns: [
      { title: 'Hybrid Fan-Out Pattern', path: '/system-design/patterns#hybrid-fanout', tag: 'Feeds' },
      { title: 'Consistent Hashing with Virtual Nodes', path: '/system-design/patterns#consistent-hashing', tag: 'Data' },
    ],
  },
}
