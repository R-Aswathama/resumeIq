Yes. You’re talking about named system-design failure patterns where a seemingly straightforward design hits a scaling, consistency, or reliability blocker, and there’s a well-known technique to handle it. The Celebrity Problem / Hot Key Problem is a perfect example.
Here’s a strong list to know for system-design interviews and real distributed systems.
1. Scaling & traffic problems
 Image 
2. Distributed-system consistency problems
 Image 

3. Messaging & event-driven problems
 Image 

4. Database & partitioning problems
 Image 

5. Reliability problems
These are extremely useful in senior system-design discussions.
 Image 

6. API problems
 Image 

7. Concurrency problems
These often appear hidden inside system-design questions.
 Image 

8. Famous interview-specific patterns
These are particularly worth memorizing.
Twitter / Instagram: Celebrity Problem
Normal user:
User posts → fan-out to follower feeds
But imagine a celebrity with 100M followers.
Writing 100M feed entries for every post becomes extremely expensive.
Solution: Hybrid fan-out
	•	Normal users → Fan-out on Write
	•	Celebrities → Fan-out on Read
	•	Merge feeds when the follower reads them
This is the classic solution people usually mean by the Celebrity Problem.

Ticketmaster / BookMyShow: Flash Crowd + Double Booking
Imagine:
100 seats
but
500,000 people attempting purchase
You need to solve multiple problems:
Traffic spike→ Queue / waiting room
Same seat selected simultaneously→ Temporary reservation/lease
Two payments racing→ Atomic DB operation / constraint
Payment succeeds but booking service fails→ Idempotency + reconciliation/Saga

Uber: Hot Geographic Region
A city event finishes and thousands of users request rides from one small region.
Normal geographic partitioning can create:
one extremely hot partition
Solutions include:
	•	hierarchical geospatial partitioning
	•	dynamically splitting busy cells
	•	caching nearby-driver data
	•	load shedding/rate limiting

YouTube/Netflix: Viral Content
One video suddenly gets millions of requests.
Origin storage serving every request would collapse.
Pattern:
User → CDN → Edge Cache → Origin
This converts a hot-object problem into geographically distributed cache hits.

Payment systems: Dual Write Problem
Suppose:
	1.	Update payment DB ✅
	2.	Publish PaymentCompleted event ❌
Now the DB says paid, but downstream systems never learn it.
Classic solution:
Transactional Outbox
DB transaction → Payment + Outbox record
Then:
Outbox → message broker → consumers

9. Patterns I would memorize
If you're preparing for system-design interviews, these 20 give you excellent coverage:
	1.	Celebrity Problem
	2.	Hot Key
	3.	Hot Partition
	4.	Thundering Herd
	5.	Cache Stampede
	6.	Cache Avalanche
	7.	Cache Penetration
	8.	Cascading Failure
	9.	Retry Storm
	10.	Retry Amplification
	11.	Split Brain
	12.	Dual Write Problem
	13.	Lost Update
	14.	Double Booking
	15.	Distributed Transaction
	16.	Replica Lag
	17.	Read-after-write Consistency
	18.	Duplicate Message
	19.	Out-of-order Events
	20.	Poison Message
Then associate each with a trigger word:
Celebrity → hybrid fan-out
Hot key → split/replicate/cache
Stampede → single-flight + jitter
Penetration → Bloom filter
Retry storm → exponential backoff + jitter
Duplicate operation → idempotency
Dual write → transactional outbox
Poison message → DLQ
Split brain → quorum/consensus
Double booking → atomic conditional write
Cross-service transaction → Saga
Replica lag → leader/sticky read
Traffic spike → queue + load shedding
Slow dependency → timeout + circuit breaker
Shard scaling → consistent hashing
That mental mapping is usually much more useful than trying to memorize hundreds of architecture terms.


Yes. There isn't really one canonical website containing every named system-design failure/problem, but a few resources together cover almost everything you're looking for.
My recommendations
	1.	System Design Sandbox
Probably the closest match to your exact goal. Its material explicitly covers things like Hot Keys, Cache Stampede, TTL jitter, request coalescing, stale-while-revalidate, consistent hashing, replication, sharding, CAP, caching, etc. [systemdesi...andbox.com], [systemdesi...andbox.com]
Read Hot Keys & Cache Stampedes
I would start here because you're specifically interested in the pattern:
Problem → Why it happens → What breaks → Solution → Trade-off
	2.	ByteByteGo System Design 101
Their public material includes distributed-system patterns such as Circuit Breaker, Leader Election, Event Sourcing, Sharding, Publisher/Subscriber, etc. [github.com]
https://github.com/ByteByteGoHq/system-design-101
	3.	GeeksforGeeks Distributed System Patterns
Useful as a reference when you want to go through distributed patterns systematically. Its material covers patterns including client-server, event sourcing, leader-follower, peer-to-peer, and publish/subscribe. [geeksforgeeks.org]
Distributed System Patterns
	4.	freeCodeCamp Distributed Systems Design Patterns
Good longer-form reading focused specifically on distributed-system design patterns. [freecodecamp.org]
Distributed Systems Pattern Handbook
	5.	Systems Explained
Particularly good when you want deeper treatment of an individual area. For example, its distributed-cache guide discusses consistent hashing, replication, hot keys, request coalescing, cache stampedes, cache-aside, write-through, and write-back. [systeminternals.dev]
Distributed Cache Guide
If your goal is to become strong at system design
Don't read these randomly. I'd learn the failure modes in roughly this order:
Caching
→ Cache Stampede
→ Cache Avalanche
→ Cache Penetration
→ Hot Key
→ Celebrity Problem
→ Stale Cache / invalidation
Database
→ Hot Partition
→ Lost Update
→ Replica Lag
→ Read-after-write inconsistency
→ Sharding
→ Cross-shard queries
Distributed Systems
→ Partial Failure
→ Split Brain
→ Leader Election
→ Quorum
→ Consensus
→ Distributed Locks
→ Clock problems
Messaging
→ Duplicate Messages
→ Out-of-order Events
→ Poison Messages
→ Consumer Lag
→ Backpressure
→ Exactly-once problem
Reliability
→ Cascading Failure
→ Retry Storm
→ Thundering Herd
→ Circuit Breaker
→ Bulkhead
→ Load Shedding
Transactions
→ Dual Write Problem
→ Transactional Outbox
→ Saga
→ Idempotency
→ Double Booking
Large-scale architectures
→ Celebrity Problem
→ Fan-out on Read vs Write
→ Consistent Hashing
→ Rate Limiting
→ CDN
→ Multi-region consistency
If you understand why each problem occurs + a concrete example + standard solution + downside of that solution, you'll have a much better system-design foundation than simply memorizing architectures.


Yes. If you want one place to start, I’d use the System Design Primer on GitHub:
System Design Primer
https://github.com/donnemartin/system-design-primer
It covers most of the foundational concepts behind the problems we discussed: caching, replication, sharding, consistency, availability, load balancing, asynchronous processing, and distributed-system trade-offs.
After that, these are especially useful:
	1.	ByteByteGo System Design 101
GitHub - ByteByteGoHq/system-design-101: Explain complex systems using visuals and simple terms. Hel…
Very visual and practical. Good for topics like consistent hashing, replication, rate limiting, message queues, caching, and common architectures.
	2.	System Design Fight Club
https://systemdesignfightclub.com/
Good for learning through concrete system-design scenarios and trade-offs.
	3.	High Scalability
http://highscalability.com/
Useful when you want real-world architecture discussions rather than only interview questions.
	4.	AWS Architecture Blog
https://aws.amazon.com/blogs/architecture/
Useful for production patterns such as retries, backoff, queues, event-driven architectures, resilience, and distributed workloads.
	5.	Azure Architecture Center
https://learn.microsoft.com/azure/architecture/
This is particularly good as a structured reference. Look at Cloud Design Patterns and architecture guidance for patterns such as Circuit Breaker, Bulkhead, Retry, Queue-Based Load Leveling, Saga-style workflows, and competing consumers.
For exactly the type of knowledge you asked about
I'd organize your reading as:
Problem → Why it happens → Symptoms → Naive solution → Why naive solution fails → Standard solution → Trade-offs
For example:
Celebrity Problem
→ fan-out becomes huge
→ normal fan-out-on-write becomes expensive
→ hybrid fan-out
Cache Stampede
→ popular key expires
→ thousands of requests hit DB
→ request coalescing / single-flight + TTL jitter
Dual Write Problem
→ DB commit succeeds, message publish fails
→ inconsistent systems
→ Transactional Outbox / CDC
Retry Storm
→ downstream service fails
→ everyone immediately retries
→ exponential backoff + jitter + circuit breaker
Hot Partition
→ partition key creates uneven traffic
→ one shard overloads
→ better key distribution / split hot keys
Duplicate Processing
→ retries redeliver operation
→ payment/order processed twice
→ idempotency key + deduplication
If your goal is system-design interview preparation, I'd personally go System Design Primer → ByteByteGo → Azure Architecture Center, and use the last one as your pattern reference whenever you encounter a new failure mode.

Yes. There isn't really one canonical website containing every named system-design failure/problem, but a few resources together cover almost everything you're looking for.
My recommendations
	1.	System Design Sandbox
Probably the closest match to your exact goal. Its material explicitly covers things like Hot Keys, Cache Stampede, TTL jitter, request coalescing, stale-while-revalidate, consistent hashing, replication, sharding, CAP, caching, etc. [systemdesi...andbox.com], [systemdesi...andbox.com]
Read Hot Keys & Cache Stampedes
I would start here because you're specifically interested in the pattern:
Problem → Why it happens → What breaks → Solution → Trade-off
	2.	ByteByteGo System Design 101
Their public material includes distributed-system patterns such as Circuit Breaker, Leader Election, Event Sourcing, Sharding, Publisher/Subscriber, etc. [github.com]
GitHub - ByteByteGoHq/system-design-101: Explain complex systems using visuals and simple terms. Hel…
	3.	GeeksforGeeks Distributed System Patterns
Useful as a reference when you want to go through distributed patterns systematically. Its material covers patterns including client-server, event sourcing, leader-follower, peer-to-peer, and publish/subscribe. [geeksforgeeks.org]
Distributed System Patterns
	4.	freeCodeCamp Distributed Systems Design Patterns
Good longer-form reading focused specifically on distributed-system design patterns. [freecodecamp.org]
Distributed Systems Pattern Handbook
	5.	Systems Explained
Particularly good when you want deeper treatment of an individual area. For example, its distributed-cache guide discusses consistent hashing, replication, hot keys, request coalescing, cache stampedes, cache-aside, write-through, and write-back. [systeminternals.dev]
Distributed Cache Guide
If your goal is to become strong at system design
Don't read these randomly. I'd learn the failure modes in roughly this order:
Caching
→ Cache Stampede
→ Cache Avalanche
→ Cache Penetration
→ Hot Key
→ Celebrity Problem
→ Stale Cache / invalidation
Database
→ Hot Partition
→ Lost Update
→ Replica Lag
→ Read-after-write inconsistency
→ Sharding
→ Cross-shard queries
Distributed Systems
→ Partial Failure
→ Split Brain
→ Leader Election
→ Quorum
→ Consensus
→ Distributed Locks
→ Clock problems
Messaging
→ Duplicate Messages
→ Out-of-order Events
→ Poison Messages
→ Consumer Lag
→ Backpressure
→ Exactly-once problem
Reliability
→ Cascading Failure
→ Retry Storm
→ Thundering Herd
→ Circuit Breaker
→ Bulkhead
→ Load Shedding
Transactions
→ Dual Write Problem
→ Transactional Outbox
→ Saga
→ Idempotency
→ Double Booking
Large-scale architectures
→ Celebrity Problem
→ Fan-out on Read vs Write
→ Consistent Hashing
→ Rate Limiting
→ CDN
→ Multi-region consistency
If you understand why each problem occurs + a concrete example + standard solution + downside of that solution, you'll have a much better system-design foundation than simply memorizing architectures.


Yes. If you want one place to start, I’d use the System Design Primer on GitHub:
System Design Primer
GitHub - donnemartin/system-design-primer: Learn how to design large-scale systems. Prep for the sys…
It covers most of the foundational concepts behind the problems we discussed: caching, replication, sharding, consistency, availability, load balancing, asynchronous processing, and distributed-system trade-offs.
After that, these are especially useful:
	1.	ByteByteGo System Design 101
GitHub - ByteByteGoHq/system-design-101: Explain complex systems using visuals and simple terms. Hel…
Very visual and practical. Good for topics like consistent hashing, replication, rate limiting, message queues, caching, and common architectures.
	2.	System Design Fight Club
System Design Fight Club – Over 50 System Design Interview Question Solutions
Good for learning through concrete system-design scenarios and trade-offs.
	3.	High Scalability
http://highscalability.com/
Useful when you want real-world architecture discussions rather than only interview questions.
	4.	AWS Architecture Blog
https://aws.amazon.com/blogs/architecture/
Useful for production patterns such as retries, backoff, queues, event-driven architectures, resilience, and distributed workloads.
	5.	Azure Architecture Center
Azure Architecture Center
This is particularly good as a structured reference. Look at Cloud Design Patterns and architecture guidance for patterns such as Circuit Breaker, Bulkhead, Retry, Queue-Based Load Leveling, Saga-style workflows, and competing consumers.
For exactly the type of knowledge you asked about
I'd organize your reading as:
Problem → Why it happens → Symptoms → Naive solution → Why naive solution fails → Standard solution → Trade-offs
For example:
Celebrity Problem
→ fan-out becomes huge
→ normal fan-out-on-write becomes expensive
→ hybrid fan-out
Cache Stampede
→ popular key expires
→ thousands of requests hit DB
→ request coalescing / single-flight + TTL jitter
Dual Write Problem
→ DB commit succeeds, message publish fails
→ inconsistent systems
→ Transactional Outbox / CDC
Retry Storm
→ downstream service fails
→ everyone immediately retries
→ exponential backoff + jitter + circuit breaker
Hot Partition
→ partition key creates uneven traffic
→ one shard overloads
→ better key distribution / split hot keys
Duplicate Processing
→ retries redeliver operation
→ payment/order processed twice
→ idempotency key + deduplication
If your goal is system-design interview preparation, I'd personally go System Design Primer → ByteByteGo → Azure Architecture Center, and use the last one as your pattern reference whenever you encounter a new failure mode.

