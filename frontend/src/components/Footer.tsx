import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import BrandLogo from './BrandLogo'

const LINKS = {
  linkedin: 'https://www.linkedin.com/in/rasharma5076/',
  github: 'https://github.com/R-Aswathama',
}

export default function Footer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="mt-12 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0a0a] transition-colors">
        <div className="mx-auto flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 sm:px-6 lg:px-8 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          <span>© 2026 TryResumeIQ · Built independently by Rahul Sharma</span>
          <Link to="/privacy" className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Privacy</Link>
        </div>
      </footer>
    )
  }

  return (
    <motion.footer 
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      variants={{
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.1 } }
      }}
      className="border-t border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-[#0a0a0a]/85 backdrop-blur-xl mt-12 relative z-10 transition-colors"
    >
      <div className="mx-auto max-w-5xl px-6 py-8">
        <div className="grid gap-8 md:grid-cols-3">
          {/* Brand & Description */}
          <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: 'spring' } } }}>
            <BrandLogo variant="full" size="md" className="mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Build your resume. Prepare for your next opportunity.</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Start from scratch, download a readable PDF, and review job-specific feedback before deciding what to change.
            </p>
          </motion.div>

          {/* Links */}
          <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: 'spring' } } }}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Product</h3>
            <nav className="flex flex-col space-y-1.5 text-sm font-medium text-slate-500 dark:text-slate-400" aria-label="Footer product links">
              <Link to="/resume-editor/guest" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors w-fit">Resume builder</Link>
              <Link to="/analyze" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors w-fit">Resume checker</Link>
              <Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors w-fit">All tools</Link>
              <Link to="/privacy" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors w-fit">Privacy</Link>
            </nav>
          </motion.div>

          {/* Built By & Socials */}
          <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: 'spring' } } }}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Built by</h3>
            <div className="flex items-center gap-3 mb-4">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-slate-900 to-[#0a0a0a] border border-brand-500/30 text-sm font-bold text-brand-400 shadow-glow">RS</div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">Rahul Sharma</div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Independent project</div>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400 mb-4">
              Built to turn a messy job search into specific, reviewable next steps.
            </p>
            <div className="flex items-center gap-3">
              <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-[#141414] border border-slate-200/60 dark:border-white/10 hover:bg-white dark:hover:bg-[#1e1e1e] hover:border-brand-300 dark:hover:border-brand-500/50 hover:shadow-sm active:scale-[0.95] transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out text-slate-500 dark:text-slate-400" aria-label="LinkedIn">
                <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-brand-500 transition-colors" />
                <span className="text-xs font-semibold group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">LinkedIn</span>
              </a>
              <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-[#141414] border border-slate-200/60 dark:border-white/10 hover:bg-white dark:hover:bg-[#1e1e1e] hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-sm active:scale-[0.95] transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out text-slate-500 dark:text-slate-400" aria-label="GitHub">
                <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200 transition-colors" />
                <span className="text-xs font-semibold group-hover:text-slate-900 dark:group-hover:text-white transition-colors">GitHub</span>
              </a>
            </div>
          </motion.div>
        </div>

        {/* Bottom bar */}
        <motion.div variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { type: 'spring', delay: 0.3 } } }} className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-200/60 dark:border-white/10 pt-6 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} TryResumeIQ. All rights reserved.</p>
          <p>Private by default. Suggestions stay reviewable.</p>
        </motion.div>
      </div>
    </motion.footer>
  )
}
