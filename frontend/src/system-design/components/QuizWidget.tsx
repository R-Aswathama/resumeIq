import { useState } from 'react'
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react'
import type { QuizQuestion } from '../types'

interface QuizWidgetProps {
  lessonSlug: string
  questions: QuizQuestion[]
}

export default function QuizWidget({ lessonSlug, questions }: QuizWidgetProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({})

  const handleSelect = (questionId: string, optionIndex: number) => {
    if (submitted[questionId]) return // already answered
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }))
    setSubmitted((prev) => ({ ...prev, [questionId]: true }))

    // Persist score to localStorage
    try {
      const stored = localStorage.getItem('system-design-progress')
      const parsed = stored ? JSON.parse(stored) : { completedLessons: [], bookmarkedLessons: [], quizScores: {} }
      const isCorrect = questions.find((q) => q.id === questionId)?.correctIndex === optionIndex
      if (isCorrect) {
        parsed.quizScores = parsed.quizScores || {}
        parsed.quizScores[`${lessonSlug}-${questionId}`] = 1
        localStorage.setItem('system-design-progress', JSON.stringify(parsed))
      }
    } catch {
      // Ignore storage errors
    }
  }

  const answeredCount = Object.keys(submitted).length
  const correctCount = questions.filter(
    (q) => submitted[q.id] && selectedAnswers[q.id] === q.correctIndex,
  ).length

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-8 shadow-lg my-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4 mb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 mb-1.5">
            <HelpCircle className="h-3 w-3" />
            <span>Knowledge Verification</span>
          </div>
          <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Concept Check & Reasoning Quiz
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Test engineering instincts over rote memorization.
          </p>
        </div>

        {answeredCount > 0 && (
          <div className="text-right">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Score</span>
            <div className="text-lg font-black text-teal-600 dark:text-teal-400">
              {correctCount} / {questions.length}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-8">
        {questions.map((q, qIndex) => {
          const isAnswered = Boolean(submitted[q.id])
          const selectedIdx = selectedAnswers[q.id]
          const isCorrect = isAnswered && selectedIdx === q.correctIndex

          return (
            <div key={q.id} className="space-y-3">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                  {qIndex + 1}
                </span>
                <span>{q.question}</span>
              </h4>

              <div className="grid gap-2 sm:gap-2.5 pl-7">
                {q.options.map((option, optIdx) => {
                  const isThisSelected = isAnswered && selectedIdx === optIdx
                  const isThisCorrectAnswer = isAnswered && q.correctIndex === optIdx

                  let btnStyle = 'border-slate-200 dark:border-slate-800 hover:border-teal-500/50 bg-slate-50/50 dark:bg-slate-950/40 text-slate-700 dark:text-slate-300'

                  if (isAnswered) {
                    if (isThisCorrectAnswer) {
                      btnStyle = 'border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-semibold'
                    } else if (isThisSelected) {
                      btnStyle = 'border-rose-500 bg-rose-500/10 text-rose-900 dark:text-rose-200 font-semibold'
                    } else {
                      btnStyle = 'border-slate-200/50 dark:border-slate-800/50 opacity-40 text-slate-500'
                    }
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelect(q.id, optIdx)}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm transition-all flex items-center justify-between gap-3 ${btnStyle}`}
                    >
                      <span>{option}</span>
                      {isAnswered && isThisCorrectAnswer && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                      {isAnswered && isThisSelected && !isThisCorrectAnswer && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Explanation Dropdown on Answer */}
              {isAnswered && (
                <div className={`mt-3 pl-7`}>
                  <div className={`p-4 rounded-xl border text-xs leading-relaxed ${
                    isCorrect
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-500/30 text-amber-900 dark:text-amber-200'
                  }`}>
                    <span className="font-bold uppercase tracking-wider block mb-1">
                      {isCorrect ? '✓ Explanation' : 'Insight'}
                    </span>
                    {q.explanation}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