Absolutely. Since your goal is to learn known system-design failure modes and the specific patterns used to solve them, I’d study them by dependency rather than alphabetically.
System Design Reading Roadmap
Phase 1: Foundations
Learn these first because almost every later problem depends on them.
Core concepts
	1.	Horizontal vs vertical scaling
	2.	Load balancing
	3.	Stateless vs stateful services
	4.	Database indexes
	5.	SQL vs NoSQL
	6.	Replication
	7.	Partitioning / sharding
	8.	Caching
	9.	Message queues
	10.	Consistency models
	11.	CAP theorem
	12.	Availability and fault tolerance
You should be able to explain:
  Image What happens when one server becomes 100 servers?
​
Start with:
	•	System Design Primer
	•	ByteByteGo System Design 101

Phase 2: Caching Failure Modes
This is the first area where I'd deeply study Problem → Solution patterns.
Learn in this order
1. Cache-aside pattern
Understand:
Application → Cache → Database
Then study what can go wrong.
2. Cache Stampede
Problem:
	•	popular key expires
	•	thousands of requests miss cache
	•	all hit DB simultaneously
Learn:
	•	request coalescing / single-flight
	•	locking
	•	stale-while-revalidate
	•	TTL jitter
3. Cache Avalanche
Problem:
	•	thousands/millions of keys expire around the same time
Learn:
	•	randomized TTL
	•	staggered expiration
4. Cache Penetration
Problem:
	•	requests repeatedly ask for nonexistent objects
Learn:
	•	negative caching
	•	Bloom filters
5. Hot Key
Example:
GET celebrity:cristiano_ronaldo
receives vastly more traffic than normal keys.
Learn:
	•	replication
	•	local caching
	•	key splitting
	•	request coalescing
Debugging mindset
If DB CPU suddenly jumps, ask:
	1.	Did cache hit rate fall?
	2.	Did an important key expire?
	3.	Did many keys expire together?
	4.	Is one key receiving disproportionate traffic?
	5.	Is traffic requesting nonexistent keys?

Phase 3: Partitioning and Sharding Problems
Now study what happens when your database becomes too large for one machine.
Learn
Consistent Hashing
Understand why simply doing:
hash(key) % number_of_servers
creates problems when servers are added/removed.
Then learn:
	•	hash rings
	•	virtual nodes
	•	rebalancing
Failure modes
Hot Partition
Example:
You partition Twitter-like data using:
partition = user_id
One extremely popular account receives enormous traffic.
Learn:
	•	partition-key selection
	•	key splitting
	•	adaptive partitioning
	•	caching
Also study:
	•	uneven shards
	•	shard rebalancing
	•	resharding
	•	cross-shard queries
	•	cross-shard transactions

Phase 4: Celebrity Problem
Now your original problem becomes much easier to understand.
Imagine:
Rahul posts something
Perhaps 500 followers.
Fan-out-on-write works:
Post → insert into 500 feeds
Now imagine a celebrity:
Post → 100,000,000 follower feeds
That changes the economics completely.
Study:
Fan-out on Write
Post creation is expensive.
Reading feeds is fast.
Fan-out on Read
Posting is cheap.
Feed generation becomes expensive.
Hybrid Fan-out
Typical design idea:
Normal users→ Fan-out on Write
Celebrities→ Fan-out on Read
Then merge results while constructing the timeline.
Also look for the terms:
	•	push model
	•	pull model
	•	hybrid feed generation
	•	timeline generation
	•	news feed architecture

Phase 5: Concurrency Problems
This is extremely important.
Start with:
Race Condition
Then:
Lost Update
Example:
Inventory = 1
Two users simultaneously execute:
buy(item)
Both observe:
inventory = 1
Both purchase.
Now you've sold 2 items while owning 1.
Study:
	•	mutex/locking
	•	atomic operations
	•	optimistic concurrency control
	•	pessimistic locking
	•	compare-and-swap
	•	database constraints
Then study:
Double Booking Problem
Use examples such as:
	•	Ticketmaster
	•	airline seats
	•	hotel rooms
	•	appointment booking
Study solutions involving:
	•	reservation/hold
	•	lease/expiration
	•	conditional writes
	•	unique constraints
	•	transactions
	•	idempotency

Phase 6: Distributed Data Problems
Now move into proper distributed-systems territory.
Study:
Replication
Understand:
Leader→ writes
Follower→ replicated copies
Then investigate:
Replica Lag
Example:
WRITE → Leader
Immediately:
READ → Replica
The user may receive old data.
This leads to:
Read-after-write consistency
Study:
	•	leader reads
	•	sticky sessions
	•	session consistency
	•	eventual consistency
Then go deeper into:
	•	strong consistency
	•	eventual consistency
	•	quorum reads/writes
	•	conflict resolution
	•	vector-clock concepts

Phase 7: Distributed Transactions
This is one of the most useful sections.
Start with:
Dual Write Problem
Imagine:
	1.	Store order in DB ✅
	2.	Publish OrderCreated ❌
Your database and messaging system disagree.
Learn:
Transactional Outbox Pattern
Conceptually:
Transaction→ update business data → write outbox row
Then:
Outbox → Broker
Study alongside:
	•	Change Data Capture (CDC)
	•	idempotent consumers
	•	deduplication

Phase 8: Saga Pattern
Consider:
Create Order↓Reserve Inventory↓Charge Payment↓Arrange Shipping
What happens when payment fails after inventory succeeds?
A normal database transaction may not span all those independent services.
Study:
Saga Pattern
Learn both:
Choreography
Services communicate through events.
and
Orchestration
A coordinator manages the workflow.
Then study:
	•	compensating transactions
	•	eventual consistency
	•	distributed transactions
	•	2PC
And importantly:
Saga vs 2PC
Know when each model is appropriate and its trade-offs.

Phase 9: Messaging Failure Modes
Now study Kafka/RabbitMQ-style systems conceptually.
Learn:
Duplicate Messages
Typical defense:
Idempotency
Example:
POST /payment
with something like an idempotency key.
The same logical request can be retried without intentionally creating another payment.

Out-of-Order Messages
Possible sequence:
OrderCreatedPaymentCompletedOrderShipped
but consumers observe an unexpected order.
Study:
	•	ordering guarantees
	•	partition keys
	•	sequence numbers
	•	buffering

Poison Messages
One malformed/problematic message continually fails processing.
Learn:
Dead Letter Queue (DLQ)
Also learn:
	•	retry queues
	•	retry limits
	•	backoff
	•	message acknowledgments

Phase 10: Cascading Failure
Suppose:
Service A → Service B → Service C → Database
Database becomes slow.
Then C waits.
Then B waits.
Then A waits.
Eventually thread pools/connections/resources across the system can become exhausted.
Study:
Timeouts
↓
Retries
↓
Exponential Backoff
↓
Jitter
↓
Circuit Breaker
↓
Bulkhead
↓
Load Shedding
Study these as one family, not separate concepts.

Phase 11: Retry Storm / Thundering Herd
Once retries make sense, study why retries themselves can destroy systems.
Example:
100,000 clients experience failure.
They all retry after exactly:
1 second
Boom. Another traffic spike.
So study:
Exponential Backoff + Jitter
Then connect this concept back to:
	•	cache stampede
	•	reconnect storms
	•	service recovery
	•	rate limiting
You'll start noticing the same underlying pattern appearing everywhere.

Phase 12: Backpressure
Suppose:
Producer:
100,000 events/sec
Consumer:
20,000 events/sec
A queue does not magically solve the fundamental throughput mismatch.
Study:
	•	consumer lag
	•	bounded queues
	•	backpressure
	•	throttling
	•	load shedding
	•	batching
	•	consumer scaling

Phase 13: Distributed Coordination
This is more advanced.
Study in this order:
Leader Election
↓
Heartbeats
↓
Leases
↓
Distributed Locks
↓
Split Brain
↓
Quorum
↓
Consensus
↓
Raft
At this stage, start reading deeper distributed-systems material rather than only interview content.

Phase 14: Rate Limiting
Learn the major algorithms:
	1.	Fixed Window
	2.	Sliding Window
	3.	Sliding Window Log
	4.	Token Bucket
	5.	Leaky Bucket
Then ask:
Where does the counter live?
That's where distributed-system complexity comes back.
Consider:
	•	Redis
	•	atomic operations
	•	multiple API servers
	•	distributed counters
	•	clock/window boundaries

Phase 15: Large Object & Media Systems
Then study systems like YouTube/Netflix conceptually.
Learn:
CDN
Understand:
Client→ Edge/CDN→ Origin
Then study:
	•	viral content
	•	origin overload
	•	cache hierarchy
	•	object storage
	•	multipart uploads
	•	resumable uploads

Phase 16: Classic Systems
Now practice complete designs.
I'd do them roughly in this order:
Beginner
	1.	URL Shortener
	2.	Pastebin
	3.	Rate Limiter
	4.	Distributed Cache
	5.	Notification System
Intermediate
	6.	WhatsApp / Messenger
	7.	Instagram
	8.	Twitter/X
	9.	News Feed
	10.	YouTube
	11.	Search Autocomplete
	12.	Web Crawler
Advanced
	13.	Uber
	14.	Google Maps
	15.	Ticketmaster
	16.	Payment System
	17.	Distributed Job Scheduler
	18.	Metrics / Logging Platform
	19.	Dropbox / Google Drive
	20.	Kafka-like message broker

The most important technique
For every problem, make notes using exactly this structure:
Problem
What is it?
Why does it happen?
At what scale does it become important?
Example architecture
What breaks?
How would I detect/debug it?
Naive solution
Why doesn't the naive solution work?
Standard solution(s)
Trade-offs
Alternative solutions
Real-world example
Related problems
That last one is particularly important.
For example:
Cache Stampede
Related to:
Thundering Herd→ Hot Key→ Retry Storm→ Database Overload→ Cascading Failure
System design starts becoming much easier once you see these as a connected graph of failure modes, rather than 50 independent terms.
Best reading order
For your specific goal, I'd go:
System Design Primer
↓
ByteByteGo System Design 101
↓
Azure Architecture Center: Cloud Design Patterns
↓
Designing Data-Intensive Applications by Martin Kleppmann
↓
Google SRE Book / SRE Workbook
The important shift is: don't memorize "Twitter architecture" or "Uber architecture." Learn the reusable blocker-to-pattern mapping. Then when an interviewer introduces a constraint like a celebrity with 100M followers, a flash sale with huge concurrency, or a slow downstream dependency, you'll recognize the underlying failure mode and know which family of solutions to investigate.

12-Week System Design Study Plan
Learning rule for every topic
For every problem you study, make notes using this template:
	1.	What is it?
	2.	Why does it happen?
	3.	When does it become a problem?
	4.	What breaks?
	5.	How do I detect/debug it?
	6.	What is the naive solution?
	7.	Why does the naive solution fail?
	8.	What are the standard solutions?
	9.	What are the trade-offs?
	10.	Which real systems encounter this?
	11.	What related failure modes should I think about?

Week 1: System Design Foundations
Learn
	•	Vertical vs horizontal scaling
	•	Stateless vs stateful services
	•	Load balancing
	•	Reverse proxies
	•	SQL vs NoSQL
	•	Database indexes
	•	Replication
	•	Partitioning/sharding
	•	Caching
	•	Message queues
	•	CDN
	•	Availability
	•	Consistency
	•	CAP theorem
Questions you should answer
Why can't we simply keep buying a bigger server?
Why are stateless application servers easier to scale?
What's the difference between replication and sharding?
When should I introduce Redis?
When should I introduce Kafka or another message broker?
What does eventual consistency actually mean to the user?
Practice
Design a basic URL shortener.
Start simple:
Client → API → Database
Then ask:
	•	What happens at 10x traffic?
	•	Where would I cache?
	•	How could I horizontally scale the API?
	•	What happens if the database fails?
	•	What data could be replicated?
Recommended resources
Primary
	•	System Design Primer on GitHub
	•	ByteByteGo, System Design 101
Reference
	•	Azure Architecture Center
Deep reading
	•	Designing Data-Intensive Applications, Chapters 1–2

Week 2: Caching and Cache Failure Modes
Caching is one of the highest-value system-design topics because many seemingly different failures are related to it.
Learn
	•	Cache-aside
	•	Read-through cache
	•	Write-through cache
	•	Write-back/write-behind
	•	TTL
	•	Cache invalidation
	•	LRU/LFU concepts
Then study these failure modes carefully:
Cache Stampede
One popular entry expires.
Thousands of requests simultaneously miss the cache.
Database suddenly receives all of them.
Study:
	•	request coalescing
	•	single-flight
	•	locking
	•	stale-while-revalidate
Cache Avalanche
Many cache entries expire around the same time.
Study:
	•	randomized TTL
	•	TTL jitter
	•	staggered expiry
Cache Penetration
Requests repeatedly query values that don't exist.
Study:
	•	negative caching
	•	Bloom filters
Hot Key
A tiny number of keys receive disproportionate traffic.
Study:
	•	replication
	•	local caching
	•	key splitting
	•	request coalescing
Debugging exercise
Imagine:
Database CPU normally = low/moderate
Suddenly database traffic increases dramatically.
Think through:
Cache hit ratio? → TTL expiration? → hot key? → avalanche? → cache unavailable? → application retry storm?
The goal is learning how one symptom can have several underlying causes.
Practice design
Design:
Redis-backed product catalog cache
Then introduce:
"One product goes viral."
Explain what breaks and how you would protect the system.
Recommended resources
	•	Redis documentation: caching concepts
	•	Redis documentation: eviction
	•	AWS Builders' Library: caching and retry-related articles
	•	System Design Primer: caching
	•	ByteByteGo: caching patterns

Week 3: Sharding, Partitioning and Hot Partitions
Learn
	•	Horizontal partitioning
	•	Vertical partitioning
	•	Hash partitioning
	•	Range partitioning
	•	Directory-based partitioning
	•	Consistent hashing
	•	Virtual nodes
	•	Rebalancing
	•	Replication factor
