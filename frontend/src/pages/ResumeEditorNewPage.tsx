import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, FileText, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { createManualResume, importManualResume } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'

type StartMethod = 'upload' | 'scratch'

export default function ResumeEditorNewPage() {
  const { user, status, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const [method, setMethod] = useState<StartMethod | null>(null)
  const [fullName, setFullName] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || fullName) return
    setFullName(user.display_name?.trim() || '')
  }, [fullName, user])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <StatePanel title="Resume Builder is temporarily unavailable" body="Please try again later.">
        <Link to="/" className="btn-primary mt-6">Back to analysis</Link>
      </StatePanel>
    )
  }

  if (!user) {
    return (
      <StatePanel title="Sign in to create a resume" body="Resume drafts are private and saved to your account so you can continue later.">
        <button type="button" className="btn-primary mt-6" onClick={() => signIn('/resume-editor/new')}>
          Continue to sign in
        </button>
        <p className="mt-4 text-sm text-slate-600">
          Just want a quick PDF?{' '}
          <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800">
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

  function chooseMethod(nextMethod: StartMethod) {
    setMethod(nextMethod)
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
    <div className="relative flex-1 flex flex-col justify-center overflow-hidden -mx-4 sm:-mx-6 px-4 sm:px-6">
      {/* Premium Background Elements */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] h-[500px] w-[500px] rounded-full bg-brand-200/50 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] h-[600px] w-[600px] rounded-full bg-indigo-200/40 blur-[140px]" />
      </div>

      <section className="relative z-10 mx-auto w-full max-w-4xl py-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <Link to="/resume-editor" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800 transition-colors">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My resumes
          </Link>
        </motion.div>

        <motion.header 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="mt-2 mb-6"
        >
          <div className="text-[10px] font-bold tracking-widest text-brand-600 uppercase mb-1.5">START FRESH</div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Create a new resume</h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            Import an existing PDF or start from scratch. Sign in to save your progress automatically.
          </p>
        </motion.header>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="grid gap-5 sm:grid-cols-2" role="group" aria-label="Resume starting method"
        >
          <button
            type="button"
            aria-pressed={method === 'upload'}
            onClick={() => chooseMethod('upload')}
            className={`group relative min-h-32 overflow-hidden rounded-3xl border p-5 text-left transition-all duration-300 backdrop-blur-xl shadow-sm hover:-translate-y-1 hover:shadow-xl ${method === 'upload' ? 'border-brand-500 bg-brand-50/80 shadow-brand-500/20' : 'border-white/60 bg-white/60 hover:border-brand-300 hover:bg-white/80'}`}
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-300 ${method === 'upload' ? 'bg-brand-600 text-white shadow-lg shadow-brand-500/30' : 'bg-brand-100 text-brand-600 group-hover:bg-brand-600 group-hover:text-white group-hover:shadow-lg group-hover:shadow-brand-500/30'}`}>
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="mt-4 block text-lg font-bold text-slate-900">Use an existing resume</span>
            <span className="mt-1.5 block text-[13px] leading-relaxed text-slate-600">Upload a file, then review and update the information before saving.</span>
          </button>

          <button
            type="button"
            aria-pressed={method === 'scratch'}
            onClick={() => chooseMethod('scratch')}
            className={`group relative min-h-32 overflow-hidden rounded-3xl border p-5 text-left transition-all duration-300 backdrop-blur-xl shadow-sm hover:-translate-y-1 hover:shadow-xl ${method === 'scratch' ? 'border-brand-500 bg-brand-50/80 shadow-brand-500/20' : 'border-white/60 bg-white/60 hover:border-brand-300 hover:bg-white/80'}`}
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-300 ${method === 'scratch' ? 'bg-brand-600 text-white shadow-lg shadow-brand-500/30' : 'bg-brand-100 text-brand-600 group-hover:bg-brand-600 group-hover:text-white group-hover:shadow-lg group-hover:shadow-brand-500/30'}`}>
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="mt-4 block text-lg font-bold text-slate-900">Start from scratch</span>
            <span className="mt-1.5 block text-[13px] leading-relaxed text-slate-600">Enter your details and experience one section at a time.</span>
          </button>
        </motion.div>

        {method === 'upload' && (
          <motion.form 
            initial={{ opacity: 0, height: 0, scale: 0.95 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-4 overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-slate-200/50" 
            onSubmit={(event) => {
              event.preventDefault()
              if (sourceFile) void openCreatedResume(() => importManualResume(sourceFile))
            }}
          >
            <h2 className="text-lg font-bold text-slate-900">Upload your current resume</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600 max-w-2xl">We will use the file to prefill your resume. Review each field, especially if the original uses columns, tables, or unusual formatting.</p>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">Resume file</span>
              <input
                type="file"
                accept={RESUME_FILE_ACCEPT}
                className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-full file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-brand-700 hover:file:bg-brand-100 transition-colors file:cursor-pointer cursor-pointer border-2 border-dashed border-slate-300 p-4 rounded-2xl bg-white/50 hover:bg-slate-50/50 hover:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                aria-describedby="new-resume-import-help"
                onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <p id="new-resume-import-help" className="mt-2 text-[11px] font-medium text-slate-500">PDF, DOCX, TXT, or MD. Maximum 10 MB.</p>
            {error && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700" role="alert">{error}</p>}
            <button type="submit" className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 mt-4" disabled={!sourceFile || working}>
              {working ? 'Importing...' : 'Import and continue'}
            </button>
          </motion.form>
        )}

        {method === 'scratch' && (
          <motion.form 
            initial={{ opacity: 0, height: 0, scale: 0.95 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-4 overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-slate-200/50" 
            onSubmit={(event) => {
              event.preventDefault()
              const candidateName = fullName.trim()
              if (candidateName) void openCreatedResume(() => createManualResume(candidateName))
            }}
          >
            <h2 className="text-lg font-bold text-slate-900">Start with your name</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600 max-w-2xl">Use the name you want employers to see. You will add the rest one section at a time.</p>
            <label className="mt-4 block max-w-lg">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">Full name</span>
              <input
                className="w-full rounded-xl border-2 border-slate-200 bg-white/50 px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10 transition-all duration-300"
                value={fullName}
                maxLength={200}
                autoComplete="name"
                placeholder="E.g. Jane Doe"
                required
                onChange={(event) => setFullName(event.target.value)}
              />
            </label>
            {error && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700" role="alert">{error}</p>}
            <button type="submit" className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 mt-4" disabled={!fullName.trim() || working}>
              {working ? 'Creating resume...' : 'Create resume and continue'}
            </button>
          </motion.form>
        )}
      </section>
    </div>
  )
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-xl py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900">{title}</h1><p className="mt-3 text-slate-600">{body}</p>{children}</section>
}