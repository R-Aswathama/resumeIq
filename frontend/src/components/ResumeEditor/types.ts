import type { ResumeSection } from '../../types'

export type BuiltInEditorTab = 'contact' | ResumeSection
export type EditorTab = BuiltInEditorTab | 'sections' | (string & {})