Failure modes
Study:
Hot Partition
One partition receives far more traffic than others.
Bad Partition Key
Example:
partition by country
India/US might contain vastly more users than a much smaller country.
Cross-shard queries
Cross-shard transactions
Resharding/rebalancing
Important question
Why can this be problematic?
hash(key) % number_of_servers
What happens when:
10 servers → 11 servers?
Then understand why consistent hashing exists.
Practice
Design a distributed key-value store.
Think about:
Key → hash → partition → replica
Then introduce:
"One key receives 20% of all requests."
Solve the new problem.
Recommended resources
	•	Designing Data-Intensive Applications: partitioning
	•	Amazon Dynamo paper
	•	Apache Cassandra documentation: partitioning
	•	ByteByteGo: consistent hashing
	•	System Design Primer: consistent hashing

Week 4: News Feeds and the Celebrity Problem
Now study the problem that originally started this roadmap.
Learn
	•	News feed architecture
	•	Timeline generation
	•	Fan-out
	•	Push model
	•	Pull model
Fan-out on Write
User publishes:
Post → followers' feeds
Great for reads.
Potentially expensive for users with enormous follower counts.
Fan-out on Read
Store the post once.
Generate/merge timelines when followers read.
Cheaper writes but potentially more expensive reads.
Celebrity Problem
Compare:
Normal account → thousands of followers
Celebrity account → tens of millions of followers
A single strategy might not work efficiently for both.
Study the idea of:
Hybrid fan-out
Regular users → fan-out on write
High-fanout accounts → fan-out on read
Practice
Design:
Twitter/X-style News Feed
Make sure you can explain:
	•	post storage
	•	feed storage
	•	caching
	•	ranking assumptions
	•	fan-out workers
	•	message queues
	•	celebrity handling
	•	deleted posts
	•	blocked users
	•	pagination
	•	eventual consistency
Recommended resources
	•	System Design Primer: Twitter design
	•	ByteByteGo: news feed design
	•	Meta Engineering articles on feed/infrastructure topics
	•	Designing Data-Intensive Applications: replication/partitioning sections

Week 5: Concurrency and Double Booking
This week is extremely important for booking, inventory and financial systems.
Learn
Race conditions
Lost updates
Optimistic concurrency control
Pessimistic locking
Compare-and-swap
Database transactions
Atomic operations
Unique constraints
Now study:
Double Booking Problem
Imagine one remaining concert seat.
User A reads:
available = true
User B reads:
available = true
Both attempt to purchase.
Study techniques including:
	•	atomic conditional update
	•	database constraints
	•	optimistic locking
	•	row-level locking
	•	reservation/hold model
	•	expiring leases
	•	idempotency
Practice
Design:
BookMyShow/Ticketmaster-style ticket booking
Think through:
Concert announced → massive traffic → waiting room → seat selection → temporary reservation → payment → booking confirmation
Then introduce failures:
Payment succeeds but booking confirmation fails.
Payment request gets retried.
Reservation expires during payment.
Two users select the same seat.
Recommended resources
	•	PostgreSQL documentation: transaction isolation
	•	PostgreSQL documentation: explicit locking
	•	Designing Data-Intensive Applications: Transactions
	•	Martin Fowler: Optimistic Offline Lock
	•	Azure Architecture Center: competing consumers and related patterns

Week 6: Replication and Consistency
Learn
	•	Leader/follower replication
	•	Multi-leader replication
	•	Leaderless replication
	•	Synchronous replication
	•	Asynchronous replication
	•	Eventual consistency
	•	Strong consistency
	•	Read-after-write consistency
	•	Monotonic reads
	•	Quorums
Core failure
Replica Lag
User executes:
WRITE → Primary
then:
READ → Replica
Replica hasn't received the update yet.
The user thinks their update disappeared.
Study strategies such as:
	•	read from leader
	•	sticky/session-based reads
	•	session guarantees
	•	version-aware reads
Go deeper
Study:
W + R > N
and understand the idea behind quorum reads/writes rather than simply memorizing the formula.
Practice
Design a globally distributed profile service.
Question:
A user changes their profile picture.
What consistency guarantee should that user receive?
What consistency guarantee do other users need?
Recommended resources
	•	Designing Data-Intensive Applications: Replication
	•	Amazon Dynamo paper
	•	Apache Cassandra consistency documentation
	•	Google Cloud Spanner documentation for strong-consistency concepts

Week 7: Distributed Transactions and the Dual Write Problem
This is one of the most important weeks.
Problem
Imagine:
Database: Order saved ✅
Kafka:OrderCreated event ❌
Now different components disagree about whether the event happened.
This is the:
Dual Write Problem
Learn
Transactional Outbox
Conceptually:
DB transaction → business record → outbox record
Then a relay/CDC mechanism publishes from the outbox.
Study:
	•	Change Data Capture
	•	idempotent consumers
	•	deduplication
	•	at-least-once delivery
	•	exactly-once semantics and its limits/scope
Practice
Design:
Order processing system
Flow:
Order → Inventory → Payment → Shipping → Notification
Find every place where a partial failure can leave inconsistent state.
Recommended resources
	•	microservices.io: Transactional Outbox pattern
	•	microservices.io: Idempotent Consumer pattern
	•	Debezium documentation
	•	Apache Kafka documentation
	•	Designing Data-Intensive Applications: distributed-data chapters

Week 8: Saga and Multi-Service Workflows
Now extend Week 7.
Imagine:
Create Order ✅
Reserve Inventory ✅
Charge Payment ❌
Now what?
You may need to undo the inventory reservation.
Learn
Saga Pattern
Two major styles:
Choreography
Services react to events.
Orchestration
A coordinator directs the workflow.
Study:
	•	compensating transactions
	•	eventual consistency
	•	failure recovery
	•	idempotent compensation
	•	workflow state
Then compare:
Saga vs Two-Phase Commit (2PC)
Understand the operational and consistency trade-offs rather than memorizing "Saga good, 2PC bad."
Practice
Design:
Food-delivery order workflow
Order → Restaurant → Payment → Driver assignment → Delivery
For every step ask:
"What happens if this succeeds but the next step fails?"
Recommended resources
	•	microservices.io: Saga pattern
	•	Azure Architecture Center: Saga pattern
	•	AWS Prescriptive Guidance: Saga orchestration/choreography
	•	Designing Data-Intensive Applications: distributed transactions

Week 9: Messaging Failure Modes
Focus on Kafka/RabbitMQ-style architectures.
Learn
	•	Producer
	•	Consumer
	•	Topic
	•	Partition
	•	Consumer groups
	•	Offsets
	•	Acknowledgements
	•	Delivery semantics
Then study:
Duplicate Messages
Solution family:
	•	idempotency key
	•	idempotent consumer
	•	deduplication
Out-of-Order Events
Study:
	•	partition ordering
	•	sequence numbers
	•	versioning
	•	buffering where necessary
Poison Messages
Study:
	•	retry policies
	•	retry queues
	•	dead-letter queues
Consumer Lag
Study:
	•	scaling consumers
	•	partitions
	•	batching
	•	backpressure
	•	processing bottlenecks
Practice
Design:
Notification pipeline
Event → Kafka → Email service → SMS service → Push notification service
Now introduce:
	•	Duplicate event
	•	Consumer crashes
	•	Poison message
	•	Kafka redelivery
	•	Email provider unavailable
	•	Huge traffic spike
Recommended resources
	•	Apache Kafka documentation
	•	Confluent Kafka documentation
	•	RabbitMQ documentation
	•	Azure Service Bus documentation
	•	Designing Data-Intensive Applications: stream processing

Week 10: Resilience and Cascading Failure
This week's patterns belong together.
Start with
Service A → Service B → Service C → Database
Database becomes extremely slow.
Then C waits.
B waits for C.
A waits for B.
Connections, threads and queues begin filling.
Eventually the failure spreads.
Learn
Timeout
Never wait forever.
Retry
Retry transient failures carefully.
Exponential Backoff
Increase delay between retry attempts.
Jitter
Randomize retry timing so clients don't retry simultaneously.
Circuit Breaker
Temporarily stop sending traffic to an unhealthy dependency.
Bulkhead
Separate resource pools so one failing dependency cannot consume everything.
Load Shedding
Reject lower-value/excess work rather than letting the entire system collapse.
Major failure modes
	•	Cascading failure
	•	Retry storm
	•	Retry amplification
	•	Thundering herd
	•	Connection storm
	•	Slow dependency
	•	Resource exhaustion
Practice
Design a checkout API calling:
Inventory → Pricing → Payments → Recommendations → Shipping
Decide which dependencies are required.
For optional dependencies, ask:
Can I fail gracefully?
For required dependencies:
What timeout? What retry policy? Where is the retry performed? What happens when the dependency remains unavailable?
Recommended resources
Excellent
	•	Google SRE Book
	•	Google SRE Workbook
	•	AWS Builders' Library
Patterns
	•	Microsoft Azure Architecture Center:
	◦	Circuit Breaker
	◦	Retry
	◦	Bulkhead
	◦	Queue-Based Load Leveling

Week 11: Rate Limiting, Backpressure and Traffic Spikes
Now combine scalability and resilience.
Rate limiting algorithms
Learn:
	1.	Fixed Window
	2.	Sliding Window
	3.	Sliding Window Log
	4.	Token Bucket
	5.	Leaky Bucket
Understand the trade-offs.
Then ask:
Where does the counter live when there are 100 API servers?
Think about:
API Gateway → Redis/distributed state
Backpressure
Suppose:
Producer capacity/demand: 100K events/sec
Consumer capacity: 20K events/sec
A message queue helps absorb temporary bursts, but it doesn't remove a sustained capacity mismatch.
Study:
	•	queue depth
	•	consumer lag
	•	bounded queues
	•	throttling
	•	batching
	•	autoscaling consumers
	•	load shedding
Flash Crowd
Think about:
Concert tickets Product launches Major sports events Viral social content
Possible tools/patterns include:
	•	CDN
	•	caching
	•	queues
	•	waiting rooms
	•	rate limiting
	•	controlled admission
	•	autoscaling
	•	load shedding
Practice
Design:
Ticketmaster/BookMyShow-style concert launch
Include:
CDN → Load Balancer/API Gateway → Rate Limiter → Waiting Room → Booking Service → Reservation → Payment
Recommended resources
	•	System Design Primer: rate limiting
	•	ByteByteGo: rate limiter
	•	Redis documentation
	•	Cloudflare documentation on rate limiting concepts
	•	Google SRE material on overload

Week 12: Distributed Coordination + Final Designs
Finish with harder distributed-systems concepts.
Learn in this order
Leader Election ↓ Heartbeats ↓ Leases ↓ Distributed Locks ↓ Fencing Tokens ↓ Split Brain ↓ Quorum ↓ Consensus ↓ Raft
Important distinction
Don't stop at:
"Use a distributed lock."
Ask:
What happens if the client holding the lock pauses?
What happens if its lease expires?
What if it resumes and still believes it owns the resource?
That leads you toward understanding:
fencing tokens
This is the level of thinking that separates memorizing patterns from understanding distributed systems.
Recommended resources
	•	Designing Data-Intensive Applications: Consensus
	•	Raft paper: "In Search of an Understandable Consensus Algorithm"
	•	raft.github.io
	•	etcd documentation
	•	Apache ZooKeeper documentation

Final Practice Systems
During the last part of the program, design several systems end-to-end.
1. Twitter/X
Focus on:
	•	Celebrity Problem
	•	Fan-out
	•	Hot keys
	•	Caching
	•	Sharding
	•	Timeline generation
2. Ticketmaster/BookMyShow
Focus on:
	•	Flash crowd
	•	Rate limiting
	•	Waiting room
	•	Double booking
	•	Reservation
	•	Idempotency
	•	Payments
3. Payment System
Focus on:
	•	Idempotency
	•	Dual writes
	•	Transactional outbox
	•	Saga
	•	Ledger concepts
	•	Retries
	•	Reconciliation
4. WhatsApp/Messenger
Focus on:
	•	WebSockets/long-lived connections
	•	Connection management
	•	Message ordering
	•	Delivery state
	•	Offline users
	•	Multi-device considerations
	•	Message queues
5. Uber-like Ride Matching
Focus on:
	•	Geospatial partitioning
	•	Hot geographic regions
	•	Driver location updates
	•	Matching
	•	Eventual consistency
	•	High write throughput
6. YouTube/Video Platform
Focus on:
	•	Object storage
	•	CDN
	•	Viral content
	•	Upload processing
	•	Transcoding pipeline
	•	Metadata
	•	Caching

Your Failure-Mode Cheat Sheet
By the end, these associations should become almost automatic:
Celebrity Problem→ Hybrid fan-out
Hot Key→ Cache + replicate/split hot data
Hot Partition→ Better partitioning + adaptive strategies
Cache Stampede→ Request coalescing + stale data strategy + TTL jitter
Cache Avalanche→ TTL jitter/staggered expiration
Cache Penetration→ Negative caching/Bloom filter
Duplicate Request→ Idempotency
Double Booking→ Atomic conditional write/locking/constraints/reservation
Dual Write→ Transactional Outbox/CDC
Cross-service transaction→ Saga or an appropriate distributed transaction mechanism
Replica Lag→ Appropriate consistency/session read strategy
Poison Message→ Bounded retries + DLQ
Out-of-order Events→ Partitioning/sequence/version strategy
Retry Storm→ Exponential backoff + jitter
Cascading Failure→ Timeouts + circuit breaker + bulkhead + load shedding
Consumer Lag→ Scale processing + backpressure + capacity management
Split Brain→ Quorum/consensus/fencing
Viral Content→ CDN + caching
Traffic Spike→ Admission control + rate limiting + queues + autoscaling

Resource Priority
Don't try to read ten resources for every topic.
Use this hierarchy:
Level 1: Learn visually
ByteByteGo System Design 101
Use this to understand the idea quickly.
Level 2: Learn the architecture
System Design Primer
Use it to connect concepts into complete systems.
Level 3: Learn established cloud patterns
Microsoft Azure Architecture Center
Especially useful for:
	•	Retry
	•	Circuit Breaker
	•	Bulkhead
	•	Saga
	•	Queue-Based Load Leveling
	•	Competing Consumers
Level 4: Understand distributed systems deeply
Designing Data-Intensive Applicationsby Martin Kleppmann
Prioritize:
	•	Replication
	•	Partitioning
	•	Transactions
	•	Distributed Systems
	•	Consistency and Consensus
	•	Stream Processing
