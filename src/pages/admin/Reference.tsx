import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { SimpleSelect } from '@/components/ui/select'
import { CategoryIcon } from '@/components/complaints/parts'
import { PageHeader } from '@/components/layout/Layouts'
import { EntityTable } from './EntityTable'

const ICONS = ['banknote', 'hand-coins', 'notebook-pen', 'presentation', 'files', 'copy', 'megaphone', 'shield-alert', 'scale', 'circle-help', 'flag']

function useAll<T>(table: string, order = 'name') {
  return useQuery({ queryKey: ['admin-ref', table, ''], queryFn: async () => ((await db.from(table).select('*').order(order)).data ?? []) as T[] })
}

export default function Reference({ kind }: { kind: 'faculties' | 'directions' | 'groups' | 'misc' }) {
  const { t, f } = useI18n()
  const r = t.admin.reference
  const universities = useAll<{ id: string; name: string }>('universities')
  const faculties = useAll<{ id: string; name: string }>('faculties')
  const directions = useAll<{ id: string; name: string; faculty_id: string; direction_code: string | null }>('directions')
  const forms = useAll<{ id: string; name: string }>('education_forms', 'sort_order')
  const [facultyFilter, setFacultyFilter] = useState('')
  const [directionFilter, setDirectionFilter] = useState('')
  const nameOf = (list: { id: string; name: string }[] | undefined, id: unknown) => list?.find((x) => x.id === id)?.name ?? '—'

  if (kind === 'faculties') {
    return (
      <div>
        <PageHeader title={t.admin.nav.faculties} />
        <EntityTable table="faculties" title={r.faculties}
          fields={[
            { key: 'university_id', label: t.auth.register.university, type: 'select', required: true, options: (universities.data ?? []).map((u) => ({ value: u.id, label: u.name })), default: universities.data?.[0]?.id },
            { key: 'name', label: t.common.name, type: 'text', required: true },
            { key: 'is_active', label: t.common.active, type: 'bool' },
          ]}
          columns={[{ label: t.common.name, render: (x) => <span className="font-medium">{String(x.name)}</span> }, { label: t.auth.register.university, render: (x) => nameOf(universities.data, x.university_id) }]}
        />
      </div>
    )
  }
  if (kind === 'directions') {
    return (
      <div>
        <PageHeader title={t.admin.nav.directions} />
        <EntityTable table="directions" title={r.directions} filter={facultyFilter ? { key: 'faculty_id', value: facultyFilter } : undefined}
          toolbar={<SimpleSelect className="h-9 w-56" value={facultyFilter} allowNone noneLabel={`${r.faculty}: ${t.common.all}`} onChange={setFacultyFilter} options={(faculties.data ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder={r.faculty} />}
          fields={[
            { key: 'faculty_id', label: r.faculty, type: 'select', required: true, options: (faculties.data ?? []).map((x) => ({ value: x.id, label: x.name })) },
            { key: 'name', label: t.common.name, type: 'text', required: true },
            { key: 'direction_code', label: r.directionCode, type: 'text', placeholder: '60610200', pattern: /^[0-9A-Za-z.-]{2,20}$/ },
            { key: 'is_active', label: t.common.active, type: 'bool' },
          ]}
          columns={[
            { label: r.directionCode, render: (x) => <span className="tabular">{String(x.direction_code ?? '—')}</span> },
            { label: t.common.name, render: (x) => <span className="font-medium">{String(x.name)}</span> },
            { label: r.faculty, render: (x) => nameOf(faculties.data, x.faculty_id) },
          ]}
        />
      </div>
    )
  }
  if (kind === 'groups') {
    return (
      <div>
        <PageHeader title={t.admin.nav.groups} />
        <EntityTable table="academic_groups" title={r.groups} order="group_name" filter={directionFilter ? { key: 'direction_id', value: directionFilter } : undefined}
          toolbar={<SimpleSelect className="h-9 w-64" value={directionFilter} allowNone noneLabel={`${r.direction}: ${t.common.all}`} onChange={setDirectionFilter} options={(directions.data ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder={r.direction} />}
          fields={[
            { key: 'direction_id', label: r.direction, type: 'select', required: true, options: (directions.data ?? []).map((x) => ({ value: x.id, label: `${x.name} (${nameOf(faculties.data, x.faculty_id)})` })) },
            { key: 'group_name', label: t.auth.register.group, type: 'text', required: true },
            { key: 'course', label: r.course, type: 'select', required: true, options: [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: f(t.auth.register.courseN, { n }) })), default: '1' },
            { key: 'education_type_id', label: t.auth.register.educationForm, type: 'select', options: (forms.data ?? []).map((x) => ({ value: x.id, label: x.name })) },
            { key: 'is_active', label: t.common.active, type: 'bool' },
          ]}
          columns={[
            { label: t.auth.register.group, render: (x) => <span className="font-medium">{String(x.group_name)}</span> },
            { label: r.course, render: (x) => String(x.course) },
            { label: r.direction, render: (x) => nameOf(directions.data, x.direction_id) },
            { label: t.auth.register.educationForm, render: (x) => nameOf(forms.data, x.education_type_id) },
          ]}
        />
      </div>
    )
  }
  return (
    <div className="grid gap-6">
      <PageHeader title={t.admin.nav.reference} />
      <EntityTable table="education_forms" title={r.educationForms} order="sort_order"
        fields={[{ key: 'name', label: t.common.name, type: 'text', required: true }, { key: 'sort_order', label: t.common.order, type: 'number' }, { key: 'is_active', label: t.common.active, type: 'bool' }]}
        columns={[{ label: t.common.name, render: (x) => <span className="font-medium">{String(x.name)}</span> }, { label: t.common.order, render: (x) => String(x.sort_order) }]}
      />
      <EntityTable table="complaint_categories" title={r.categories} order="sort_order"
        fields={[
          { key: 'code', label: r.code, type: 'text', required: true, pattern: /^[a-z_]{3,40}$/, patternMessage: t.validation.slug },
          { key: 'title', label: t.common.title, type: 'text', required: true },
          { key: 'description', label: t.common.description, type: 'textarea' },
          { key: 'icon', label: r.icon, type: 'select', required: true, options: ICONS.map((i) => ({ value: i, label: i })), default: 'flag' },
          { key: 'sort_order', label: t.common.order, type: 'number' },
          { key: 'is_active', label: t.common.active, type: 'bool' },
        ]}
        columns={[
          { label: r.icon, render: (x) => <CategoryIcon name={String(x.icon)} className="size-4 text-primary" /> },
          { label: t.common.title, render: (x) => <span className="font-medium">{String(x.title)}</span> },
          { label: r.code, render: (x) => <code className="text-xs">{String(x.code)}</code> },
        ]}
      />
    </div>
  )
}
