import { useState } from 'react'
import { Bold, Lightbulb, Plus, Trash2 } from 'lucide-react'
import type { EditorTab } from './types'
import type { StructuredResume, StructuredResumeBullet, AnalysisResult } from '../../types'

interface ResumeSectionEditorProps {
  activeTab: EditorTab
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  guidance?: AnalysisResult | null
}

function getSuggestionsForSection(guidance: AnalysisResult | undefined | null, section: EditorTab) {
  if (!guidance) return { additions: [], missing_skills: false }
  
  const sectionMap: Record<EditorTab, string> = {
    contact: 'contact',
    summary: 'summary',
    experience: 'experience',
    projects: 'projects',
    education: 'education',
    achievements: 'achievements',
    skills: 'skills',
  }
  
  const sectionName = sectionMap[section]
  const additions = guidance.resume_additions.filter(
    (add) => add.section.toLowerCase() === sectionName
  )
  const missing_skills = section === 'skills' && guidance.missing_skills.length > 0
  
  return { additions, missing_skills }
}

function id(prefix: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  return `${prefix}-${suffix}`
}

function copy(document: StructuredResume): StructuredResume {
  return structuredClone(document)
}

function text(value: string | null | undefined): string {
  return value ?? ''
}

const fieldClass = 'input'

export default function ResumeSectionEditor({ activeTab, document, onChange, guidance }: ResumeSectionEditorProps) {
  const { additions, missing_skills } = getSuggestionsForSection(guidance, activeTab)
  
  if (activeTab === 'contact') {
    const updateContact = (field: 'full_name' | 'email' | 'phone' | 'location', value: string) => {
      const next = copy(document)
      if (field === 'full_name') next.contact.full_name = value
      else next.contact[field] = value || null
      onChange(next)
    }
    return (
      <div className="grid gap-5">
        <h2 className="text-lg font-semibold text-slate-900">Contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" value={document.contact.full_name} onChange={(value) => updateContact('full_name', value)} />
          <Field label="Professional email" type="email" placeholder="name@example.com" value={text(document.contact.email)} onChange={(value) => updateContact('email', value)} />
          <Field label="Phone" placeholder="+1 555 010 1234" value={text(document.contact.phone)} onChange={(value) => updateContact('phone', value)} />
          <Field label="City or region" placeholder="Austin, TX" value={text(document.contact.location)} onChange={(value) => updateContact('location', value)} />
        </div>
        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Links</h3>
            <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-700" onClick={() => {
              const next = copy(document)
              next.contact.links.push({ id: id('contact-link'), label: '', url: '' })
              onChange(next)
            }}><Plus className="h-4 w-4" aria-hidden="true" /> Add link</button>
          </div>
          {document.contact.links.map((link, index) => (
            <div key={link.id} className="grid gap-2 border-b border-slate-200 pb-3 sm:grid-cols-[10rem_1fr_auto]">
              <input aria-label="Link label" className={fieldClass} value={link.label} placeholder="LinkedIn" onChange={(event) => {
                const next = copy(document); next.contact.links[index].label = event.target.value; onChange(next)
              }} />
              <input aria-label="Link URL" type="url" className={fieldClass} value={link.url} placeholder="https://linkedin.com/in/your-name" onChange={(event) => {
                const next = copy(document); next.contact.links[index].url = event.target.value; onChange(next)
              }} />
              <RemoveButton onClick={() => {
                const next = copy(document); next.contact.links.splice(index, 1); onChange(next)
              }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (activeTab === 'summary') {
    return (
      <div className="grid gap-4">
        {additions.length > 0 && <SectionSuggestions suggestions={additions} />}
        <label>
          <span className="label">Professional summary</span>
          <textarea className="input min-h-44 resize-y" value={text(document.summary)} onChange={(event) => {
            const next = copy(document); next.summary = event.target.value || null; onChange(next)
          }} />
        </label>
      </div>
    )
  }

  if (activeTab === 'experience') {
    return (
      <div className="grid gap-4">
        {additions.length > 0 && <SectionSuggestions suggestions={additions} />}
        <Entries title="Experience" addLabel="Add experience" onAdd={() => {
          const next = copy(document)
          next.experience.push({ id: id('experience'), organization: '', title: '', title_bold: false, bullets: [] })
          onChange(next)
        }}>
          {document.experience.map((entry, index) => (
          <Entry key={entry.id} title={entry.organization || entry.title || `Experience ${index + 1}`} onRemove={() => {
            const next = copy(document); next.experience.splice(index, 1); onChange(next)
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['organization', 'title', 'location', 'start_date', 'end_date'] as const).map((field) => (
                field === 'title' ? (
                  <RoleTitleField
                    key={field}
                    entryId={entry.id}
                    value={entry.title}
                    bold={Boolean(entry.title_bold)}
                    onChange={(value) => {
                      const next = copy(document); next.experience[index].title = value; onChange(next)
                    }}
                    onBoldChange={(value) => {
                      const next = copy(document); next.experience[index].title_bold = value; onChange(next)
                    }}
                  />
                ) : (
                  <Field key={field} label={field === 'organization' ? 'Company or organization (optional)' : field === 'location' ? 'Location (optional)' : label(field)} placeholder={fieldPlaceholder(field)} value={text(entry[field])} onChange={(value) => {
                    const next = copy(document)
                    if (field === 'organization') next.experience[index][field] = value || null
                    else next.experience[index][field] = value || null
                    onChange(next)
                  }} />
                )
              ))}
            </div>
            <BulletEditor label="Experience bullets" bullets={entry.bullets} onChange={(bullets) => {
              const next = copy(document); next.experience[index].bullets = bullets; onChange(next)
            }} />
          </Entry>
        ))}
      </Entries>
      </div>
    )
  }

  if (activeTab === 'education') {
    return (
      <Entries title="Education" addLabel="Add education" onAdd={() => {
        const next = copy(document)
        next.education.push({ id: id('education'), institution: '', credential: '', details: [] })
        onChange(next)
      }}>
        {document.education.map((entry, index) => (
          <Entry key={entry.id} title={entry.institution || `Education ${index + 1}`} onRemove={() => {
            const next = copy(document); next.education.splice(index, 1); onChange(next)
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['institution', 'credential', 'location', 'start_date', 'end_date'] as const).map((field) => (
                <Field key={field} label={label(field)} placeholder={fieldPlaceholder(field)} value={text(entry[field])} onChange={(value) => {
                  const next = copy(document)
                  if (field === 'institution' || field === 'credential') next.education[index][field] = value
                  else next.education[index][field] = value || null
                  onChange(next)
                }} />
              ))}
            </div>
            <BulletEditor label="Education details" bullets={entry.details} onChange={(details) => {
              const next = copy(document); next.education[index].details = details; onChange(next)
            }} />
          </Entry>
        ))}
      </Entries>
    )
  }

  if (activeTab === 'projects') {
    return (
      <Entries title="Projects" addLabel="Add project" onAdd={() => {
        const next = copy(document)
        next.projects.push({ id: id('project'), name: '', summary: null, links: [], technologies: [], bullets: [] })
        onChange(next)
      }}>
        {document.projects.map((entry, index) => (
          <Entry key={entry.id} title={entry.name || `Project ${index + 1}`} onRemove={() => {
            const next = copy(document); next.projects.splice(index, 1); onChange(next)
          }}>
            <Field label="Project name" placeholder="Campus Event Planner" value={entry.name} onChange={(value) => {
              const next = copy(document); next.projects[index].name = value; onChange(next)
            }} />
            <label>
              <span className="label">Summary</span>
              <textarea className="input min-h-24 resize-y" value={text(entry.summary)} placeholder="What the project does and why you built it" onChange={(event) => {
                const next = copy(document); next.projects[index].summary = event.target.value || null; onChange(next)
              }} />
            </label>
            <Field label="Technologies (comma separated)" placeholder="React, Python, PostgreSQL" value={entry.technologies.join(', ')} onChange={(value) => {
              const next = copy(document)
              next.projects[index].technologies = value.split(',').map((item) => item.trim()).filter(Boolean)
              onChange(next)
            }} />
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Project links</span>
                <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-700" onClick={() => {
                  const next = copy(document)
                  next.projects[index].links.push({ id: id('project-link'), label: '', url: '' })
                  onChange(next)
                }}><Plus className="h-4 w-4" aria-hidden="true" /> Add link</button>
              </div>
              {entry.links.map((link, linkIndex) => (
                <div key={link.id} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
                  <input aria-label="Project link label" className={fieldClass} value={link.label} placeholder="Live demo" onChange={(event) => {
                    const next = copy(document); next.projects[index].links[linkIndex].label = event.target.value; onChange(next)
                  }} />
                  <input aria-label="Project link URL" type="url" className={fieldClass} value={link.url} placeholder="https://example.com/project" onChange={(event) => {
                    const next = copy(document); next.projects[index].links[linkIndex].url = event.target.value; onChange(next)
                  }} />
                  <RemoveButton onClick={() => {
                    const next = copy(document); next.projects[index].links.splice(linkIndex, 1); onChange(next)
                  }} />
                </div>
              ))}
            </div>
            <BulletEditor label="Project bullets" bullets={entry.bullets} onChange={(bullets) => {
              const next = copy(document); next.projects[index].bullets = bullets; onChange(next)
            }} />
          </Entry>
        ))}
      </Entries>
    )
  }

  if (activeTab === 'achievements') {
    return (
      <Entries title="Achievements" addLabel="Add achievement" onAdd={() => {
        const next = copy(document); next.achievements.push({ id: id('achievement'), text: '' }); onChange(next)
      }}>
        {document.achievements.map((entry, index) => (
          <div key={entry.id} className="grid gap-2 border-b border-slate-200 pb-4 sm:grid-cols-[1fr_16rem_auto]">
            <textarea aria-label={`Achievement ${index + 1}`} className="input min-h-20 resize-y" value={entry.text} placeholder="Won first place at the 2026 campus hackathon" onChange={(event) => {
              const next = copy(document); next.achievements[index].text = event.target.value; onChange(next)
            }} />
            <input aria-label={`Achievement ${index + 1} URL`} type="url" className="input" value={text(entry.url)} placeholder="Optional evidence URL" onChange={(event) => {
              const next = copy(document); next.achievements[index].url = event.target.value || null; onChange(next)
            }} />
            <RemoveButton onClick={() => {
              const next = copy(document); next.achievements.splice(index, 1); onChange(next)
            }} />
          </div>
        ))}
      </Entries>
    )
  }

  return (
    <div className="grid gap-4">
      {(additions.length > 0 || missing_skills) && (
        <SectionSuggestions 
          suggestions={additions} 
          missing_skills={missing_skills ? guidance?.missing_skills : undefined}
        />
      )}
      <Entries title="Skills" addLabel="Add skill group" onAdd={() => {
        const next = copy(document); next.skills.push({ id: id('skill-group'), label: '', skills: [] }); onChange(next)
      }}>
      {document.skills.map((group, index) => (
        <div key={group.id} className="grid gap-3 border-b border-slate-200 pb-4 sm:grid-cols-[12rem_1fr_auto]">
          <input aria-label="Skill category" className={fieldClass} value={group.label} placeholder="Languages" onChange={(event) => {
            const next = copy(document); next.skills[index].label = event.target.value; onChange(next)
          }} />
          <input aria-label="Skills" className={fieldClass} value={group.skills.join(', ')} placeholder="Python, Java, TypeScript" onChange={(event) => {
            const next = copy(document)
            next.skills[index].skills = event.target.value.split(',').map((item) => item.trim()).filter(Boolean)
            onChange(next)
          }} />
          <RemoveButton onClick={() => {
            const next = copy(document); next.skills.splice(index, 1); onChange(next)
          }} />
        </div>
      ))}
    </Entries>
    </div>
  )
}

function SectionSuggestions({ suggestions, missing_skills }: { suggestions: Array<{ section: string; add: string; reason: string }>; missing_skills?: string[] }) {
  const [open, setOpen] = useState(false)
  
  if (suggestions.length === 0 && (!missing_skills || missing_skills.length === 0)) {
    return null
  }
  
  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50 p-4" open={open}>
      <summary 
        className="cursor-pointer select-none font-semibold text-amber-900 hover:text-amber-950"
        onClick={() => setOpen(!open)}
      >
        <span className="inline-flex items-center gap-2"><Lightbulb className="h-4 w-4" aria-hidden="true" /> {suggestions.length + (missing_skills?.length || 0)} suggestion{suggestions.length + (missing_skills?.length || 0) === 1 ? '' : 's'} for this section</span>
      </summary>
      <div className="mt-3 space-y-3 border-t border-amber-200 pt-3">
        {suggestions.map((suggestion, idx) => (
          <div key={idx} className="text-sm">
            <p className="font-medium text-amber-900">{suggestion.add}</p>
            <p className="mt-1 text-amber-800">{suggestion.reason}</p>
          </div>
        ))}
        {missing_skills && missing_skills.length > 0 && (
          <div>
            <p className="font-medium text-amber-900">Skills to add if truthful:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {missing_skills.map((skill) => (
                <span key={skill} className="rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  )
}

function Field({ label: fieldLabel, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string }) {
  return <label><span className="label">{fieldLabel}</span><input type={type} className={fieldClass} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} /></label>
}

function RoleTitleField({ entryId, value, bold, onChange, onBoldChange }: { entryId: string; value: string; bold: boolean; onChange: (value: string) => void; onBoldChange: (value: boolean) => void }) {
  const inputId = `${entryId}-title`
  return <div><label className="label" htmlFor={inputId}>Role or title</label><div className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-2"><input id={inputId} className={fieldClass} value={value} placeholder={fieldPlaceholder('title')} onChange={(event) => onChange(event.target.value)} /><button type="button" aria-label="Bold role title" aria-pressed={bold} title={bold ? 'Turn off bold role title' : 'Bold role title'} onClick={() => onBoldChange(!bold)} className={`grid h-11 w-11 place-items-center rounded-lg border transition focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 ${bold ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'}`}><Bold className="h-4 w-4" aria-hidden="true" /></button></div></div>
}

function Entries({ title, addLabel, onAdd, children }: { title: string; addLabel: string; onAdd: () => void; children: React.ReactNode }) {
  return <div className="grid gap-4"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><button type="button" onClick={onAdd} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700"><Plus className="h-4 w-4" aria-hidden="true" /> {addLabel}</button></div>{children}</div>
}

function Entry({ title, onRemove, children }: { title: string; onRemove: () => void; children: React.ReactNode }) {
  return <section className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold text-slate-900">{title}</h3><RemoveButton onClick={onRemove} /></div>{children}</section>
}

function BulletEditor({ label: bulletLabel, bullets, onChange }: { label: string; bullets: StructuredResumeBullet[]; onChange: (bullets: StructuredResumeBullet[]) => void }) {
  return <div className="grid gap-2"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-700">{bulletLabel}</span><button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700" onClick={() => onChange([...bullets, { id: id('bullet'), text: '' }])}><Plus className="h-4 w-4" aria-hidden="true" /> Add bullet</button></div>{bullets.map((bullet, index) => <div key={bullet.id} className="grid grid-cols-[1fr_auto] gap-2"><textarea aria-label={`${bulletLabel} ${index + 1}`} className="input min-h-20 resize-y" value={bullet.text} onChange={(event) => onChange(bullets.map((item) => item.id === bullet.id ? { ...item, text: event.target.value } : item))} /><RemoveButton onClick={() => onChange(bullets.filter((item) => item.id !== bullet.id))} /></div>)}</div>
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove</button>
}

function label(value: string): string {
  return value.replace(/_/g, ' ').replace(/^./, (character: string) => character.toUpperCase())
}

function fieldPlaceholder(field: string): string | undefined {
  return {
    organization: 'Example Corp',
    title: 'Software Engineering Intern',
    institution: 'Example University',
    credential: 'B.S. Computer Science',
    location: 'Austin, TX',
    start_date: 'Aug 2023',
    end_date: 'May 2027 or Present',
  }[field]
}