Level 5: Learn production reliability
Google SRE Book + SRE Workbook
Focus on:
	•	overload
	•	cascading failures
	•	monitoring
	•	availability
	•	incident response
	•	reliability
Level 6: Learn real production failure handling
AWS Builders' Library
Focus especially on material about:
	•	timeouts
	•	retries
	•	backoff
	•	jitter
	•	caching
	•	availability
	•	avoiding overload
Level 7: Read foundational material
After the concepts make sense, read selected papers:
	•	Amazon Dynamo
	•	Google Bigtable
	•	Google Spanner
	•	Raft
	•	Kafka
	•	MapReduce
Don't begin with research papers. They'll be much more useful after you understand the problem each paper is trying to solve.

Recommended Weekly Routine
Monday: Concept
Learn the basic architecture and terminology.
Example:
"What is caching?"
Tuesday: Failure
Study how that architecture breaks.
Example:
"What is a cache stampede?"
Wednesday: Solutions
Study multiple possible solutions and their trade-offs.
Example:
single-flight vs locking vs stale-while-revalidate.
Thursday: Debugging
Give yourself a production incident.
Example:
"Redis CPU is normal but database QPS suddenly increased 8x. What hypotheses would I investigate?"
Work from symptoms toward possible causes rather than immediately guessing a pattern.
Friday: Design
Apply everything.
Example:
"Design a product catalog that survives a viral product."
Then answer:
Requirements → APIs → data model → high-level architecture → scaling → bottlenecks → failure modes → solutions → trade-offs

The Target Skill
Don't memorize:
Problem X = Solution Y
Instead build this instinct:
Requirement→ architecture
Architecture→ bottlenecks
Bottleneck→ failure mode
Failure mode→ possible patterns
Pattern→ trade-offs
Trade-off→ choose based on requirements
For example:
100M followers → write amplification → Celebrity Problem → pure fan-out-on-write becomes expensive → consider fan-out-on-read → reads become more expensive → consider hybrid fan-out
Or:
Payment request times out → client retries → original request may actually have succeeded → duplicate payment risk → idempotency required
When you naturally reason through those chains, you're no longer just memorizing system-design answers. You're actually designing systems.


I want you to add a new System Design Learning section/tab to my existing website.
This should NOT be a simple collection of blog posts or definitions.
Build it as an interactive, structured learning platform that teaches system design from beginner level through practical distributed-system design.
The primary target audience is:
	•	first-year college students
	•	developers new to backend engineering
	•	software engineers preparing for system-design interviews
	•	engineers who understand code but have limited distributed-systems experience
The most important requirement is:
A first-year college student should be able to start from the first topic, understand WHY a problem exists, visually understand how it happens, see how engineers solve it, and then understand enough implementation detail to recognize or implement the pattern while working on real code.
Do not assume prior distributed-systems knowledge.

1. FIRST ANALYZE THE EXISTING WEBSITE
Before implementing anything, inspect the existing repository.
Understand:
	•	framework
	•	routing
	•	navigation
	•	design system
	•	typography
	•	theme
	•	dark/light mode
	•	reusable components
	•	code-block implementation
	•	state-management approach
	•	existing dependency choices
	•	responsive behavior
	•	folder structure
Do NOT unnecessarily rewrite the website.
Reuse the existing architecture and design conventions.
Add the feature as a natural extension of the current website.
Add a main navigation entry:
System Design
Suggested route:
/system-design
Individual lesson routes should be SEO-friendly, for example:
/system-design/caching/cache-stampede
/system-design/caching/hot-key
/system-design/messaging/idempotency
/system-design/reliability/circuit-breaker
Use the routing conventions already present in the project.

2. CORE LEARNING PHILOSOPHY
Do NOT teach system design as a dictionary.
Avoid lessons like:
"Cache stampede is when multiple clients request an expired cache key."
Instead teach through progressive discovery.
Every lesson should answer:
What are we trying to build?
↓
How would a beginner build it?
↓
What happens when traffic/concurrency/failures increase?
↓
What breaks?
↓
Why exactly does it break?
↓
What would the user observe?
↓
What would an engineer observe in production?
↓
What is the naive fix?
↓
Why might that fix still fail?
↓
What established patterns solve the problem?
↓
How does the improved architecture work?
↓
How could I implement the idea?
↓
How would I debug it if it breaks?
↓
What new problems does the solution introduce?
This progression should be consistent throughout the platform.

3. CONTENT ARCHITECTURE
Create the following hierarchy.
Module 0 — Prerequisites
Teach enough foundation that later chapters make sense.
Topics:
	•	What is a server?
	•	Client/server architecture
	•	HTTP request/response
	•	APIs
	•	Databases
	•	SQL vs NoSQL
	•	Database indexes
	•	Latency vs throughput
	•	CPU vs memory vs disk vs network
	•	Processes and threads
	•	Concurrency basics
	•	Vertical scaling
	•	Horizontal scaling
	•	Stateless vs stateful services
	•	Load balancers
	•	Reverse proxies
	•	DNS basics
	•	CDN basics
	•	Message queues
	•	Caching basics
	•	Replication basics
	•	Partitioning basics
	•	Availability
	•	Consistency
	•	Fault tolerance
	•	CAP theorem
Use ordinary analogies before technical explanations.

Module 1 — Caching
Start with:
What is caching?
Explain:
Application → Database
versus:
Application → Cache → Database
Then explain:
	•	cache hit
	•	cache miss
	•	TTL
	•	eviction
	•	cache invalidation
	•	cache-aside
	•	read-through
	•	write-through
	•	write-behind/write-back
	•	LRU
	•	LFU
Then introduce failure modes.
Cache Stampede
Teach:
popular key expires
↓
many requests arrive
↓
all miss cache
↓
all query database
↓
database becomes overloaded
Solutions to discuss:
	•	request coalescing
	•	single-flight
	•	locking
	•	stale-while-revalidate
	•	proactive refresh
	•	TTL jitter where relevant
Cache Avalanche
Teach:
many cache entries expire around the same time
↓
large database traffic spike
Discuss:
	•	randomized TTL
	•	staggered expiration
	•	warming
Cache Penetration
Teach repeated requests for nonexistent data.
Discuss:
	•	negative caching
	•	Bloom filters
Hot Key Problem
Teach:
one cache key receives disproportionate traffic.
Discuss:
	•	replication
	•	local caching
	•	request coalescing
	•	key splitting where appropriate
For every caching lesson show before/after architecture.

Module 2 — Partitioning and Sharding
Teach:
	•	why databases are partitioned
	•	horizontal partitioning
	•	vertical partitioning
	•	hash partitioning
	•	range partitioning
	•	directory-based approaches
	•	sharding
	•	consistent hashing
	•	hash rings
	•	virtual nodes
	•	rebalancing
	•	replication factor
Failure modes:
	•	Hot Partition
	•	uneven shard distribution
	•	bad partition key
	•	cross-shard queries
	•	cross-shard transactions
	•	resharding
	•	rebalancing
Explain why a simplistic approach such as:
hash(key) % numberOfServers
can become problematic when the server count changes.
Then introduce consistent hashing visually.

Module 3 — News Feeds and Celebrity Problem
Build this as a highly visual chapter.
Start with a small social network.
User posts:
↓
find followers
↓
put post into follower feeds
Explain:
Fan-out on Write
Then gradually increase scale.
Example progression:
100 followers
↓
10,000 followers
↓
1,000,000 followers
↓
tens of millions of followers
Ask:
"What changes when one user has an enormous number of followers?"
Introduce:
Celebrity Problem
Explain why a strategy that works well for ordinary accounts can become expensive for extremely high-fanout accounts.
Teach:
	•	push model
	•	pull model
	•	fan-out on write
	•	fan-out on read
	•	hybrid fan-out
	•	feed cache
	•	feed generation
	•	queues/workers
	•	pagination
	•	deleted content considerations
	•	blocked/private-user considerations
	•	eventual consistency
Finish with a complete Twitter/X-style feed design exercise.

Module 4 — Concurrency Problems
Teach concurrency visually before introducing database terminology.
Start with:
Inventory = 1
User A reads inventory = 1.
User B reads inventory = 1.
User A purchases.
User B purchases.
Now two products were sold when only one existed.
Introduce:
	•	race condition
	•	lost update
	•	atomic operations
	•	compare-and-swap
	•	optimistic concurrency control
	•	pessimistic locking
	•	row-level locking
	•	unique constraints
	•	database transactions
Then create a complete:
Double Booking Problem
Use examples such as:
	•	concert ticket
	•	airline seat
	•	hotel room
	•	appointment slot
Teach possible approaches:
	•	atomic conditional update
	•	optimistic locking
	•	pessimistic locking
	•	unique constraint
	•	reservation/hold
	•	expiring lease
	•	idempotency
Explain the trade-offs instead of presenting one universal solution.

Module 5 — Replication and Consistency
Teach:
	•	leader/follower
	•	synchronous replication
	•	asynchronous replication
	•	multi-leader concepts
	•	leaderless concepts
	•	strong consistency
	•	eventual consistency
	•	read-after-write consistency
	•	monotonic reads
	•	quorum concepts
Then demonstrate:
Replica Lag
User:
WRITE → Leader
Immediately:
READ → Replica
Replica has not caught up yet.
The user sees old information.
Explain strategies such as:
	•	read from leader when required
	•	session/sticky read strategies
	•	appropriate consistency guarantees
	•	version-aware approaches
Do not present consistency as simply "strong is good, eventual is bad."
Explain latency, availability and operational trade-offs.

Module 6 — Distributed Transactions
Start with an order system.
Step 1:
Save Order to Database ✅
Step 2:
Publish OrderCreated Event ❌
Now the database and messaging system disagree.
Introduce:
Dual Write Problem
Then explain:
Transactional Outbox
Visually show:
Application
↓
Database transaction
↙️              ↘️
Order       Outbox record
↓
Outbox/CDC relay
↓
Message broker
↓
Consumers
Teach:
	•	transactional outbox
	•	Change Data Capture
	•	idempotent consumers
	•	deduplication
	•	delivery semantics
Explain what guarantees each mechanism does and does not provide.

Module 7 — Saga Pattern
Use a realistic workflow:
Create Order
↓
Reserve Inventory
↓
Charge Payment
↓
Arrange Shipping
↓
Send Notification
Then introduce failure:
Inventory succeeded.
Payment failed.
Ask:
"What should happen to inventory?"
Introduce compensating actions.
Teach:
	•	Saga Pattern
	•	orchestration
	•	choreography
	•	compensating transactions
	•	eventual consistency
	•	workflow state
	•	idempotent compensation
Compare conceptually:
Saga
versus
two-phase commit
Explain trade-offs and appropriate use cases.

Module 8 — Messaging Systems
First teach:
Producer
↓
Topic/Queue
↓
Consumer
Explain:
	•	producers
	•	consumers
	•	topics
	•	queues
	•	partitions
	•	offsets
	•	acknowledgements
	•	consumer groups
	•	delivery semantics
Then cover failure modes individually.
Duplicate Message
Teach:
retries
↓
same message processed again
↓
duplicate side effect
Solution patterns:
	•	idempotency
	•	deduplication
	•	idempotent consumer
Out-of-Order Events
Teach:
Expected:
A → B → C
Observed:
A → C → B
Discuss:
	•	partition ordering
	•	entity keys
	•	sequence numbers
	•	versions
	•	buffering where appropriate
Poison Message
Teach:
message repeatedly fails
↓
retry
↓
retry
↓
retry
Discuss:
	•	bounded retries
	•	retry queues
	•	Dead Letter Queue
Consumer Lag
Producer faster than consumer.
Discuss:
	•	partitions
	•	consumer scaling
	•	batching
	•	backpressure
	•	monitoring

Module 9 — Reliability and Cascading Failures
Build an architecture:
Frontend
↓
Service A
↓
Service B
↓
Service C
↓
Database
Make database latency increase.
Visually demonstrate:
database slows
↓
Service C waits
↓
C's workers/connections fill
↓
B waits
↓
B's resources fill
↓
A waits
↓
system-wide degradation
Introduce:
Cascading Failure
Then teach this family together:
	•	timeout
	•	retry
	•	exponential backoff
	•	jitter
	•	circuit breaker
	•	bulkhead
	•	load shedding
	•	graceful degradation
	•	health checks
Additional failure modes:
	•	Retry Storm
	•	Retry Amplification
	•	Thundering Herd
	•	Connection Storm
	•	Resource Exhaustion
	•	Slow Dependency
	•	Partial Failure
	•	Gray Failure
For Circuit Breaker, visualize states:
CLOSED
↓
failure threshold reached
↓
OPEN
↓
cooldown/probe
↓
HALF-OPEN
↓
success → CLOSED
or
failure → OPEN

Module 10 — Backpressure and Traffic Management
Teach:
Producer = high event rate
Consumer = lower sustainable event rate
Show the queue growing over time conceptually.
Explain that:
"Adding a queue does not create processing capacity."
Teach:
	•	backpressure
	•	bounded queues
	•	queue depth
	•	consumer lag
	•	throttling
	•	batching
	•	consumer scaling
	•	load shedding
	•	admission control
Then teach:
Flash Crowd
Use examples such as:
	•	concert tickets
	•	product launch
	•	viral social post
Possible techniques:
	•	CDN
	•	caches
	•	waiting rooms
	•	queues
	•	rate limiting
	•	autoscaling
	•	load shedding
	•	admission control

Module 11 — Rate Limiting
Explain using a simple API.
Then teach and visually compare:
	•	Fixed Window
	•	Sliding Window
	•	Sliding Window Log
	•	Token Bucket
	•	Leaky Bucket
For each show:
	•	intuition
	•	algorithm
	•	request timeline
	•	advantages
	•	disadvantages
	•	implementation considerations
	•	distributed considerations
Then ask:
"What happens when I have 100 API servers?"
Introduce the problem of shared/distributed rate-limit state.

