import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import ResumeToolkit from '../components/ResumeToolkit'
import {
  CoverLetterFeature,
  ResumeBuilderClosing,
  ResumeBuilderHero,
  ResumeBuilderQuestions,
  ResumeBuilderSteps,
  ResumeBuilderTemplates,
  ResumeImportLink,
} from '../components/ResumeBuilderMarketing'

export default function ResumeBuilderPage() {
  return (
    <div className="marketing-page">
      <ResumeBuilderHero landing />
      <ResumeBuilderSteps />
      <ResumeToolkit />
      <CoverLetterFeature />
      <ResumeBuilderTemplates />
      <section aria-labelledby="builder-existing-heading" className="marketing-section grid gap-5 sm:grid-cols-2">
        <div>
          <p className="marketing-eyebrow">Already have a resume?</p>
          <h2 id="builder-existing-heading" className="marketing-heading">Keep your progress. Improve the next draft.</h2>
        </div>
        <div>
          <p className="text-base leading-7 text-slate-600">
            Import your current file to edit it, or compare it with a job description for role-specific feedback and interview preparation.
            Review the extracted details and any suggestions before using them.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to={ANALYZE_PATH} className="journey-btn-secondary">Check against a job</Link>
            <ResumeImportLink />
          </div>
        </div>
      </section>
      <ResumeBuilderQuestions />
      <ResumeBuilderClosing />
    </div>
  )
}
