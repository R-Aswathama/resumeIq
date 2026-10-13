import { useState, useEffect, useRef } from 'react'
import {
  Terminal,
  Play,
  RotateCcw,
  Zap,
  Activity,
  Server,
  Database,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import SystemDesignNav from '../components/SystemDesignNav'

type CacheStrategy = 'naive' | 'single-flight'
type RetryStrategy = 'immediate' | 'exponential' | 'jitter'

interface LogEntry {
  id: string
  time: string
  type: 'info' | 'warn' | 'error' | 'success'
  message: string
}

export default function LabsPage() {
  const [activeLab, setActiveLab] = useState<'stampede' | 'retry'>('stampede')

  // --- LAB 1: Cache Stampede Simulator State ---
  const [cacheStrategy, setCacheStrategy] = useState<CacheStrategy>('naive')
  const [stampedeQps, setStampedeQps] = useState<number>(200)
  const [keyState, setKeyState] = useState<'cached' | 'expired'>('cached')
  const [dbQueriesCount, setDbQueriesCount] = useState<number>(0)
  const [activeInFlight, setActiveInFlight] = useState<number>(0)
  const [dbCpu, setDbCpu] = useState<number>(12)
  const [stampedeLogs, setStampedeLogs] = useState<LogEntry[]>([])
  const [isSimulatingStampede, setIsSimulatingStampede] = useState<boolean>(false)

  // --- LAB 2: Retry Storm Simulator State ---
  const [retryStrategy, setRetryStrategy] = useState<RetryStrategy>('jitter')
  const [downstreamHealthy, setDownstreamHealthy] = useState<boolean>(true)
  const [activeRetries, setActiveRetries] = useState<number>(0)
  const [totalTraffic, setTotalTraffic] = useState<number>(100)
  const [retryLogs, setRetryLogs] = useState<LogEntry[]>([])
  const [isSimulatingRetry, setIsSimulatingRetry] = useState<boolean>(false)

  const logContainerRef = useRef<HTMLDivElement>(null)

  const addStampedeLog = (type: LogEntry['type'], message: string) => {
    const time = new Date().toLocaleTimeString().split(' ')[0]
    setStampedeLogs((prev) => [...prev.slice(-30), { id: Math.random().toString(), time, type, message }])
  }

  const addRetryLog = (type: LogEntry['type'], message: string) => {
    const time = new Date().toLocaleTimeString().split(' ')[0]
    setRetryLogs((prev) => [...prev.slice(-30), { id: Math.random().toString(), time, type, message }])
  }

  // Trigger Stampede Explosion
  const handleTriggerStampede = () => {
    setKeyState('expired')
    setIsSimulatingStampede(true)
    addStampedeLog('warn', `TTL EXPIRED: Key "homepage:hero:banner" evicted from Redis!`)

    if (cacheStrategy === 'naive') {
      const incoming = Math.floor(stampedeQps * 0.9)
      setActiveInFlight(incoming)
      setDbQueriesCount((prev) => prev + incoming)
      setDbCpu(98)
      addStampedeLog(
        'error',
        `💥 THUNDERING HERD: ${incoming} concurrent requests missed cache and hit Database directly!`
      )
      addStampedeLog('error', `CRITICAL: DB connection pool exhausted. 18 queries timed out!`)

      setTimeout(() => {
        setKeyState('cached')
        setActiveInFlight(0)
        setDbCpu(24)
        setIsSimulatingStampede(false)
        addStampedeLog('success', `Cache repopulated by first resolved query. System stabilizing.`)
      }, 2200)
    } else {
      // Single-Flight
      setActiveInFlight(1)
      setDbQueriesCount((prev) => prev + 1)
      setDbCpu(18)
      const coalescedCount = Math.floor(stampedeQps * 0.9) - 1
      addStampedeLog(
        'info',
        `🛡️ SINGLE-FLIGHT: In-flight Promise registered. 1 query dispatched to Database.`
      )
      addStampedeLog(
        'success',
        `✨ COALESCED: ${coalescedCount} parallel requests attached to the single existing Promise!`
      )

      setTimeout(() => {
        setKeyState('cached')
        setActiveInFlight(0)
        setDbCpu(14)
        setIsSimulatingStampede(false)
        addStampedeLog('success', `All ${coalescedCount + 1} requests resolved with 0ms cache stampede!`)
      }, 800)
    }
  }

  // Trigger Downstream Outage in Retry Lab
  const handleTriggerOutage = () => {
    setDownstreamHealthy(false)
    setIsSimulatingRetry(true)
    addRetryLog('warn', `OUTAGE INJECTED: Auth Service GC pause / failover (latency > 2,000ms)`)

    if (retryStrategy === 'immediate') {
      setActiveRetries(450)
      setTotalTraffic(550)
      addRetryLog('error', `🚨 RETRY STORM: 450 clients failed and immediately retried in tight loop!`)
      addRetryLog('error', `Ingress traffic surged 5.5x. Auth pods CPU 100%, health checks failing!`)

      setTimeout(() => {
        setDownstreamHealthy(true)
        setActiveRetries(0)
        setTotalTraffic(100)
        setIsSimulatingRetry(false)
        addRetryLog('warn', `Service recovered only after manual rate-limiting drop.`)
      }, 3500)
    } else if (retryStrategy === 'exponential') {
      setActiveRetries(200)
      setTotalTraffic(300)
      addRetryLog('warn', `SYNCHRONIZED PULSE: Retries delayed by 1s, but all 200 arrive at once!`)

      setTimeout(() => {
        setDownstreamHealthy(true)
        setActiveRetries(0)
        setTotalTraffic(100)
        setIsSimulatingRetry(false)
        addRetryLog('success', `Service gradually recovered as exponential window broadened.`)
      }, 2400)
    } else {
      // Jitter
      setActiveRetries(80)
      setTotalTraffic(180)
      addRetryLog('info', `🎲 FULL JITTER: Retries randomized between 0ms and 1500ms.`)
      addRetryLog('success', `Traffic wave smoothed into flat distribution. Downstream recovers smoothly!`)

      setTimeout(() => {
        setDownstreamHealthy(true)
        setActiveRetries(0)
        setTotalTraffic(100)
        setIsSimulatingRetry(false)
        addRetryLog('success', `Auth service fully recovered in 1.1s without cascading outage.`)
      }, 1200)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      <SystemDesignNav breadcrumbs={[{ title: 'Interactive Labs' }]} />

      <main className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header Hero */}
        <div className="mb-8 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 mb-4">
            <Terminal className="h-4 w-4" />
            <span>Interactive Failure Simulators</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight mb-4">
            System Design <span className="text-teal-600 dark:text-teal-400">Interactive Labs</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg">
            Experience distributed systems failures in real time. Toggle mitigations, inject outages, observe the live logs, and watch how architectural patterns save production.
          </p>
        </div>

        {/* Lab Switcher Tabs */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <button
            onClick={() => setActiveLab('stampede')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all ${
              activeLab === 'stampede'
                ? 'bg-teal-600 text-white shadow-md'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Lab 1: Cache Stampede & Single-Flight</span>
          </button>
          <button
            onClick={() => setActiveLab('retry')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all ${
              activeLab === 'retry'
                ? 'bg-teal-600 text-white shadow-md'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Lab 2: The Retry Storm & Full Jitter</span>
          </button>
        </div>

        {/* LAB 1: CACHE STAMPEDE */}
        {activeLab === 'stampede' && (
          <div className="space-y-6">
            {/* Control Panel Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-1">
                    Cache Stampede & Single-Flight Simulator
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Test what happens when a key receiving {stampedeQps} req/s expires in Redis.
                  </p>
                </div>

                {/* Strategy Selector */}
                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
                  <button
                    onClick={() => setCacheStrategy('naive')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      cacheStrategy === 'naive'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Naïve Cache-Aside
                  </button>
                  <button
                    onClick={() => setCacheStrategy('single-flight')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      cacheStrategy === 'single-flight'
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Single-Flight (Coalescing)
                  </button>
                </div>
              </div>

              {/* Slider & Action */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Incoming Request Rate:
                    </label>
                    <span className="text-sm font-black text-teal-600 dark:text-teal-400">
                      {stampedeQps} req/sec
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="500"
                    step="50"
                    value={stampedeQps}
                    onChange={(e) => setStampedeQps(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-500"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                    <span>50 req/s (Low)</span>
                    <span>250 req/s (Moderate)</span>
                    <span>500 req/s (Viral Spike)</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => {
                      setDbQueriesCount(0)
                      setActiveInFlight(0)
                      setDbCpu(12)
                      setKeyState('cached')
                      setStampedeLogs([])
                    }}
                    className="flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reset</span>
                  </button>
                  <button
                    onClick={handleTriggerStampede}
                    disabled={isSimulatingStampede}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition-all"
                  >
                    <Zap className="h-4 w-4" />
                    <span>Expire Cache Key Now!</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Cache Key Status
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      keyState === 'cached' ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'
                    }`}
                  />
                  <span className="text-lg font-black text-slate-900 dark:text-white uppercase">
                    {keyState}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Active In-Flight DB Queries
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-slate-900 dark:text-white">
                    {activeInFlight}
                  </span>
                  {activeInFlight > 50 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500">
                      SPIKE!
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Database CPU Load
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-2xl font-black ${
                      dbCpu > 80
                        ? 'text-rose-600'
                        : dbCpu > 40
                        ? 'text-amber-500'
                        : 'text-teal-600 dark:text-teal-400'
                    }`}
                  >
                    {dbCpu}%
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Total DB Queries Fired
                </p>
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {dbQueriesCount}
                </span>
              </div>
            </div>

            {/* Live Terminal Output */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-slate-300 font-semibold ml-2">Redis & Database Cluster Log Stream</span>
                </div>
                <span className="text-[11px] text-slate-500">Live Telemetry</span>
              </div>

              <div
                ref={logContainerRef}
                className="p-4 h-64 overflow-y-auto font-mono text-xs space-y-1.5 text-slate-300"
              >
                {stampedeLogs.length === 0 ? (
                  <p className="text-slate-600 italic">
                    Press &quot;Expire Cache Key Now!&quot; to simulate incoming traffic and watch the logs...
                  </p>
                ) : (
                  stampedeLogs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-slate-500 shrink-0">[{log.time}]</span>
                      <span
                        className={
                          log.type === 'error'
                            ? 'text-rose-400 font-bold'
                            : log.type === 'warn'
                            ? 'text-amber-400 font-bold'
                            : log.type === 'success'
                            ? 'text-emerald-400 font-bold'
                            : 'text-sky-300'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* LAB 2: RETRY STORM */}
        {activeLab === 'retry' && (
          <div className="space-y-6">
            {/* Control Panel Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-1">
                    The Retry Storm & Full Jitter Simulator
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Observe how client retry policies affect a struggling downstream microservice during an outage.
                  </p>
                </div>

                {/* Strategy Selector */}
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl flex-wrap">
                  <button
                    onClick={() => setRetryStrategy('immediate')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      retryStrategy === 'immediate'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Immediate Retries
                  </button>
                  <button
                    onClick={() => setRetryStrategy('exponential')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      retryStrategy === 'exponential'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Fixed Exponential
                  </button>
                  <button
                    onClick={() => setRetryStrategy('jitter')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      retryStrategy === 'jitter'
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Full Jitter (Optimal)
                  </button>
                </div>
              </div>

              {/* Action */}
              <div className="flex items-center justify-between pt-6">
                <p className="text-xs text-slate-500 max-w-md">
                  Click below to inject a 2-second GC pause on the Auth Service. Watch how retries either cascade into an outage or dissipate cleanly.
                </p>
                <button
                  onClick={handleTriggerOutage}
                  disabled={isSimulatingRetry}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition-all"
                >
                  <Zap className="h-4 w-4" />
                  <span>Inject Downstream Flake / Outage</span>
                </button>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Downstream Health
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      downstreamHealthy ? 'bg-emerald-500' : 'bg-rose-500 animate-ping'
                    }`}
                  />
                  <span className="text-lg font-black uppercase">
                    {downstreamHealthy ? 'Healthy' : 'STRUGGLING'}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Total Incoming Traffic
                </p>
                <span
                  className={`text-2xl font-black ${
                    totalTraffic > 300 ? 'text-rose-600' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {totalTraffic} req/s
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Retries in Flight
                </p>
                <span className="text-2xl font-black text-amber-500">{activeRetries}</span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Active Mitigation
                </p>
                <span className="text-xs font-bold text-teal-600 dark:text-teal-400 uppercase">
                  {retryStrategy}
                </span>
              </div>
            </div>

            {/* Terminal Output */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
                <span className="text-slate-300 font-semibold">Service Mesh & Ingress Gateway Traffic Log</span>
                <span className="text-[11px] text-slate-500">Live Telemetry</span>
              </div>

              <div className="p-4 h-64 overflow-y-auto font-mono text-xs space-y-1.5 text-slate-300">
                {retryLogs.length === 0 ? (
                  <p className="text-slate-600 italic">
                    Press &quot;Inject Downstream Flake / Outage&quot; to simulate a service failure...
                  </p>
                ) : (
                  retryLogs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-slate-500 shrink-0">[{log.time}]</span>
                      <span
                        className={
                          log.type === 'error'
                            ? 'text-rose-400 font-bold'
                            : log.type === 'warn'
                            ? 'text-amber-400 font-bold'
                            : log.type === 'success'
                            ? 'text-emerald-400 font-bold'
                            : 'text-sky-300'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