Module 12 — Distributed Coordination
This should be labeled ADVANCED.
Teach in this order:
Leader Election
↓
Heartbeats
↓
Leases
↓
Distributed Locks
↓
Fencing Tokens
↓
Split Brain
↓
Quorum
↓
Consensus
↓
Raft
Use animations or step-through diagrams where useful.
Be especially careful with distributed locks.
Explain:
Client A obtains lock.
↓
Client A pauses.
↓
Lease expires.
↓
Client B obtains lock.
↓
Client A resumes.
Now both may believe they can act.
Then introduce fencing tokens conceptually.

Module 13 — CDN, Media and Viral Content
Teach:
Browser
↓
CDN Edge
↓
Origin
Cover:
	•	edge caching
	•	cache hit/miss
	•	cache hierarchy
	•	origin shielding conceptually
	•	object storage
	•	large objects
	•	video delivery fundamentals
	•	multipart/resumable uploads conceptually
	•	asynchronous media processing
	•	transcoding pipelines
	•	viral-content traffic
Create a simplified YouTube-style architecture exercise.

4. REAL SYSTEM DESIGN CASE STUDIES
Add a Case Studies section.
Case studies:
URL Shortener
Focus:
	•	IDs
	•	database
	•	caching
	•	redirects
	•	scaling
Twitter/X-style Feed
Focus:
	•	Celebrity Problem
	•	Fan-out
	•	Hot Keys
	•	Caching
	•	Sharding
Ticketmaster/BookMyShow-style Booking
Focus:
	•	Flash Crowd
	•	Waiting Room
	•	Rate Limiting
	•	Double Booking
	•	Reservations
	•	Payments
	•	Idempotency
Payment System
Focus:
	•	idempotency
	•	duplicate requests
	•	dual writes
	•	transactional outbox
	•	Saga
	•	retries
	•	reconciliation
	•	ledger concepts
Messaging Application
Focus:
	•	long-lived connections
	•	message ordering
	•	delivery status
	•	offline users
	•	multiple devices
	•	queues
Uber-like Ride Matching
Focus:
	•	geospatial partitioning
	•	location updates
	•	hot geographic regions
	•	matching
	•	high write throughput
YouTube-style Platform
Focus:
	•	object storage
	•	CDN
	•	viral content
	•	uploads
	•	processing pipeline
	•	transcoding
Notification System
Focus:
	•	asynchronous processing
	•	retries
	•	idempotency
	•	rate limiting
	•	provider failures
	•	DLQs
Every case study should reference the lessons that explain its underlying patterns.

5. EVERY LESSON MUST FOLLOW THE SAME STRUCTURE
Create a reusable lesson template.
1. Beginner explanation
Explain the concept using plain English.
Avoid jargon initially.
If jargon is necessary, define it immediately.
2. Real-world analogy
Use an analogy students understand.
Examples:
cache → keeping frequently used books on your desk
queue → line at a ticket counter
rate limiter → security allowing only a certain number of visitors through
load balancer → receptionist distributing customers across available employees
Use analogies only to introduce concepts.
Always transition to the technical reality afterward.
3. The architecture before the problem
Show the simple architecture first.
4. What problem appears?
Introduce one new constraint.
Examples:
Traffic increases 100×.
Server fails.
Cache expires.
Two requests execute simultaneously.
Network becomes slow.
Consumer crashes.
Celebrity publishes a post.
5. Failure flow
Provide an interactive/visual flow showing exactly how the failure propagates.
6. Why the naive solution fails
This is mandatory.
Students should understand why obvious approaches fail.
7. Solution
Explain the established design pattern.
8. Improved architecture
Show before and after.
9. Implementation
Provide small practical examples.
Use the language conventions already used by the website where possible.
When useful, provide pseudocode before production-language examples.
Code should be short enough to understand.
Do not hide important distributed-systems assumptions behind helper functions.
10. Production considerations
Discuss:
	•	latency
	•	throughput
	•	availability
	•	consistency
	•	memory
	•	storage
	•	network usage
	•	operational complexity
Only discuss dimensions relevant to that topic.
11. Trade-offs
Every solution introduces costs.
Explicitly explain them.
12. How it fails anyway
Add a section:
"What can still go wrong?"
Example:
After introducing retries:
	•	Retry Storm
	•	Retry Amplification
After introducing distributed locks:
	•	stale lock holder
	•	expired lease
	•	fencing issue
13. Debugging
Add:
"How would I debug this in production?"
Discuss relevant signals, such as:
	•	logs
	•	metrics
	•	traces
	•	latency
	•	error rate
	•	saturation
	•	queue depth
	•	consumer lag
	•	cache hit ratio
	•	DB connection usage
	•	replication lag
Do not invent universal alert thresholds.
Explain that appropriate thresholds depend on the application's SLOs and capacity envelope.
14. Interview perspective
Add:
"How does this appear in a system-design interview?"
Give example interviewer prompts.
15. Common mistakes
Show typical beginner mistakes.
16. Quick recap
Use:
Problem → Cause → Pattern → Trade-off
17. Quiz
Add 3–5 questions.
Include scenario-based questions, not only definition recall.
18. Practice challenge
Give students a small design or implementation challenge.
19. Next lesson
Explain WHY the next lesson logically follows.

6. VISUAL LEARNING
Visuals are mandatory for concepts that benefit from them.
Do NOT create diagrams purely as decoration.
Visuals should explain state, data movement, concurrency or failure propagation.
Use whichever diagram/visual library is already present in the repository where possible.
Create diagrams for:
	•	client/server
	•	load balancing
	•	cache hit/miss
	•	cache stampede
	•	cache avalanche
	•	hot key
	•	consistent hashing
	•	hot partition
	•	fan-out on write
	•	fan-out on read
	•	Celebrity Problem
	•	race condition
	•	double booking
	•	replication
	•	replica lag
	•	dual write failure
	•	transactional outbox
	•	Saga
	•	message processing
	•	duplicate messages
	•	out-of-order events
	•	DLQ
	•	consumer lag
	•	cascading failure
	•	circuit breaker
	•	retry storm
	•	backpressure
	•	rate limiting
	•	leader election
	•	lease expiry
	•	fencing tokens
	•	split brain
	•	CDN
	•	complete case-study architectures
Where useful, make diagrams interactive.
Examples:
"Send request"
"Expire cache"
"Simulate 100 requests"
"Database becomes slow"
"Retry"
"Consumer crashes"
"Celebrity publishes"
"Add server"
"Failure occurs"
Allow users to step through a sequence rather than showing everything simultaneously.

7. BEFORE / FAILURE / AFTER VISUALIZATION
For important patterns provide three views:
Normal
System working normally.
Failure
Highlight the bottleneck or incorrect behavior.
Improved
Show how the pattern changes the flow.
Use consistent visual semantics throughout the platform.
For example:
Blue/normal theme: normal request path
Amber/warning: slow or overloaded component
Red/error: failure
Green/success: successful mitigation
Do not rely exclusively on color because of accessibility requirements.
Use labels/icons/patterns as well.

8. CODE EXAMPLES
Students must be able to connect architecture with code.
Provide concise implementation examples where appropriate.
Examples should include topics such as:
Cache-aside
Pseudo-flow:
read cache
↓
cache miss
↓
read DB
↓
write cache
↓
return
Idempotency
Explain conceptually:
request
↓
idempotency key lookup
↓
already processed?
yes → return previous result
no → safely execute
↓
store result
Optimistic locking
Explain version-based conditional updates.
Transactional Outbox
Show the business-data write and outbox write occurring in one database transaction.
Retry with Exponential Backoff + Jitter
Explain why jitter matters.
Circuit Breaker
Explain CLOSED / OPEN / HALF-OPEN behavior.
Rate Limiter
Provide simple implementations for selected algorithms.
Code examples should emphasize the pattern.
Do not create enormous production frameworks merely to demonstrate one concept.
Where relevant clearly label:
Educational example
versus
Production considerations

9. AN INTERACTIVE "WHAT WOULD YOU DO?" MODE
Add scenario cards throughout the course.
Example:
"Your database suddenly receives 20× its usual traffic immediately after a popular cache key expires.
What should you investigate?"
Possible answers:
A. Increase database size immediately
B. Look for cache stampede behavior
C. Remove the cache
D. Disable indexes
After answering, explain WHY.
Another:
"Your payment API timed out, but you don't know whether the payment succeeded.
The client wants to retry.
What design property is important?"
Answer:
Idempotency.
Build many scenario-based questions like this.

10. FAILURE-MODE EXPLORER
Create a dedicated page:
Failure Mode Explorer
Allow students to browse by visible symptom.
Examples:
Symptom: Database traffic suddenly increases
Possible areas to investigate:
	•	cache stampede
	•	cache avalanche
	•	cache outage
	•	hot key
	•	retry storm
	•	unexpected traffic
Symptom: User writes data and then sees an old value
Investigate:
	•	replica lag
	•	eventual consistency
	•	read routing
Symptom: Payment occurred twice
Investigate:
	•	missing idempotency
	•	duplicate message/request processing
	•	retry behavior
Symptom: One database shard is overloaded
Investigate:
	•	hot partition
	•	bad partition key
	•	skewed workload
Symptom: Entire platform becomes unhealthy when one dependency slows
Investigate:
	•	cascading failure
	•	missing/poor timeout boundaries
	•	retry amplification
	•	resource exhaustion
	•	lack of isolation
This page should teach students to think like engineers debugging systems rather than people memorizing vocabulary.

11. PATTERN RELATIONSHIP MAP
Create a visual page showing relationships.
Example conceptual chains:
Cache Expiration
→ Cache Stampede
→ Database Overload
→ Increased Latency
→ Retries
→ Retry Storm
→ Cascading Failure
Another:
Large Follower Count
→ Write Amplification
→ Celebrity Problem
→ Hybrid Fan-out
Another:
Network Timeout
→ Client Retry
→ Duplicate Request
→ Duplicate Payment
→ Idempotency
Another:
Distributed Workflow
→ Partial Failure
→ Inconsistent State
→ Saga / Compensation
Allow clicking a node to navigate to its lesson.

12. SYSTEM DESIGN DECISION TOOL
Add an educational decision explorer.
Example:
Question:
"Is the operation read-heavy?"
If yes:
"Would caching help?"
Then:
"Can stale data be tolerated?"
Then discuss appropriate approaches.
Another:
"Does an operation span several independently deployed services?"
Then:
"Must every change appear atomic?"
Use the answers to point students toward relevant lessons.
IMPORTANT:
Do not present this as an absolute architecture generator.
System design depends on requirements and trade-offs.
The tool should explain the reasoning behind recommendations.

13. PROGRESSIVE DISCLOSURE
Do not dump advanced material on beginners.
Each lesson should have layers:
Beginner
Plain-English mental model.
Engineer
Architecture and implementation.
Deep Dive
Distributed-systems implications and trade-offs.
Allow users to expand deeper sections.

14. GLOSSARY
Create a searchable glossary.
Include terms such as:
	•	availability
	•	backpressure
	•	cache
	•	cache hit
	•	cache miss
	•	CDC
	•	consistency
	•	consumer
	•	consumer group
	•	dead-letter queue
	•	eventual consistency
	•	fan-out
	•	fencing token
	•	heartbeat
	•	hot key
	•	hot partition
	•	idempotency
	•	jitter
	•	latency
	•	lease
	•	load shedding
	•	partition
	•	quorum
	•	replication
	•	retry
	•	Saga
	•	shard
	•	strong consistency
	•	throughput
	•	TTL
	•	write amplification
Every term should include:
	•	one-sentence definition
	•	simple example
	•	link to the main lesson

15. CROSS-LINK CONCEPTS AGGRESSIVELY
Lessons should feel like a connected knowledge graph.
For example:
Cache Stampede
Related:
→ Thundering Herd → Hot Key → Database Overload → Cascading Failure
Dual Write Problem
Related:
→ Transactional Outbox → CDC → Idempotent Consumer → Saga
Celebrity Problem
Related:
→ Fan-out → Hot Key → Sharding → Caching → Queues
Students should understand how concepts connect.

16. "WHEN NOT TO USE THIS" SECTION
For major patterns add:
When NOT to use this
For example:
Do not teach students to add Kafka, Redis, Kubernetes, distributed locks or multiple databases simply because they are popular.
Explicitly explain unnecessary complexity.
Teach this principle repeatedly:
Start with the simplest architecture that satisfies the requirements, then introduce complexity when a concrete bottleneck or requirement justifies it.

17. OBSERVABILITY AND DEBUGGING
Create a common debugging framework used throughout the course.
Teach students to investigate:
Traffic
	•	requests per second
	•	message production rate
Errors
	•	error rate
	•	timeout rate
	•	retry rate
Latency
	•	average is not enough
	•	introduce percentile thinking such as p50/p95/p99 conceptually
Saturation
	•	CPU
	•	memory
	•	worker/thread pools
	•	connection pools
Databases
	•	query latency
	•	slow queries
	•	connection usage
	•	replication lag
Cache
	•	hit ratio
	•	miss ratio
	•	eviction behavior
	•	hot keys
Messaging
	•	queue depth
	•	consumer lag
	•	processing rate
	•	retry/DLQ activity
Dependencies
	•	downstream latency
	•	downstream errors
	•	circuit breaker state where applicable
Teach debugging as:
Symptom
↓
Evidence
↓
Hypothesis
↓
Validate
↓
Identify bottleneck
↓
Mitigate
↓
Find root cause
↓
Prevent recurrence

18. USER EXPERIENCE
Desktop layout:
Left sidebar: course navigation
Center: lesson content
Right sidebar:
	•	On this page
	•	prerequisites
	•	related concepts
Mobile:
Use collapsible navigation/drawers.
Top lesson header should contain:
Topic
Difficulty: Beginner / Intermediate / Advanced
Estimated reading size or lesson scope if this can be derived reliably from the content.
Prerequisites
Related topics
Progress indicator
Previous lesson
Next lesson

19. COURSE HOME PAGE
The /system-design page should immediately answer:
"What should I learn next?"
Create sections such as:
Start Here
For absolute beginners.
Fundamentals
Core architecture concepts.
Failure Modes
Cache Stampede, Hot Key, Dual Write, etc.
Reliability
Retries, Circuit Breakers, Bulkheads, etc.
Distributed Systems
Replication, Consensus, Transactions, etc.
Case Studies
Twitter/X, Ticketmaster/BookMyShow-style booking, Payments, Messaging, Uber-like matching, Video platforms.
Practice
Scenarios and design exercises.

