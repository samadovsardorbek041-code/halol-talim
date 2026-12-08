import { useQuery } from '@tanstack/react-query'
import { apiEnabled, rpc, db } from '@/lib/api'
import type { Category, Direction, EducationForm, Faculty, Group, University } from '@/lib/types'

/** Ommaviy sozlamalar (logotiplar, aloqa, chegaralar) */
export function usePublicSettings() {
  return useQuery({
    queryKey: ['public-settings'],
    enabled: apiEnabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await db.from('platform_settings').select('setting_key, setting_value').eq('is_public', true)
      if (error) throw error
      return Object.fromEntries(((data ?? []) as { setting_key: string; setting_value: unknown }[]).map((r) => [r.setting_key, r.setting_value])) as Record<string, unknown>
    },
  })
}

async function list<T>(table: string, order = 'name') {
  const { data, error } = await db.from(table).select('*').eq('is_active', true).order(order)
  if (error) throw error
  return (data ?? []) as T[]
}

export function useReference() {
  const opts = { enabled: apiEnabled, staleTime: 10 * 60_000 }
  const universities = useQuery({ queryKey: ['ref', 'universities'], queryFn: () => list<University>('universities'), ...opts })
  const faculties = useQuery({ queryKey: ['ref', 'faculties'], queryFn: () => list<Faculty>('faculties'), ...opts })
  const directions = useQuery({ queryKey: ['ref', 'directions'], queryFn: () => list<Direction>('directions'), ...opts })
  const groups = useQuery({ queryKey: ['ref', 'groups'], queryFn: () => list<Group>('academic_groups', 'group_name'), ...opts })
  const educationForms = useQuery({ queryKey: ['ref', 'education_forms'], queryFn: () => list<EducationForm>('education_forms', 'sort_order'), ...opts })
  const categories = useQuery({ queryKey: ['ref', 'categories'], queryFn: () => list<Category>('complaint_categories', 'sort_order'), ...opts })
  return {
    universities: universities.data ?? [],
    faculties: faculties.data ?? [],
    directions: directions.data ?? [],
    groups: groups.data ?? [],
    educationForms: educationForms.data ?? [],
    categories: categories.data ?? [],
    loading: [universities, faculties, directions, groups, educationForms, categories].some((q) => q.isLoading),
  }
}

export type PublicStats = { students: number; complaints_total: number; complaints_reviewed: number; survey_participants: number }
export function usePublicStats() {
  return useQuery({
    queryKey: ['public-stats'],
    enabled: apiEnabled,
    refetchInterval: 60_000,
    queryFn: () => rpc<PublicStats>('get_public_stats'),
  })
}
