import { motion } from 'framer-motion'
import { ArrowRight, Check, FileText, Zap, Layout, FileSearch, Shield, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { RESUME_DESIGN_PRESETS } from './ResumeEditor/resumeDesignPresets'

//
// 1. Hero Section
//
export function ModernHero() {
  const { user, status, loading } = useAuth()
  const available = !loading && status?.resume_editor_available
  const startPath = user ? '/resume-editor' : '/resume-editor/new'

  return (
    <section className="relative overflow-hidden pt-16 pb-24 lg:pt-32 lg:pb-32">
      {/* Background decoration */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-100/50 via-slate-50 to-slate-50"></div>
      
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-8 items-center">
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold text-brand-700 bg-brand-100/50 border border-brand-200/50 mb-6">
              <Zap className="h-4 w-4" /> TryResumeIQ 2.0 is live
            </div>
            
            <h1 className="text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 leading-[1.1]">
              Land Your Dream Job with an <span className="text-gradient">AI-Powered Resume</span>
            </h1>
            
            <p className="mt-6 text-lg text-slate-600 leading-relaxed max-w-xl">
              Build a professional resume in minutes, analyze it against real job descriptions, and generate tailored cover letters. Free to download.
            </p>
            
            <div className="mt-10 flex flex-col sm:flex-row gap-4">
              {available ? (
                <Link to={startPath} className="btn-primary min-h-14 px-8 text-base shadow-lg shadow-brand-500/20 hover:shadow-brand-500/40 transition-all">
                  Get Started for Free <ArrowRight className="h-5 w-5" />
                </Link>
              ) : (
                <button type="button" disabled className="btn-primary min-h-14 px-8 text-base opacity-50 cursor-not-allowed">
                  Builder Unavailable
                </button>
              )}
              
              <a href="#analyze" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-3.5 text-base font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50 transition-all min-h-14">
                <Play className="h-5 w-5 text-slate-400" /> See How it Works
              </a>
            </div>
            {!user && (
              <div className="mt-4">
                <Link to="/login" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                  Sign in to save, tailor, and unlock more templates
                </Link>
              </div>
            )}
          </motion.div>

          {/* Hero Visual Mockup */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="relative lg:ml-auto"
          >
            <div className="relative rounded-2xl bg-white/40 p-2 shadow-2xl ring-1 ring-slate-900/5 backdrop-blur-xl max-w-md mx-auto">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-inner">
                <div className="bg-slate-50 border-b border-slate-100 p-4 flex items-center justify-between">
                  <div className="flex gap-2">
                    <div className="w-3 h-3 rounded-full bg-rose-400"></div>
                    <div className="w-3 h-3 rounded-full bg-amber-400"></div>
                    <div className="w-3 h-3 rounded-full bg-emerald-400"></div>
                  </div>
                  <div className="text-xs font-medium text-slate-500">Analysis complete</div>
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-4 mb-6">
                    <div className="h-16 w-16 rounded-full border-4 border-emerald-100 flex items-center justify-center bg-emerald-50">
                      <span className="text-xl font-bold text-emerald-600">98%</span>
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">Excellent Match</h3>
                      <p className="text-sm text-slate-500">Software Engineer at TechCorp</p>
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    {[
                      { label: 'React / TypeScript', status: 'Found', color: 'text-emerald-600', bg: 'bg-emerald-50' },
                      { label: 'System Architecture', status: 'Added by AI', color: 'text-brand-600', bg: 'bg-brand-50' },
                      { label: 'Action Verbs Used', status: 'Optimized', color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    ].map((item, i) => (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.8 + (i * 0.2) }}
                        key={i} 
                        className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50/50"
                      >
                        <span className="text-sm font-medium text-slate-700">{item.label}</span>
                        <span className={`text-xs font-semibold px-2 py-1 rounded-md ${item.bg} ${item.color}`}>
                          {item.status}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            
            {/* Floating decoration */}
            <motion.div 
              animate={{ y: [0, -10, 0] }}
              transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
              className="absolute -bottom-6 -left-6 glass-panel p-4 rounded-xl flex items-center gap-3"
            >
              <div className="bg-brand-100 p-2 rounded-lg text-brand-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">PDF Exported</p>
                <p className="text-xs text-slate-500">Just now</p>
              </div>
            </motion.div>
          </motion.div>

        </div>
      </div>
    </section>
  )
}


//
// 3. Bento Features
//
export function BentoFeatures() {
  const preset = RESUME_DESIGN_PRESETS.professional

  return (
    <section id="resume-toolkit" className="py-16 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Everything you need to stand out
          </h2>
          <p className="mt-4 text-lg text-slate-600">
            A powerful suite of tools designed to get your application past the ATS and into the hands of a hiring manager.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          
          {/* Large Card: Builder */}
          <motion.div 
            id="builder"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6 }}
            whileHover={{ y: -5 }}
            className="md:col-span-2 card p-8 premium-shadow relative overflow-hidden flex flex-col md:flex-row gap-8 items-center bg-white scroll-mt-24"
          >
            <div className="flex-1">
              <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center text-purple-600 mb-6">
                <Shield className="h-6 w-6" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">Intelligent Builder</h3>
              <p className="text-slate-600 mb-6">
                Guided sections, live PDF preview, and smart formatting. No design skills required. Your data is never used to train third-party AI models.
              </p>
              <Link to="/resume-editor" className="text-brand-600 font-semibold hover:text-brand-700 inline-flex items-center gap-1">
                Explore the builder <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="w-full md:w-1/3 flex-shrink-0">
              <img 
                src={preset.previewImage} 
                alt="Resume template preview" 
                className="w-full h-auto rounded-lg border border-slate-200 shadow-sm rotate-2 hover:rotate-0 transition-transform duration-500"
              />
            </div>
          </motion.div>

          {/* Medium Card: AI Cover Letters */}
          <motion.div 
            id="cover-letters"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6, delay: 0.15 }}
            whileHover={{ y: -5 }}
            className="card p-8 premium-shadow bg-slate-900 text-white overflow-hidden relative scroll-mt-24"
          >
            <div className="relative z-10">
              <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-indigo-400 mb-6 border border-slate-700">
                <Zap className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold mb-2">AI Cover Letters</h3>
              <p className="text-slate-400 text-sm">
                Generate tailored cover letters instantly based on your resume and the target role.
              </p>
            </div>
            <div className="absolute top-0 right-0 p-32 bg-indigo-500 rounded-full blur-[100px] opacity-20"></div>
          </motion.div>

          {/* Full Width Card: Beautiful Templates */}
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6, delay: 0.3 }}
            whileHover={{ y: -5 }}
            className="md:col-span-3 card p-8 premium-shadow relative overflow-hidden flex flex-col md:flex-row items-center gap-8 bg-gradient-to-br from-white to-amber-50/30"
          >
            <div className="w-full md:w-1/3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center text-amber-600 mb-6">
                <Layout className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Clean Templates</h3>
              <p className="text-slate-600 text-sm mb-6">
                Start with the Classic layout. Generated by a high-fidelity PDF renderer to look perfect on any screen or printer. Ensure your resume never looks broken.
              </p>
            </div>
            <div className="flex-1 flex gap-4 overflow-hidden relative w-full mask-image-fade-right">
              {/* Displaying a couple of templates overlapping */}
              <img src={preset.previewImage} className="w-48 rounded shadow-lg border border-slate-200" alt="template 1" />
              <img src={preset.previewImage} className="w-48 rounded shadow-lg border border-slate-200 opacity-60 translate-y-4" alt="template 2" />
              <img src={preset.previewImage} className="w-48 rounded shadow-lg border border-slate-200 opacity-30 translate-y-8" alt="template 3" />
            </div>
          </motion.div>

        </div>
      </div>
    </section>
  )
}