20. GLOBAL SEARCH
Allow searching concepts such as:
"database overloaded"
"duplicate payment"
"celebrity"
"cache"
"retry"
"consumer lag"
Results should distinguish:
	•	lesson
	•	failure mode
	•	pattern
	•	case study
	•	glossary term

21. LEARNING PROGRESS
If the website already has authentication/storage infrastructure, integrate with it appropriately.
Otherwise prefer a lightweight approach consistent with the current codebase before introducing backend infrastructure solely for progress tracking.
Useful progress capabilities:
	•	completed lessons
	•	current module
	•	quiz progress
	•	bookmarked lessons
	•	recently viewed lessons
Do not make progress tracking a prerequisite for accessing educational content.

22. ACCESSIBILITY
Ensure:
	•	keyboard navigation
	•	semantic HTML
	•	accessible controls
	•	proper heading hierarchy
	•	readable contrast
	•	focus indicators
	•	useful ARIA labels where necessary
	•	diagrams understandable without color alone
	•	responsive layouts
Visualizations must remain understandable on small screens.

23. QUALITY RULES FOR CONTENT
Do NOT produce shallow AI-style filler.
Avoid:
"Scalability is very important in modern systems."
Instead explain concretely.
Example:
"If one application server can sustainably process X requests under a measured workload, traffic beyond that capacity requires either making that server more capable, reducing work per request, adding more servers, or controlling incoming load."
Use concrete scenarios, while clearly identifying numbers as examples rather than universal thresholds.
Always distinguish:
FACT
from
EXAMPLE
from
DESIGN CHOICE.
Never imply that one architecture is universally correct.

24. RESOURCES AND FURTHER READING
Add "Further Reading" to lessons where relevant.
Prefer authoritative or well-known resources such as:
	•	official database documentation
	•	Redis documentation
	•	Apache Kafka documentation
	•	RabbitMQ documentation
	•	PostgreSQL documentation
	•	Microsoft Azure Architecture Center
	•	AWS Builders' Library
	•	Google SRE material
	•	System Design Primer
	•	ByteByteGo System Design 101
	•	Designing Data-Intensive Applications
	•	relevant foundational papers such as Dynamo, Raft, Bigtable, Spanner, Kafka and MapReduce
Do not fabricate hyperlinks or citations.
Only include resources whose URLs are known/verified in the project content process.
Separate:
Beginner reading
from
Deep dive

25. PRACTICAL LABS
Add a "Try It" or "Lab" section for suitable topics.
Possible labs:
Lab: Cache Stampede
Build a small endpoint with:
API → cache → database/mock database
Then simulate concurrent cache misses.
Students should observe the difference after request coalescing.
Lab: Race Condition
Create a shared counter or inventory endpoint.
Show incorrect behavior under concurrent requests.
Then fix it.
Lab: Idempotency
Implement a POST endpoint accepting an idempotency key.
Send the same logical request repeatedly.
Observe that only one side effect occurs.
Lab: Rate Limiter
Implement Token Bucket or Fixed Window.
Lab: Retry Behavior
Compare:
immediate retry
versus
exponential backoff
versus
exponential backoff with jitter
Lab: Transactional Outbox
Create:
orders table
+
outbox table
Perform both writes in one database transaction.
Then build a small relay process.
Labs should provide:
Goal
Prerequisites
Starter code where appropriate
Implementation steps
Expected behavior
Failure experiment
Debugging hints
Final explanation
Do not require costly cloud infrastructure for beginner labs where local simulation is sufficient.

26. MISCONCEPTIONS
Add a "Common misconception" box to lessons.
Examples:
Caching
Misconception:
"Adding Redis automatically makes an application scalable."
Explain why this is false.
Queues
Misconception:
"A queue solves overload."
Explain that queues absorb temporary differences but sustained producer > consumer capacity causes backlog growth.
Retries
Misconception:
"Retries always improve reliability."
Explain how retries can worsen outages.
Distributed Locking
Misconception:
"If I obtained a distributed lock, nobody else can ever perform conflicting work."
Explain leases and stale holders.
Eventual Consistency
Misconception:
"Eventual consistency means data is randomly wrong."
Explain more carefully.

27. CORE MENTAL MODEL
Repeatedly reinforce this framework:
Requirement
↓
Simple Architecture
↓
Scale / Failure / Concurrency Constraint
↓
Bottleneck
↓
Failure Mode
↓
Candidate Patterns
↓
Trade-offs
↓
Chosen Design
↓
Observability
↓
New Failure Modes
This should become the student's default system-design thought process.

28. COURSE CAPSTONE
Create a final capstone:
Design an E-Commerce Platform
Requirements should gradually appear instead of all at once.
Stage 1:
Basic product catalog.
Stage 2:
More users.
Introduce caching.
Stage 3:
Viral product.
Introduce Hot Key considerations.
Stage 4:
Huge dataset.
Introduce partitioning.
Stage 5:
Limited inventory.
Introduce concurrency and overselling.
Stage 6:
Payments.
Introduce idempotency.
Stage 7:
Order DB + event publication.
Introduce Dual Write Problem.
Stage 8:
Inventory + Payment + Shipping.
Introduce Saga.
Stage 9:
Large traffic spike.
Introduce rate limiting/admission control.
Stage 10:
Downstream payment provider becomes slow.
Introduce timeout/circuit breaker/bulkhead/retry decisions.
Stage 11:
Notification processing falls behind.
Introduce backpressure and consumer lag.
The student should end with one architecture that evolved naturally because requirements changed.
This is extremely important.
I want students to understand:
Complex architectures should emerge from requirements and failure modes, not from drawing lots of boxes at the beginning.

29. IMPLEMENTATION QUALITY
Use the existing project's technology stack.
Requirements:
	•	reusable components
	•	reusable LessonLayout
	•	reusable Diagram/Visualization components
	•	reusable Quiz component
	•	reusable Scenario component
	•	reusable CodeExample component
	•	reusable Tradeoff component
	•	reusable Debugging section
	•	reusable RelatedTopics component
	•	reusable glossary definitions
	•	reusable progress/navigation components
Keep educational content separated from presentation logic where practical.
Do not hardcode the same layout separately into every lesson.
Design the data/content model so additional lessons can be added later without duplicating application logic.

30. CONTENT DATA MODEL
Create an extensible lesson model conceptually similar to:
lesson:
	•	id
	•	slug
	•	title
	•	summary
	•	difficulty
	•	prerequisites
	•	module
	•	learning objectives
	•	beginnerExplanation
	•	analogy
	•	initialArchitecture
	•	failureScenario
	•	failureVisualization
	•	whyItHappens
	•	naiveSolution
	•	whyNaiveSolutionFails
	•	solutions
	•	improvedArchitecture
	•	implementation
	•	productionConsiderations
	•	tradeoffs
	•	debugging
	•	commonMistakes
	•	misconceptions
	•	interviewQuestions
	•	quiz
	•	practiceChallenge
	•	relatedTopics
	•	nextLesson
	•	furtherReading
Adapt this model to the existing project's language/framework rather than forcing a specific technology.

31. IMPORTANT PRODUCT REQUIREMENT
This website should NOT feel like:
Wikipedia
or
a textbook dumped onto a page.
It should feel like:
interactive engineering lessons + visual debugging + practical implementation + system-design playground.
The student should repeatedly:
Read
↓
Predict
↓
Interact
↓
Observe Failure
↓
Understand Cause
↓
Apply Pattern
↓
Read Code
↓
Debug
↓
Answer Scenario
↓
Move to the Related Problem

32. DEFINITION OF DONE FOR EACH LESSON
A lesson is NOT complete merely because explanatory text exists.
Every major lesson should contain, where applicable:
	•	beginner mental model
	•	terminology
	•	initial architecture
	•	visual diagram
	•	failure scenario
	•	step-by-step failure explanation
	•	naive solution
	•	why naive approach fails
	•	established solution/pattern
	•	improved architecture
	•	practical code/pseudocode
	•	real engineering considerations
	•	trade-offs
	•	failure-after-the-fix discussion
	•	debugging guidance
	•	production signals
	•	common mistakes
	•	misconception
	•	interview perspective
	•	quiz
	•	practice exercise
	•	previous/next lesson
	•	related topics
	•	further reading
If a section isn't relevant to a particular topic, omit it rather than adding filler.

33. DEVELOPMENT PROCESS
Do not attempt to create dozens of shallow pages in one giant implementation.
Follow this implementation order:
Step 1 — Inspect
Analyze existing application architecture and identify reusable components and constraints.
Step 2 — Foundation
Implement:
	•	navigation
	•	/system-design
	•	module navigation
	•	lesson layout
	•	content model
	•	responsive design
	•	dark/light integration
	•	progress UI foundation
	•	glossary foundation
Step 3 — Build one GOLD-STANDARD lesson
Use:
Cache Stampede
This lesson should demonstrate the complete desired experience:
	•	beginner explanation
	•	visual architecture
	•	interactive failure simulation
	•	naive solution
	•	correct solution families
	•	before/failure/after comparison
	•	implementation example
	•	debugging
	•	observability
	•	trade-offs
	•	quiz
	•	lab
	•	related concepts
Do not proceed with dozens of lessons until this lesson represents the required teaching quality.
Step 4 — Reuse the architecture
After the lesson system is stable, implement other topics through the reusable model/components.
Step 5 — Failure Mode Explorer
Build symptom-driven discovery.
Step 6 — Relationship Map
Connect related patterns.
Step 7 — Case Studies
Build complete designs from already-taught concepts.
Step 8 — Capstone
Add the evolving e-commerce architecture.
Step 9 — Audit
Check:
	•	factual correctness
	•	progression
	•	broken navigation
	•	accessibility
	•	mobile behavior
	•	theme compatibility
	•	visualization readability
	•	code correctness
	•	duplicate explanations
	•	missing prerequisite links

34. MOST IMPORTANT CONTENT RULE
Whenever explaining a system-design pattern, NEVER jump directly from:
Problem → Solution.
Always try to teach:
Problem
↓
Why it happens
↓
What the system looks like while it happens
↓
What the user experiences
↓
What engineers observe
↓
Why the obvious fix may fail
↓
Candidate solution
↓
How the solution changes data/control flow
↓
Implementation idea
↓
Trade-offs
↓
How the solution itself can fail
↓
How to debug it
↓
When NOT to use it
This is the central teaching philosophy of the entire feature.

FINAL PRODUCT GOAL
When a student finishes this course, they should not merely memorize:
"Cache Stampede → locking"
"Duplicate Request → idempotency"
"Dual Write → outbox"
"Celebrity Problem → hybrid fan-out"
"Retry Storm → backoff + jitter"
Instead, they should be capable of reasoning:
"We introduced this architecture because of requirement X.
At higher scale, bottleneck Y appears.
That creates failure mode Z.
Pattern A could mitigate Z, but introduces trade-offs B and C.
We'll monitor signals D and E to determine whether the design is functioning correctly."
That engineering reasoning is the primary objective of the System Design section.
Start by inspecting the existing repository and implementing the foundation plus the Cache Stampede gold-standard lesson. Maintain the existing site's visual language and engineering conventions rather than creating an unrelated mini-site.

System Design Learning Hub
Topic-wise Course Structure & Navigation Specification
The course should follow this overall learning path:
Foundations → Scaling → Caching → Data Distribution → Concurrency → Consistency → Messaging → Distributed Transactions → Reliability → Traffic Management → Coordination → Large-Scale Systems → Case Studies → Capstone
Do not allow the course to feel like unrelated articles.
Every module should prepare the learner for the next module.

COURSE NAVIGATION
Main navigation:
System Design ├── Learn ├── Failure Modes ├── Patterns ├── Case Studies ├── Labs ├── Practice ├── Glossary └── Progress

LEARN PAGE
Route:
/system-design/learn
The Learn page should contain the primary structured curriculum.
Display three learning tracks:
Beginner
"I am new to System Design"
Interview Preparation
"I know backend development and want System Design interview preparation"
Production Engineering
"I want to understand failures, debugging and distributed systems"
The complete curriculum described below should power all three tracks.
Tracks should change recommended ordering/emphasis rather than duplicating content.

LEVEL 0 — START HERE
Route:
/system-design/learn/start
Label:
Absolute Beginner
Goal:
Give a first-year college student enough background to understand everything that follows.

0.1 How the Internet Works
Topics:
	•	Client and server
	•	Request and response
	•	IP address
	•	DNS
	•	TCP basics
	•	HTTP/HTTPS basics
	•	Ports
	•	Browser → Server flow
Example:
Student enters:
example.com
Explain conceptually:
Domain → DNS lookup → Server → HTTP request → Response → Browser

0.2 What Is a Server?
Teach:
	•	Server as software vs machine
	•	Application server
	•	Database server
	•	Web server
	•	Server resources
Introduce:
CPU
Memory
Disk
Network
Then explain why these become bottlenecks.

0.3 APIs
Teach:
	•	API
	•	Endpoint
	•	GET
	•	POST
	•	PUT/PATCH
	•	DELETE
	•	Request body
	•	Response
	•	Status codes
	•	REST basics
Use a simple:
GET /products/123
example throughout.

0.4 Database Fundamentals
Teach:
	•	table
	•	row
	•	column
	•	primary key
	•	foreign key
	•	query
	•	index
	•	transaction
Then:
SQL vs NoSQL at a beginner level.
Do NOT reduce this to:
"SQL scales vertically and NoSQL scales horizontally."
Explain that database selection depends upon data model, access patterns, consistency requirements and operational constraints.

0.5 Latency vs Throughput
Teach the difference visually.
Latency:
"How long does ONE request take?"
Throughput:
"How much work can the system process over time?"
Show why improving one does not automatically improve the other.

LEVEL 1 — SCALING FUNDAMENTALS
Route:
/system-design/learn/scaling
Difficulty:
Beginner

1.1 One Server Architecture
Start with:
User → Application Server → Database
This becomes the baseline architecture used throughout the course.

1.2 Vertical Scaling
Teach:
small machine → bigger machine
Discuss advantages and limitations.

1.3 Horizontal Scaling
Teach:
1 server
↓
multiple servers
Then immediately ask:
"How does the client know which server to contact?"
This naturally introduces Load Balancing.

