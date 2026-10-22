import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'

export default function AnalyzePage() {
  const { user } = useAuth()

  return (
    <div className="relative flex-1 flex flex-col justify-center overflow-hidden -mx-4 sm:-mx-6 px-4 sm:px-6">
      {/* Premium ambient background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] h-[500px] w-[500px] rounded-full bg-brand-400/20 blur-[130px]" />
        <div className="absolute bottom-[-10%] right-[-10%] h-[600px] w-[600px] rounded-full bg-[#ff2d95]/15 blur-[140px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-3xl flex flex-col justify-center pt-4 pb-4">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="mb-4 text-center"
        >
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Analyze your resume
          </h1>
          <p className="mx-auto mt-1 max-w-xl text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Compare your resume with a real job description. Get ATS fit, missing skills, and evidence-based resume suggestions.
          </p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-3xl border border-white/60 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/60 p-4 sm:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] backdrop-blur-xl"
        >
          <div className="mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/10 dark:bg-rose-950/40 border border-[#ff2d95]/30 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#ff2d95] dark:text-pink-300 uppercase mb-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff2d95]" />
              {user ? 'NEW ROLE' : 'START HERE'}
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Upload your documents</h2>
          </div>
          
          <AnalyzeForm />
          
          {!user && (
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="mt-4 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400 bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm rounded-xl p-3 border border-white/60 dark:border-slate-700/60 shadow-sm"
            >
              Free guest review. Your upload and report are not stored by TryResumeIQ. <br className="hidden sm:block" />Sign in before analyzing to save your work.
            </motion.p>
          )}
        </motion.div>
      </div>

      {/* Minimal Footer for Analyze Page */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="absolute bottom-4 inset-x-0 flex justify-center items-center gap-4 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 z-10"
      >
        <span>© {new Date().getFullYear()} TryResumeIQ - Built independently by Rahul Sharma</span>
        <Link to="/privacy" className="font-semibold text-slate-600 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Privacy</Link>
      </motion.div>
    </div>
  )
}
