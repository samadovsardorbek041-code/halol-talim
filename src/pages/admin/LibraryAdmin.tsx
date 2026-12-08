import { useI18n } from '@/i18n'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { ContentAdmin } from './ContentAdmin'
import { ImageUpload } from './shared'

export default function LibraryAdmin() {
  const { t } = useI18n()
  const l = t.admin.library
  return (
    <ContentAdmin
      table="articles" title={l.title} newLabel={l.new}
      defaults={{ title: '', slug: '', summary: '', content: '', category: 'integrity', content_type: 'article', media_url: null, cover_image: null, reading_minutes: 5, sort_order: 0, status: 'draft' }}
      columns={[
        { label: l.category, render: (r) => t.library.categories[r.category as keyof typeof t.library.categories] },
        { label: l.type, render: (r) => t.library.types[r.content_type as keyof typeof t.library.types] },
      ]}
      beforeSave={(v) => ({ ...v, reading_minutes: v.reading_minutes ? Number(v.reading_minutes) : null, sort_order: Number(v.sort_order ?? 0) })}
      extraFields={(v, set) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="lc" label={l.category}><SimpleSelect id="lc" value={String(v.category)} onChange={(x) => set('category', x)} options={Object.entries(t.library.categories).map(([k, x]) => ({ value: k, label: x }))} /></Field>
            <Field id="lt" label={l.type}><SimpleSelect id="lt" value={String(v.content_type)} onChange={(x) => set('content_type', x)} options={Object.entries(t.library.types).map(([k, x]) => ({ value: k, label: x }))} /></Field>
            <Field id="lr" label={l.readingMinutes}><Input id="lr" type="number" min={1} max={120} value={String(v.reading_minutes ?? '')} onChange={(e) => set('reading_minutes', e.target.value)} /></Field>
            <Field id="lo" label={t.common.order}><Input id="lo" type="number" value={String(v.sort_order ?? 0)} onChange={(e) => set('sort_order', e.target.value)} /></Field>
          </div>
          <Field id="ls" label={l.summary}><Textarea id="ls" rows={2} maxLength={500} value={String(v.summary ?? '')} onChange={(e) => set('summary', e.target.value)} /></Field>
          {v.content_type !== 'article' && (
            <Field id="lm" label={l.media} hint="YouTube, PDF yoki rasm havolasi">
              <Input id="lm" type="url" value={String(v.media_url ?? '')} onChange={(e) => set('media_url', e.target.value || null)} />
              <ImageUpload value={v.media_url as string | null} onChange={(url) => set('media_url', url)} prefix="library" label={t.admin.news.upload} accept="image/png,image/jpeg,image/webp,application/pdf" />
            </Field>
          )}
          <Field id="lcv" label={t.admin.news.cover}><ImageUpload value={v.cover_image as string | null} onChange={(url) => set('cover_image', url)} prefix="library" label={t.admin.news.upload} /></Field>
        </>
      )}
    />
  )
}