1.4 Load Balancing
Teach:
Clients ↓ Load Balancer ↓ Server A Server B Server C
Cover conceptually:
	•	Round Robin
	•	Least Connections
	•	health-aware routing
	•	session considerations
Related failure:
Unhealthy server.

1.5 Stateless vs Stateful Applications
Explain why application state becomes important when multiple servers exist.
Example:
User logs into Server A.
Next request goes to Server B.
What happens?
Introduce:
	•	shared state
	•	session stores
	•	stateless API design

1.6 Reverse Proxy
Teach what problem a reverse proxy solves and where it sits.

1.7 CDN Basics
Introduce:
Browser → CDN → Origin
Do not go deeply into media architecture yet.

LEVEL 1 CHECKPOINT
Mini design:
Scale a basic product API from one application server to multiple servers.

LEVEL 2 — CACHING
Route:
/system-design/learn/caching
Difficulty:
Beginner → Intermediate
This should be one of the most polished modules.

2.1 Why Cache?
Start:
Application → Database
Then:
Application → Cache → Database
Teach:
	•	cache hit
	•	cache miss
	•	TTL
	•	eviction
	•	invalidation

2.2 Cache-Aside
Route:
/system-design/caching/cache-aside
Flow:
Request → Check Cache → Hit?    → Return → Miss?    → Database    → Cache result    → Return
Include implementation.

2.3 Read-Through Cache
Teach and compare with Cache-Aside.

2.4 Write-Through Cache
Teach write flow and trade-offs.

2.5 Write-Behind Cache
Explain asynchronous persistence and why it changes durability considerations.

2.6 Cache Eviction
Teach:
	•	LRU
	•	LFU
	•	TTL-based expiration

CACHE FAILURE MODES
These should receive a special FAILURE MODE visual label.

2.7 Cache Stampede
Route:
/system-design/caching/cache-stampede
Flow:
Popular key expires
↓
1,000 requests arrive
↓
1,000 cache misses
↓
1,000 DB requests
↓
Database overload
Solutions:
	•	Request Coalescing
	•	Single-Flight
	•	Locking
	•	Stale-While-Revalidate
	•	Proactive Refresh
	•	TTL Jitter where appropriate

2.8 Cache Avalanche
Flow:
Many keys expire together
↓
Mass cache misses
↓
Database traffic spike
Solutions:
	•	TTL jitter
	•	staggered expiry
	•	warming where justified

2.9 Cache Penetration
Flow:
Request nonexistent object
↓
Cache miss
↓
DB miss
↓
Repeat
Solutions:
	•	negative caching
	•	Bloom filters

2.10 Hot Key
Flow:
One key
↓
enormous request volume
↓
one cache node/resource becomes hot
Discuss:
	•	replication
	•	local caching
	•	request coalescing
	•	partition/key strategies

LEVEL 2 LABS
	•	Build Cache-Aside
	•	Simulate Cache Stampede
	•	Add Request Coalescing
	•	Experiment with TTL behavior

LEVEL 3 — DATA DISTRIBUTION
Route:
/system-design/learn/data-distribution
Difficulty:
Intermediate

3.1 Why Partition Data?
Start with:
One database.
Then introduce increasing:
	•	storage
	•	read traffic
	•	write traffic

3.2 Horizontal Partitioning

3.3 Vertical Partitioning

3.4 Database Sharding
Teach:
User ID → shard selection → database

3.5 Partition Keys
Use examples of good and bad partition strategies.

3.6 Hash Partitioning

3.7 Range Partitioning

3.8 Consistent Hashing
First show naive:
hash(key) % N
Then add/remove a server.
Show the redistribution problem.
Then introduce:
Hash Ring
→ Nodes
→ Keys
→ Virtual Nodes

PARTITION FAILURE MODES
3.9 Hot Partition
One partition receives disproportionate traffic.
Teach detection and mitigation options.

3.10 Uneven Distribution

3.11 Rebalancing

3.12 Resharding

3.13 Cross-Shard Queries

3.14 Cross-Shard Transactions
This lesson should link forward to Distributed Transactions.

LEVEL 3 LAB
Build a simple conceptual distributed key-value store.

LEVEL 4 — SOCIAL FEEDS & FAN-OUT
Route:
/system-design/learn/feed-systems
This module brings multiple earlier concepts together.

4.1 Build a Basic Feed
User → Create Post → Database
Follower → Fetch Posts

4.2 Push vs Pull
Explain both models.

4.3 Fan-Out on Write
Post → Queue/workers → Follower feeds

4.4 Fan-Out on Read
Request feed → retrieve relevant posts → merge/rank → return

4.5 Celebrity Problem
Route:
/system-design/feed/celebrity-problem
Progressively increase:
100 followers
→ 10K
→ 1M
→ 50M+
Ask:
"Can we use the same fan-out strategy for everyone?"
Introduce:
Hybrid Fan-Out
Typical conceptual approach:
Normal accounts → Fan-Out on Write
Very high-fanout accounts → Fan-Out on Read
Then merge when creating the feed.
Do not present one follower-count threshold as universally correct.

4.6 Feed Caching

4.7 Pagination
Teach:
Offset Pagination
then explain its scaling/consistency limitations.
Introduce:
Cursor / Keyset Pagination.

LEVEL 4 CASE STUDY
Design Twitter/X-style Home Timeline
Cross-link:
Caching
Hot Key
Partitioning
Queues
Celebrity Problem
Pagination
Eventual Consistency

LEVEL 5 — CONCURRENCY
Route:
/system-design/learn/concurrency
Difficulty:
Intermediate

5.1 What Is Concurrency?
Use two users acting simultaneously.

5.2 Race Condition

5.3 Lost Update

5.4 Atomic Operations

5.5 Database Transactions

5.6 Isolation Concepts
Introduce enough transaction isolation to understand concurrency problems.
Link students to deeper database material rather than overwhelming the beginner lesson.

5.7 Optimistic Locking
Teach version checking.

5.8 Pessimistic Locking
Teach why and when resources are locked.

5.9 Compare-and-Swap

5.10 Unique Constraints
Teach why correctness should often be enforced as close to the data as possible.

MAJOR CASE STUDY
5.11 Double Booking Problem
Route:
/system-design/concurrency/double-booking
Example:
Seat A7
Available = true
↓
Rahul reads A7
User B reads A7
↓
Rahul buys A7
User B buys A7
↓
Incorrect state
Compare:
	•	atomic conditional update
	•	unique constraint
	•	optimistic locking
	•	pessimistic locking
	•	reservation/hold
	•	lease/expiry
Discuss trade-offs.

5.12 Inventory Overselling
Connect the same concurrency knowledge to e-commerce.

LEVEL 5 CASE STUDY
Design Ticketmaster/BookMyShow-style Seat Booking

LEVEL 6 — REPLICATION & CONSISTENCY
Route:
/system-design/learn/consistency

6.1 Why Replicate Data?
Discuss:
	•	availability
	•	read scaling
	•	geographic placement
	•	redundancy

6.2 Leader-Follower Replication

6.3 Synchronous Replication

6.4 Asynchronous Replication

REPLICATION FAILURE MODES
6.5 Replica Lag
Write → Leader
Read → Replica
↓
Old Data

6.6 Read-After-Write Consistency

6.7 Monotonic Reads

6.8 Eventual Consistency

6.9 Strong Consistency

6.10 Quorum Concepts
Introduce:
N = replicas
W = write acknowledgements
R = read participants/acknowledgements
Explain the intuition before equations.

6.11 Multi-Leader
Advanced optional lesson.

6.12 Leaderless Systems
Advanced optional lesson.

LEVEL 7 — ASYNCHRONOUS SYSTEMS & MESSAGING
Route:
/system-design/learn/messaging

7.1 Why Use a Queue?
Without Queue:
API → Slow Work → User waits
With Queue:
API → Queue → Worker

7.2 Producer / Consumer

7.3 Queue vs Topic

7.4 Partitions

7.5 Consumer Groups

7.6 Acknowledgements

7.7 Delivery Semantics
Teach carefully:
	•	at-most-once
	•	at-least-once
	•	exactly-once claims in their proper scope/context

MESSAGE FAILURE MODES
7.8 Duplicate Messages
Solution:
Idempotent processing / deduplication.

7.9 Idempotency
This deserves its own major lesson.
Request → Idempotency Key → Check previous result → Execute or return existing result
Use payment/order examples.

7.10 Out-of-Order Events
Teach:
	•	partition/entity key
	•	sequence
	•	version
	•	ordering expectations

7.11 Poison Message
Failure → Retry → Retry → Retry
Then introduce bounded retry behavior.

7.12 Dead-Letter Queue

7.13 Consumer Lag
Producer Rate > Consumer Rate
↓
Growing backlog
Cross-link to Backpressure.

LEVEL 7 LABS
	•	Build producer/consumer simulation
	•	Duplicate-message exercise
	•	Idempotent consumer
	•	DLQ exercise

LEVEL 8 — DISTRIBUTED TRANSACTIONS
Route:
/system-design/learn/distributed-transactions
Difficulty:
Intermediate → Advanced

8.1 Why Local Transactions Aren't Enough

8.2 Dual Write Problem
Route:
/system-design/transactions/dual-write
Database write ✅
Message publish ❌
Show inconsistent state.
Then reverse it:
Message ✅
Database ❌
Ask what downstream consumers now believe.

8.3 Transactional Outbox
Business Data + Outbox
within one local transaction.
Then:
Outbox → Relay/CDC → Message Broker

8.4 Change Data Capture
Explain at the correct conceptual level first.

8.5 Idempotent Consumer
Connect back to Messaging.

8.6 Saga Introduction

8.7 Saga Choreography

8.8 Saga Orchestration

8.9 Compensating Transactions

8.10 Saga Failure Modes
Include:
	•	compensation failure
	•	duplicate commands/events
	•	stuck workflow
	•	manual reconciliation needs

8.11 Two-Phase Commit
Advanced topic.

8.12 Saga vs 2PC
Trade-off lesson, not "which is universally better?"

LEVEL 8 CASE STUDY
Design an Order Processing Workflow
Order → Inventory → Payment → Shipping → Notification

LEVEL 9 — RELIABILITY & RESILIENCE
Route:
/system-design/learn/reliability
One of the most important modules.

9.1 Partial Failures
Explain:
"In a distributed system, some components can work while others fail."

9.2 Timeouts
Explain why requests should not wait indefinitely.

9.3 Retries
Then immediately introduce:
"Retries can make failures WORSE."

9.4 Exponential Backoff

9.5 Jitter
Show visually why synchronized retries are dangerous.

FAILURE MODES
9.6 Retry Storm

9.7 Retry Amplification
Show:
Service A retries B
B retries C
C retries DB
A small failure can create much more backend work.

9.8 Thundering Herd
Connect it back to Cache Stampede.

9.9 Slow Dependency

9.10 Resource Exhaustion
Examples:
	•	connection pool
	•	workers/threads
	•	CPU
	•	memory
	•	request queues

9.11 Cascading Failure
Build animated/step-through visualization:
Database slow
→ C backs up
→ B backs up
→ A backs up
→ System degrades

RESILIENCE PATTERNS
9.12 Circuit Breaker
States:
CLOSED → OPEN → HALF-OPEN → CLOSED

9.13 Bulkhead
Teach isolation of resources.

9.14 Load Shedding

9.15 Graceful Degradation
Example:
Recommendation service fails.
Checkout should potentially continue without personalized recommendations if recommendations are non-critical.
Teach critical vs optional dependencies.

9.16 Health Checks

9.17 Gray Failures
Advanced.

LEVEL 9 CASE STUDY
Design a Resilient Checkout API

LEVEL 10 — TRAFFIC MANAGEMENT
Route:
/system-design/learn/traffic

10.1 Why Rate Limit?

10.2 Fixed Window

10.3 Sliding Window

10.4 Sliding Log

10.5 Token Bucket

10.6 Leaky Bucket
Create a visual comparison tool for these algorithms.

10.7 Distributed Rate Limiting
Ask:
"What changes when we have 100 application servers?"

BACKPRESSURE
10.8 What Is Backpressure?
Producer → 100K/sec
Consumer → 20K/sec
Queue → grows

10.9 Bounded Queues

10.10 Throttling

10.11 Consumer Scaling

10.12 Load Shedding
Cross-link to Reliability.

FLASH CROWD
10.13 Flash Crowd Problem
Examples:
Concert launch
Product launch
Viral content
Discuss:
	•	CDN
	•	Caching
	•	Waiting Room
	•	Rate Limiting
	•	Admission Control
	•	Queues
	•	Autoscaling
	•	Load Shedding

LEVEL 10 CASE STUDY
Design a Major Concert Ticket Launch

LEVEL 11 — DISTRIBUTED COORDINATION
Route:
/system-design/learn/coordination
Difficulty:
Advanced
Do not recommend beginners start here.

11.1 Why Coordination Is Difficult
Introduce:
	•	processes fail
	•	networks fail
	•	machines pause
	•	messages are delayed

11.2 Heartbeats

11.3 Leader Election

11.4 Lease

11.5 Distributed Lock

11.6 Distributed Lock Failure
Important scenario:
A owns lock
↓
A pauses
↓
lease expires
↓
B obtains lock
↓
A resumes
↓
A still acts
Now ask:
"Who really owns the resource?"

11.7 Fencing Tokens
Explain why fencing can protect the underlying resource against stale actors.

11.8 Split Brain

11.9 Quorum

11.10 Consensus

11.11 Raft
Teach visually:
Follower
↓
Candidate
↓
Leader
Then log replication conceptually.

LEVEL 12 — LARGE OBJECTS, CDN & MEDIA
Route:
/system-design/learn/media

12.1 Object Storage

12.2 CDN Deep Dive

12.3 Edge Caching

12.4 Cache Hierarchies

12.5 Large File Uploads

12.6 Multipart Upload

12.7 Resumable Upload

12.8 Async Processing Pipeline
Upload → Queue → Processor → Storage

12.9 Video Transcoding

12.10 Viral Content
Connect:
Viral Content → Hot Object → CDN → Edge Cache → Origin Protection

LEVEL 12 CASE STUDY
Design a YouTube-style Video Platform

LEVEL 13 — OBSERVABILITY & DEBUGGING
Route:
/system-design/learn/debugging
Make this mandatory.
System design should not end once boxes have been drawn.

