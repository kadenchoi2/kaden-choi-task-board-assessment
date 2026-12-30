import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const hasSupabaseConfig = Boolean(url && anonKey && !url.includes('YOUR_PROJECT'))
export const supabase = hasSupabaseConfig ? createClient(url!, anonKey!) : null

export type Status = 'todo' | 'in_progress' | 'in_review' | 'done'
export type Priority = 'low' | 'normal' | 'high'

export interface Task {
  id: string
  title: string
  description: string | null
  status: Status
  priority: Priority
  due_date: string | null
  user_id: string
  created_at: string
  updated_at?: string
}

export const columns: { id: Status; title: string; color: string; soft: string }[] = [
  { id: 'todo', title: 'To do', color: '#8b91a7', soft: '#eef0f5' },
  { id: 'in_progress', title: 'In progress', color: '#6d5ce8', soft: '#efedff' },
  { id: 'in_review', title: 'In review', color: '#e3a13b', soft: '#fff5e5' },
  { id: 'done', title: 'Done', color: '#27a77a', soft: '#e8f7f1' },
]
