import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { ContentAdmin } from './ContentAdmin'
import { ImageUpload } from './shared'

export default function NewsAdmin() {
  const { t } = useI18n()
  const { profile } = useAuth()
  const n = t.admin.news
  const toLocal = (iso: unknown) => (typeof iso === 'string' && iso ? iso.slice(0, 16) : '')
  return (
    <ContentAdmin
      table="news" title={n.title} newLabel={n.new}
      defaults={{ title: '', slug: '', excerpt: '', content: '', category: 'initiative', status: 'draft', cover_image: null, author_name: profile ? `${profile.first_name} ${profile.last_name}` : '', published_at: new Date().toISOString() }}
      columns={[{ label: n.category, render: (r) => t.news.categories[r.category as keyof typeof t.news.categories] }]}
      beforeSave={(v) => ({ ...v, published_at: v.status === 'published' ? (v.published_at ? new Date(String(v.published_at)).toISOString() : new Date().toISOString()) : v.published_at || null })}
      extraFields={(v, set) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="nc" label={n.category}><SimpleSelect id="nc" value={String(v.category)} onChange={(x) => set('category', x)} options={Object.entries(t.news.categories).map(([k, l]) => ({ value: k, label: l }))} /></Field>
            <Field id="np" label={n.publishedAt}><Input id="np" type="datetime-local" value={toLocal(v.published_at)} onChange={(e) => set('published_at', e.target.value)} /></Field>
          </div>
          <Field id="na" label={n.author}><Input id="na" value={String(v.author_name ?? '')} onChange={(e) => set('author_name', e.target.value)} /></Field>
          <Field id="ne" label={n.excerpt}><Textarea id="ne" rows={2} maxLength={400} value={String(v.excerpt ?? '')} onChange={(e) => set('excerpt', e.target.value)} /></Field>
          <Field id="ncv" label={n.cover}><ImageUpload value={v.cover_image as string | null} onChange={(url) => set('cover_image', url)} prefix="news" label={n.upload} /></Field>
        </>
      )}
    />
  )
}