13.1 Logs

13.2 Metrics

13.3 Distributed Tracing

13.4 Latency Percentiles
Teach conceptually:
p50 p95 p99
Explain why average latency can hide poor tail behavior.

13.5 Saturation
Monitor:
	•	CPU
	•	memory
	•	connections
	•	queue depth
	•	workers
	•	disk/network where relevant

13.6 Cache Debugging
Look at:
	•	hit ratio
	•	miss ratio
	•	eviction
	•	latency
	•	hot keys

13.7 Database Debugging
Look at:
	•	query latency
	•	slow queries
	•	connections
	•	locks
	•	replication lag
	•	resource saturation

13.8 Messaging Debugging
Look at:
	•	production rate
	•	processing rate
	•	queue depth
	•	consumer lag
	•	retries
	•	DLQ activity

13.9 Dependency Debugging
Look at:
	•	error rate
	•	timeout rate
	•	retry rate
	•	downstream latency
	•	circuit-breaker state where relevant

LEVEL 14 — CASE STUDIES
Route:
/system-design/case-studies
Organize from easier to harder.

Beginner
14.1 URL Shortener
Concepts:
IDs Caching Database Load Balancing Redirects
14.2 Pastebin
14.3 Rate Limiter
14.4 Notification System

Intermediate
14.5 Twitter/X-style Feed
Concepts:
Celebrity Problem Fan-Out Hot Keys Cache Queues Sharding
14.6 Ticketmaster/BookMyShow-style Booking
Concepts:
Flash Crowd Concurrency Reservation Double Booking Idempotency Payment
14.7 Messaging Application
Concepts:
Long-lived connections Queues Ordering Presence Offline delivery
14.8 Search Autocomplete
14.9 Web Crawler

Advanced
14.10 Payment System
Concepts:
Idempotency Ledger Dual Writes Outbox Saga Retries Reconciliation
14.11 Uber-like Ride Matching
Concepts:
Location updates Geospatial partitioning Hot geographic regions Matching High write rates
14.12 YouTube-style Platform
14.13 Distributed Job Scheduler
14.14 Logging/Metrics Platform
14.15 Cloud File Storage
14.16 Kafka-like Message Broker

LEVEL 15 — CAPSTONE
Route:
/system-design/capstone
Build an E-Commerce Platform
Do NOT reveal the final architecture initially.
The system should evolve.

Stage 1
Requirement:
"We need to sell products."
Student creates:
Client → Server → Database

Stage 2
Traffic increases.
Student discovers:
Horizontal Scaling Load Balancing

Stage 3
Reads overwhelm database.
Student discovers:
Caching

Stage 4
Popular product goes viral.
Student discovers:
Hot Key

Stage 5
Dataset becomes very large.
Student discovers:
Partitioning/Sharding

Stage 6
Only one product remains.
Thousands attempt to buy it.
Student discovers:
Concurrency Overselling Atomic operations Locking Reservation

Stage 7
Payment API times out.
Client retries.
Student discovers:
Idempotency

Stage 8
Order DB succeeds.
Event publication fails.
Student discovers:
Dual Write Problem Transactional Outbox

Stage 9
Order must coordinate:
Inventory Payment Shipping
Student discovers:
Saga

Stage 10
Major sale creates enormous traffic.
Student discovers:
Rate Limiting Waiting Room Admission Control Backpressure

Stage 11
Payment provider becomes slow.
Student discovers:
Timeout Retry Backoff Jitter Circuit Breaker Bulkhead

Stage 12
Notification workers can't keep up.
Student discovers:
Consumer Lag Backpressure Scaling Consumers

FINAL ARCHITECTURE
Only now reveal the evolved architecture.
Explicitly explain:
"We did not add these components because they are fashionable.
Every component exists because a requirement, bottleneck or failure mode justified it."

FAILURE MODE EXPLORER
Main route:
/system-design/failures
This should NOT follow course order.
Organize it by symptoms.

Database Under Heavy Load
Possible lessons:
	•	Cache Stampede
	•	Cache Avalanche
	•	Hot Key
	•	Retry Storm
	•	Slow Queries
	•	Traffic Spike

Duplicate Operations
Possible lessons:
	•	Idempotency
	•	Duplicate Message
	•	Retry
	•	Consumer Redelivery

User Sees Old Information
Possible lessons:
	•	Replica Lag
	•	Eventual Consistency
	•	Read Routing

One Shard Is Overloaded
Possible lessons:
	•	Hot Partition
	•	Bad Partition Key
	•	Uneven Distribution

Entire System Fails When One Service Slows
Possible lessons:
	•	Cascading Failure
	•	Timeout
	•	Retry Amplification
	•	Resource Exhaustion
	•	Circuit Breaker
	•	Bulkhead

Queue Keeps Growing
Possible lessons:
	•	Consumer Lag
	•	Backpressure
	•	insufficient sustainable processing capacity

PATTERNS DIRECTORY
Route:
/system-design/patterns
Categories:
Caching Patterns
	•	Cache-Aside
	•	Read-Through
	•	Write-Through
	•	Write-Behind
	•	Stale-While-Revalidate
Reliability Patterns
	•	Timeout
	•	Retry
	•	Exponential Backoff
	•	Jitter
	•	Circuit Breaker
	•	Bulkhead
	•	Load Shedding
Data Patterns
	•	Sharding
	•	Replication
	•	Consistent Hashing
Transaction Patterns
	•	Idempotency
	•	Transactional Outbox
	•	Saga
	•	Compensation
Messaging Patterns
	•	DLQ
	•	Idempotent Consumer
	•	Competing Consumers
Coordination Patterns
	•	Lease
	•	Distributed Lock
	•	Fencing Token
	•	Leader Election
	•	Consensus

GLOSSARY
Route:
/system-design/glossary
Alphabetical searchable index:
A–Z
Every entry should contain:
Simple Definition
Technical Definition
Example
Related Lesson
Example:
Idempotency
Simple:
"Doing the same operation again should not create an additional unintended effect."
Example:
A payment request is retried after a timeout.
The system recognizes the same idempotency key and avoids intentionally creating a second payment for the same logical operation.
Related:
Retries
Duplicate Messages
Payments

PRACTICE
Route:
/system-design/practice
Create four modes.
Quick Quiz
Concept questions.
What Would You Do?
Production scenarios.
Find the Problem
Show architecture + symptoms.
Student identifies likely failure mode.
Design Challenge
Full system-design problems.

LABS
Route:
/system-design/labs
Suggested order:
	1.	Cache-Aside
	2.	Cache Stampede
	3.	Race Condition
	4.	Optimistic Locking
	5.	Idempotency
	6.	Producer/Consumer
	7.	Duplicate Message
	8.	Retry + Exponential Backoff
	9.	Circuit Breaker
	10.	Rate Limiter
	11.	Transactional Outbox
	12.	Saga Workflow
Each lab:
Goal ↓ Architecture ↓ Starter implementation ↓ Run ↓ Observe normal behavior ↓ Introduce failure ↓ Observe problem ↓ Implement solution ↓ Run again ↓ Compare ↓ Debug ↓ Explain trade-offs

LEFT SIDEBAR NAVIGATION
Desktop structure:
SYSTEM DESIGN
🏠 Course Home
0. Start Here
	•	Internet Basics
	•	Servers
	•	APIs
	•	Databases
	•	Latency vs Throughput
1. Scaling
	•	Vertical Scaling
	•	Horizontal Scaling
	•	Load Balancing
	•	Stateless Systems
	•	Reverse Proxy
	•	CDN
2. Caching
	•	Caching Fundamentals
	•	Cache-Aside
	•	Cache Strategies
	•	Eviction
	•	Cache Stampede
	•	Cache Avalanche
	•	Cache Penetration
	•	Hot Key
3. Data Distribution
	•	Partitioning
	•	Sharding
	•	Consistent Hashing
	•	Hot Partition
	•	Rebalancing
	•	Cross-Shard Problems
4. Feed Systems
	•	Push vs Pull
	•	Fan-Out on Write
	•	Fan-Out on Read
	•	Celebrity Problem
	•	Feed Caching
	•	Pagination
5. Concurrency
	•	Race Conditions
	•	Transactions
	•	Atomic Operations
	•	Optimistic Locking
	•	Pessimistic Locking
	•	Double Booking
	•	Overselling
6. Consistency
	•	Replication
	•	Replica Lag
	•	Eventual Consistency
	•	Strong Consistency
	•	Read-After-Write
	•	Quorum
7. Messaging
	•	Queues
	•	Producers/Consumers
	•	Partitions
	•	Delivery Semantics
	•	Duplicate Messages
	•	Idempotency
	•	Ordering
	•	Poison Messages
	•	DLQ
	•	Consumer Lag
8. Distributed Transactions
	•	Dual Write
	•	Transactional Outbox
	•	CDC
	•	Saga
	•	Choreography
	•	Orchestration
	•	2PC
9. Reliability
	•	Timeouts
	•	Retries
	•	Backoff
	•	Jitter
	•	Retry Storm
	•	Cascading Failure
	•	Circuit Breaker
	•	Bulkhead
	•	Load Shedding
10. Traffic
	•	Rate Limiting
	•	Token Bucket
	•	Backpressure
	•	Flash Crowd
	•	Waiting Room
	•	Admission Control
11. Coordination
	•	Heartbeats
	•	Leader Election
	•	Leases
	•	Distributed Locks
	•	Fencing Tokens
	•	Split Brain
	•	Consensus
	•	Raft
12. Media
	•	Object Storage
	•	CDN
	•	Large Uploads
	•	Processing Pipeline
	•	Video Transcoding
	•	Viral Content
13. Debugging
	•	Logs
	•	Metrics
	•	Tracing
	•	Tail Latency
	•	Database Debugging
	•	Cache Debugging
	•	Queue Debugging

APPLY
🔍 Failure Mode Explorer
🧩 Pattern Library
🧪 Labs
🎯 Practice
🏗 Case Studies
🏆 Capstone
📖 Glossary

LESSON PAGE NAVIGATION
Every lesson page should have:
Top
Breadcrumb:
System Design › Caching › Cache Stampede
Then:
Cache Stampede
Difficulty: Intermediate
Prerequisites: Caching Fundamentals, Cache-Aside

Left Sidebar
Full course navigation.
Current module expanded.
Other modules collapsed.
Current lesson highlighted.

Right Sidebar
On This Page
	1.	The intuition
	2.	Architecture
	3.	What goes wrong?
	4.	Failure visualization
	5.	Why it happens
	6.	Naive solution
	7.	Correct approaches
	8.	Implementation
	9.	Trade-offs
	10.	Production debugging
	11.	Common mistakes
	12.	Quiz
	13.	Practice
	14.	Related topics

Bottom Navigation
← Previous
Cache Eviction
Next →
Cache Avalanche

RELATED TOPIC NAVIGATION
At the end of Cache Stampede:
Continue the course
Cache Avalanche →
Related problems
Thundering Herd
Retry Storm
Hot Key
Cascading Failure
Related patterns
Request Coalescing
TTL Jitter
Stale-While-Revalidate
This distinction is important.
"Next lesson" and "related lesson" are NOT the same thing.

CONTENT LABELS
Use consistent badges throughout the site:
🟢 BEGINNER
🟡 INTERMEDIATE
🔴 ADVANCED
⚠️ FAILURE MODE
🛠 PATTERN
🧪 LAB
🏗 CASE STUDY
🐞 DEBUGGING
💡 INTERVIEW
Use accessible text labels in addition to icons/colors.

KNOWLEDGE GRAPH
Each topic should have relationships.
Example:
Cache Stampede
Requires→ Caching → TTL
Can cause→ Database Overload → High Latency → Cascading Failure
Related to→ Thundering Herd → Hot Key
Mitigated by→ Request Coalescing → SWR → TTL strategies
This relationship data should power:
	•	Related Topics
	•	Failure Explorer
	•	Search
	•	Pattern Explorer
	•	Course recommendations
Do not hardcode those relationships separately in every UI.

LEARNER PROGRESSION
Track three states:
○ Not Started
◐ In Progress
● Completed
Module example:
Caching                    70%
✓ Cache Fundamentals
✓ Cache-Aside
✓ Cache Strategies
✓ Cache Eviction
✓ Cache Stampede
○ Cache Avalanche
○ Cache Penetration
○ Hot Key
Do not force sequential locking.
Students should be allowed to jump directly to topics while seeing prerequisites.

"WHAT SHOULD I LEARN NEXT?" LOGIC
Course recommendations should use prerequisites.
Example:
User completes:
Caching Fundamentals + Cache-Aside
Recommend:
Cache Stampede
After:
Cache Stampede
recommend primary:
Cache Avalanche
and related:
Thundering Herd
After:
Retries + Backoff
recommend:
Jitter
then:
Retry Storm
then:
Circuit Breaker
This creates a learning graph rather than only a playlist.

MOBILE NAVIGATION
Do NOT permanently show the large sidebar.
Mobile header:
☰  System Design     Search
Tapping ☰ opens course navigation.
Lesson page should show:
Topic
Progress
"On this page"
Content
Previous / Next
Related Topics
Keep interactive diagrams usable at narrow widths.

GLOBAL SEARCH
Search should recognize both terminology AND symptoms.
For example:
User searches:
"database suddenly overloaded"
Results:
Cache Stampede Cache Avalanche Retry Storm Hot Key Flash Crowd
Search:
"payment happened twice"
Results:
Idempotency Duplicate Messages Retries Payment Case Study
Search:
"user sees old data"
Results:
Replica Lag Read-After-Write Consistency Eventual Consistency
This is much more useful for working engineers than exact-title search alone.

FINAL NAVIGATION PRINCIPLE
The platform should support three different ways of learning:
1. Structured learner
Start → Fundamentals → Scaling → Caching → Distribution → Concurrency → Consistency → Messaging → Transactions → Reliability → Coordination → Case Studies
2. Working engineer
Symptom → Failure Mode Explorer → Likely Problem → Explanation → Pattern → Implementation → Debugging
3. Interview candidate
System → Case Study → Requirements → Bottlenecks → Failure Modes → Patterns → Trade-offs
All three paths should use the SAME underlying lesson content and knowledge graph rather than maintaining three copies of the same material.