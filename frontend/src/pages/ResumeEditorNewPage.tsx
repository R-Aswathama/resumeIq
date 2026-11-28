import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  AlignLeft,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getResumeBuilderStartPath, INVALID_RESUME_START_NOTICE, parseResumeStartIntent, type ResumeStartMethod } from '../resumeBuilderEntry'
import { ANALYZE_PATH } from '../routes'
import {
  createManualResume,
  generateResumeFromVault,
  getCareerVault,
  importManualResume,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import { resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import JdUrlFallbackBanner from '../components/JdUrlFallbackBanner'

type JobInputMode = 'url' | 'text'

export default function ResumeEditorNewPage() {
  const { user, status, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const intent = parseResumeStartIntent(location.search)
  const [selectedMethod, setSelectedMethod] = useState<ResumeStartMethod>('vault')
  const method = intent.method ?? selectedMethod
  const [fullName, setFullName] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Vault generation state
  const jobDescInputRef = useRef<HTMLTextAreaElement>(null)
  const [jobMode, setJobMode] = useState<JobInputMode>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [urlFallback, setUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const [targetRole, setTargetRole] = useState('')
  const [vaultText, setVaultText] = useState('')
  const [vaultLoaded, setVaultLoaded] = useState(false)
  const [vaultWordCount, setVaultWordCount] = useState(0)
  const [showCustomVault, setShowCustomVault] = useState(false)
  const [customVaultText, setCustomVaultText] = useState('')
  const [synthesisStage, setSynthesisStage] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)

  function handleVaultUpdated() {
    getCareerVault()
      .then((data) => {
        const content = (data.raw_content || '').trim()
        setVaultText(content)
        const words = content ? content.split(/\s+/).filter(Boolean).length : 0
        setVaultWordCount(words)
        setVaultLoaded(true)
      })
      .catch(() => {})
  }

  useEffect(() => {
    if (!user || fullName) return
    setFullName(user.display_name?.trim() || '')
  }, [fullName, user])

  useEffect(() => {
    if (user && method === 'vault' && !vaultLoaded) {
      getCareerVault()
        .then((data) => {
          const content = (data.raw_content || '').trim()
          setVaultText(content)
          const words = content ? content.split(/\s+/).filter(Boolean).length : 0
          setVaultWordCount(words)
          setVaultLoaded(true)
        })
        .catch(() => {
          setVaultLoaded(true)
        })
    }
  }, [user, method, vaultLoaded])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500 dark:text-slate-400">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <StatePanel title="Resume Builder is temporarily unavailable" body="Please try again later.">
        <Link to={ANALYZE_PATH} className="btn-primary mt-6">Back to analysis</Link>
      </StatePanel>
    )
  }

  if (!user) {
    const destination = intent.method ? getResumeBuilderStartPath(true, intent.method) : '/resume-editor/new'
    const title = intent.method === 'upload' ? 'Sign in to import an existing resume'
      : intent.method === 'vault' ? 'Sign in to start from Career Vault' : 'Sign in to create a resume'
    return (
      <StatePanel title={title} body="Resume drafts are private and saved to your account so you can continue later.">
        <button type="button" className="btn-primary mt-6" disabled={!status.sign_in_available} onClick={() => signIn(destination)}>
          {status.sign_in_available ? 'Continue to sign in' : 'Sign-in unavailable'}
        </button>
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
          Just want a quick PDF?{' '}
          <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">
            Try it without an account
          </Link>
        </p>
      </StatePanel>
    )
  }

  async function openCreatedResume(operation: () => ReturnType<typeof createManualResume>) {
    if (working) return
    setWorking(true)
    setError(null)
    try {
      const created = await operation()
      if (!created.resume_id) throw new Error('We could not open the new resume. Please try again.')
      navigate(`/resume/${created.resume_id}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create this resume.')
      setWorking(false)
    }
  }

  async function handleVaultGenerate(event: React.FormEvent) {
    event.preventDefault()
    if (working) return

    const effectiveVault = showCustomVault && customVaultText.trim() ? customVaultText.trim() : vaultText.trim()
    if (!effectiveVault) {
      setError('Your Career Vault is empty. Add your achievements or paste your career notes below.')
      return
    }

    if (jobMode === 'url' && !jobUrl.trim()) {
      setError('Please provide a valid job posting URL.')
      return
    }

    if (jobMode === 'text' && !jobDescription.trim()) {
      setError('Please paste the target job description.')
      return
    }

    setWorking(true)
    setError(null)
    setSynthesisStage('Reading target job requirements...')

    try {
      if (jobMode === 'url') {
        setSynthesisStage('Extracting job details from link...')
      }

      setSynthesisStage('Matching achievements from your Career Vault...')
      const response = await generateResumeFromVault({
        target_role: targetRole.trim() || null,
        job_description: jobMode === 'text' ? jobDescription.trim() : null,
        job_url: jobMode === 'url' ? jobUrl.trim() : null,
        vault_text: showCustomVault && customVaultText.trim() ? customVaultText.trim() : null,
      })

      setSynthesisStage('Saving your tailored resume draft...')
      const created = await createManualResume(undefined, response.resume)
      if (!created.resume_id) {
        throw new Error('Could not initialize the new resume draft.')
      }

      try {
        sessionStorage.setItem(
          `resumeEditor_vaultGeneration_${created.resume_id}`,
          JSON.stringify({
            missing_fields: response.missing_fields,
            matched_competencies: response.matched_competencies,
            vault_bullets_used: response.vault_bullets_used,
          })
        )
      } catch {}

      navigate(`/resume/${created.resume_id}`, {
        state: {
          vaultGenerated: true,
          missing_fields: response.missing_fields,
          matched_competencies: response.matched_competencies,
          vault_bullets_used: response.vault_bullets_used,
        },
      })
    } catch (caught) {
      if (jobMode === 'url') {
        const fallback = resolveJdUrlFallback(caught, jobUrl)
        if (fallback) {
          setUrlFallback(fallback)
          setJobMode('text')
          if (!targetRole.trim() && fallback.role) {
            setTargetRole(fallback.role)
          }
          setError(null)
          setWorking(false)
          setSynthesisStage(null)
          window.setTimeout(() => jobDescInputRef.current?.focus(), 0)
          return
        }
      }
      setError(caught instanceof Error ? caught.message : 'Could not synthesize resume from Career Vault.')
      setWorking(false)
      setSynthesisStage(null)
    }
  }

  function chooseMethod(nextMethod: ResumeStartMethod) {
    setSelectedMethod(nextMethod)
    setError(null)
  }

  function selectFile(file: File | null) {
    setSourceFile(null)
    setError(null)
    if (!file) return
    const fileError = getResumeFileError(file)
    if (fileError) {
      setError(fileError)
      return
    }
    setSourceFile(file)
  }

  return (
    <div className="flex-1 flex flex-col justify-center py-4">
      <section className="mx-auto w-full max-w-5xl">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <Link to="/resume-editor" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800 transition-colors dark:text-brand-400 dark:hover:text-brand-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My resumes
          </Link>
        </motion.div>

        {intent.method ? (
          <header className="mb-3 mt-2">
            <h1 className="text-2xl font-bold tracking-tight text-content-primary">Create a resume</h1>
            <Link to="/resume-editor/new" replace onClick={() => setError(null)} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Choose another starting method
            </Link>
          </header>
        ) : (
          <>
            <motion.header
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="mt-2 mb-6"
            >
              <div className="text-[10px] font-bold tracking-widest text-brand-600 uppercase mb-1.5 dark:text-brand-400">CREATE RESUME</div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">Choose how to start</h1>
              <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
                Synthesize directly from your Career Vault, upload an existing PDF, or start from scratch.
              </p>
            </motion.header>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Resume starting method">
              {/* Card 1: Generate from Career Vault */}
              <button
                type="button"
                aria-pressed={method === 'vault'}
                onClick={() => chooseMethod('vault')}
                className={`group relative min-h-36 overflow-hidden rounded-3xl border p-5 text-left transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out shadow-xs hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] ${method === 'vault' ? 'border-brand-500 bg-brand-50/80 dark:border-zinc-500 dark:bg-zinc-800' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'}`}
              >
                <div className="flex items-center justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-200 ${method === 'vault' ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-600 group-hover:bg-brand-600 group-hover:text-white dark:bg-zinc-800 dark:text-brand-400'}`}>
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="rounded-full bg-slate-900 dark:bg-white px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white dark:text-zinc-950 uppercase">
                    1-Click Tailored
                  </span>
                </div>
                <span className="mt-4 block text-lg font-bold text-slate-900 dark:text-white">Generate from Career Vault</span>
                <span className="mt-1.5 block text-[13px] leading-relaxed text-slate-600 dark:text-zinc-400">Auto-tailor a complete resume from your vault notes matched to any target job description or link.</span>
              </button>

              {/* Card 2: Upload existing */}
              <button
                type="button"
                aria-pressed={method === 'upload'}
                onClick={() => chooseMethod('upload')}
                className={`group relative min-h-36 overflow-hidden rounded-3xl border p-5 text-left transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out shadow-xs hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] ${method === 'upload' ? 'border-brand-500 bg-brand-50/80 dark:border-zinc-500 dark:bg-zinc-800' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'}`}
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-200 ${method === 'upload' ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-600 group-hover:bg-brand-600 group-hover:text-white dark:bg-zinc-800 dark:text-brand-400'}`}>
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="mt-4 block text-lg font-bold text-slate-900 dark:text-white">Use an existing resume</span>
                <span className="mt-1.5 block text-[13px] leading-relaxed text-slate-600 dark:text-zinc-400">Upload a PDF or DOCX file, then review and update the information before saving.</span>
              </button>

              {/* Card 3: Scratch */}
              <button
                type="button"
                aria-pressed={method === 'scratch'}
                onClick={() => chooseMethod('scratch')}
                className={`group relative min-h-36 overflow-hidden rounded-3xl border p-5 text-left transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out shadow-xs hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] ${method === 'scratch' ? 'border-brand-500 bg-brand-50/80 dark:border-zinc-500 dark:bg-zinc-800' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'}`}
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-200 ${method === 'scratch' ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-600 group-hover:bg-brand-600 group-hover:text-white dark:bg-zinc-800 dark:text-brand-400'}`}>
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="mt-4 block text-lg font-bold text-slate-900 dark:text-white">Start from scratch</span>
                <span className="mt-1.5 block text-[13px] leading-relaxed text-slate-600 dark:text-zinc-400">Enter your details, work history, and skills one section at a time.</span>
              </button>
            </div>
            {intent.invalid && <p className="mt-2 text-sm text-content-secondary">{INVALID_RESUME_START_NOTICE}</p>}
          </>
        )}

        {/* Method 1: Vault Generator Form */}
        {method === 'vault' && (
          <motion.form 
            initial={{ opacity: 0, height: 0, scale: 0.98 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-5 overflow-hidden rounded-3xl border border-white/60 bg-white/70 p-5 sm:p-6 backdrop-blur-xl shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none" 
            onSubmit={handleVaultGenerate}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                  Synthesize Tailored Resume from Career Vault
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                  We match verified achievements from your Career Vault directly to the target role requirements.
                </p>
              </div>

              {/* Career Vault Quick Status */}
              <div className="shrink-0">
                {vaultWordCount > 0 ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{vaultWordCount.toLocaleString()} words in Vault</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Career Vault is empty</span>
                  </div>
                )}
              </div>
            </div>

            {/* Target Role Field */}
            <div className="mt-5">
              <label htmlFor="target-role-input" className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                Target role or title <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="target-role-input"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="E.g. Senior Backend Engineer / Staff Architect"
                disabled={working}
              />
            </div>

            {/* Target Job Input Mode Switcher */}
            <div className="mt-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                  Target job requirements
                </span>
                <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setJobMode('url')
                      setUrlFallback(null)
                    }}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      jobMode === 'url'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Job Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setJobMode('text')}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      jobMode === 'text'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                    Paste Text
                  </button>
                </div>
              </div>

              {jobMode === 'text' && urlFallback && (
                <div className="mb-2.5">
                  <JdUrlFallbackBanner
                    fallback={urlFallback}
                    compact
                    onPasteText={(pasted) => {
                      setJobDescription(pasted)
                      setError(null)
                      window.setTimeout(() => jobDescInputRef.current?.focus(), 0)
                    }}
                    onTryUrlAgain={() => {
                      setJobMode('url')
                      setUrlFallback(null)
                    }}
                  />
                </div>
              )}

              {jobMode === 'url' ? (
                <div>
                  <input
                    type="url"
                    id="job-url-input"
                    className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    value={jobUrl}
                    onChange={(e) => setJobUrl(e.target.value)}
                    placeholder="https://jobs.lever.co/... or https://boards.greenhouse.io/..."
                    required={jobMode === 'url'}
                    disabled={working}
                  />
                  <p className="mt-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Paste any direct job link from LinkedIn, Greenhouse, Lever, Workday, or corporate careers pages.
                  </p>
                </div>
              ) : (
                <div>
                  <textarea
                    ref={jobDescInputRef}
                    id="job-description-input"
                    rows={6}
                    className="w-full rounded-xl border border-slate-200 bg-white/80 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the target job requirements, responsibilities, and qualifications..."
                    required={jobMode === 'text'}
                    disabled={working}
                  />
                </div>
              )}
            </div>

            {/* Career Vault Source Customization / Notice */}
            <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {vaultWordCount > 0 ? (
                    <span>
                      Using your saved Career Vault notes as grounding source.{' '}
                      <button
                        type="button"
                        onClick={() => setVaultModalOpen(true)}
                        className="font-semibold text-brand-600 hover:underline dark:text-brand-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        View Vault <ExternalLink className="h-3 w-3" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-300 font-medium">
                      Your Career Vault is empty. Paste your career notes below or{' '}
                      <button
                        type="button"
                        onClick={() => setVaultModalOpen(true)}
                        className="underline font-semibold cursor-pointer"
                      >
                        open Career Vault
                      </button>.
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!showCustomVault && !customVaultText) {
                      setCustomVaultText(vaultText)
                    }
                    setShowCustomVault(!showCustomVault)
                  }}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 self-start sm:self-auto"
                >
                  {showCustomVault ? 'Use Default Vault' : vaultWordCount > 0 ? 'Tweak notes for this job' : 'Paste notes directly'}
                </button>
              </div>

              {showCustomVault && (
                <div className="mt-3">
                  <label htmlFor="custom-vault-notes" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Custom career notes for this generation:
                  </label>
                  <textarea
                    id="custom-vault-notes"
                    rows={5}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    value={customVaultText}
                    onChange={(e) => setCustomVaultText(e.target.value)}
                    placeholder="Candidate: Jane Doe&#10;Acme Corp (2021-2024) - Senior Engineer&#10;- Scaled microservices handling 25M daily requests&#10;- Cut p99 latency by 45% using Redis caching"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Notes entered here will only be used for this resume without modifying your permanent Career Vault.
                  </p>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" role="alert">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Generation Progress Indicator */}
            {working && synthesisStage && (
              <div
                role="status"
                aria-live="polite"
                aria-label="Resume generation progress"
                className="mt-4 overflow-hidden rounded-xl border border-brand-200 bg-brand-50/80 shadow-sm dark:border-brand-900/60 dark:bg-brand-950/50"
              >
                <div className="h-1.5 w-full bg-brand-100 dark:bg-brand-950 overflow-hidden">
                  <div
                    role="progressbar"
                    aria-label="Resume synthesis progress"
                    className="h-full bg-brand-600 dark:bg-brand-500 transition-all duration-500 ease-out"
                    style={{
                      width: synthesisStage.includes('requirements')
                        ? '25%'
                        : synthesisStage.includes('experiences')
                        ? '50%'
                        : synthesisStage.includes('accomplishments')
                        ? '75%'
                        : '90%',
                    }}
                  />
                </div>
                <div className="flex items-center gap-3 p-3.5">
                  <Loader2 className="h-4 w-4 animate-spin text-brand-600 dark:text-brand-400 shrink-0" />
                  <span className="text-xs font-semibold text-brand-800 dark:text-brand-300">
                    {synthesisStage}
                  </span>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="mt-5 flex items-center justify-end">
              <button
                type="submit"
                disabled={working || (jobMode === 'url' && !jobUrl.trim()) || (jobMode === 'text' && !jobDescription.trim())}
                aria-busy={working}
                className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-slate-900 hover:bg-brand-600 px-6 py-2.5 text-sm font-bold text-white shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 ${
                  working
                    ? 'cursor-wait opacity-90'
                    : (jobMode === 'url' && !jobUrl.trim()) || (jobMode === 'text' && !jobDescription.trim())
                    ? 'cursor-not-allowed opacity-50'
                    : 'active:scale-[0.98]'
                }`}
              >
                {working ? (
                  <>
                    <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                    <span className="absolute bottom-0 left-0 h-1 w-full bg-black/10 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                      <span className="block h-full w-full bg-white/90 animate-pulse" />
                    </span>
                    <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                    <span className="relative z-10">{synthesisStage || 'Synthesizing resume...'}</span>
                  </>
                ) : (
                  <>
                    <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-13deg)_translateX(-100%)] group-hover:duration-1000 group-hover:[transform:skew(-13deg)_translateX(100%)] pointer-events-none">
                      <div className="relative h-full w-8 bg-white/25" />
                    </div>
                    <Sparkles className="relative z-10 h-4 w-4" />
                    <span className="relative z-10">Generate Tailored Resume</span>
                  </>
                )}
              </button>
            </div>
          </motion.form>
        )}

        {/* Method 2: Upload Form */}
        {method === 'upload' && (
          <motion.form 
            initial={{ opacity: 0, height: 0, scale: 0.95 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-5 overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-5 sm:p-6 backdrop-blur-xl shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none" 
            onSubmit={(event) => {
              event.preventDefault()
              if (sourceFile) void openCreatedResume(() => importManualResume(sourceFile))
            }}
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Upload your current resume</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">We will use the file to prefill your resume. Review each field, especially if the original uses columns, tables, or unusual formatting.</p>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200">Resume file</span>
              <input
                type="file"
                accept={RESUME_FILE_ACCEPT}
                className="block w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:rounded-full file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-brand-700 hover:file:bg-brand-100 dark:file:bg-brand-950/60 dark:file:text-brand-300 dark:hover:file:bg-brand-900/60 transition-colors file:cursor-pointer cursor-pointer border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 rounded-2xl bg-white/50 dark:bg-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/80 hover:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                aria-describedby="new-resume-import-help"
                onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <p id="new-resume-import-help" className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">PDF, DOCX, TXT, or MD. Maximum 10 MB.</p>
            {error && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={!sourceFile || working}
              aria-busy={working}
              className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-slate-900 hover:bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 mt-4 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 ${
                working
                  ? 'cursor-wait opacity-90'
                  : !sourceFile
                  ? 'cursor-not-allowed opacity-50'
                  : 'active:scale-[0.98]'
              }`}
            >
              {working ? (
                <>
                  <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                  <span className="absolute bottom-0 left-0 h-1 w-full bg-black/10 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                    <span className="block h-full w-full bg-white/90 animate-pulse" />
                  </span>
                  <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                  <span className="relative z-10">Importing resume...</span>
                </>
              ) : (
                <>
                  <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-13deg)_translateX(-100%)] group-hover:duration-1000 group-hover:[transform:skew(-13deg)_translateX(100%)] pointer-events-none">
                    <div className="relative h-full w-8 bg-white/25" />
                  </div>
                  <span className="relative z-10">Import and continue</span>
                </>
              )}
            </button>
          </motion.form>
        )}

        {/* Method 3: Scratch Form */}
        {method === 'scratch' && (
          <motion.form 
            initial={{ opacity: 0, height: 0, scale: 0.95 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-5 overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-5 sm:p-6 backdrop-blur-xl shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none" 
            onSubmit={(event) => {
              event.preventDefault()
              const candidateName = fullName.trim()
              if (candidateName) void openCreatedResume(() => createManualResume(candidateName))
            }}
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Start with your name</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">Use the name you want employers to see. You will add the rest one section at a time.</p>
            <label className="mt-4 block max-w-lg">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200">Full name</span>
              <input
                className="w-full rounded-xl border-2 border-slate-200 bg-white/50 px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10 transition-all duration-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
                value={fullName}
                maxLength={200}
                autoComplete="name"
                placeholder="E.g. Jane Doe"
                required
                onChange={(event) => setFullName(event.target.value)}
              />
            </label>
            {error && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={!fullName.trim() || working}
              aria-busy={working}
              className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-slate-900 hover:bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 mt-4 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 ${
                working
                  ? 'cursor-wait opacity-90'
                  : !fullName.trim()
                  ? 'cursor-not-allowed opacity-50'
                  : 'active:scale-[0.98]'
              }`}
            >
              {working ? (
                <>
                  <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                  <span className="absolute bottom-0 left-0 h-1 w-full bg-black/10 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                    <span className="block h-full w-full bg-white/90 animate-pulse" />
                  </span>
                  <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                  <span className="relative z-10">Creating resume...</span>
                </>
              ) : (
                <>
                  <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-13deg)_translateX(-100%)] group-hover:duration-1000 group-hover:[transform:skew(-13deg)_translateX(100%)] pointer-events-none">
                    <div className="relative h-full w-8 bg-white/25" />
                  </div>
                  <span className="relative z-10">Create resume and continue</span>
                </>
              )}
            </button>
          </motion.form>
        )}
      </section>

      {vaultModalOpen && (
        <CareerVaultModal
          open={vaultModalOpen}
          onClose={() => setVaultModalOpen(false)}
          onVaultUpdated={handleVaultUpdated}
        />
      )}
    </div>
  )
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-xl py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{title}</h1><p className="mt-3 text-slate-600 dark:text-slate-300">{body}</p>{children}</section>
}