//
// 4. Wall of Love (Testimonials)
//
export function WallOfLove() {
  const testimonials = [
    { quote: "TryResumeIQ highlighted exactly what I was missing for the Senior Dev role. Added those keywords, got the interview next day.", name: "Sarah J.", role: "Senior Software Engineer" },
    { quote: "The PDF export is so clean. I love that I didn't have to fiddle with margins in Word for 3 hours just to add one bullet point.", name: "Michael T.", role: "Product Manager" },
    { quote: "The ATS checker is a game-changer. It literally told me how my resume would be parsed before I submitted it.", name: "Elena R.", role: "Data Analyst" }
  ]

  return (
    <section className="py-16 bg-white border-t border-slate-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold text-slate-900">Loved by job seekers</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {testimonials.map((t, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="glass-panel p-6 rounded-2xl"
            >
              <div className="flex gap-1 mb-4 text-amber-400">
                {[1,2,3,4,5].map(star => (
                  <svg key={star} className="w-5 h-5 fill-current" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>
              <p className="text-slate-700 italic mb-6">"{t.quote}"</p>
              <div>
                <p className="font-semibold text-slate-900">{t.name}</p>
                <p className="text-sm text-slate-500">{t.role}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

//
// 5. Bottom CTA
//
export function BottomCTA() {
  const { user } = useAuth()
  const startPath = user ? '/resume-editor' : '/resume-editor/new'

  return (
    <section className="py-16 bg-brand-900 relative overflow-hidden">
      <div className="absolute inset-0 opacity-20">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-brand-500 rounded-full blur-[100px]"></div>
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-indigo-500 rounded-full blur-[100px]"></div>
      </div>
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center"
      >
        <h2 className="text-4xl font-bold text-white mb-6">Ready to stand out?</h2>
        <p className="text-xl text-brand-100 mb-10 max-w-2xl mx-auto">
          Join thousands of successful candidates who used TryResumeIQ to land their next big role.
        </p>
        <Link 
          to={startPath} 
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-4 text-lg font-bold text-brand-900 shadow-xl hover:bg-brand-50 hover:scale-105 transition-all duration-300"
        >
          Build Your Resume Now <ArrowRight className="h-5 w-5" />
        </Link>
        <p className="mt-6 text-sm text-brand-200/60">Free to use. No account required to start.</p>
      </motion.div>
    </section>
  )
}
