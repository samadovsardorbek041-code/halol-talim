import { api, AppError, extractCode } from './api'

export const EVIDENCE_TYPES: Record<string, { ext: string; maxBytes: number; kind: 'image' | 'doc' | 'audio' | 'video' }> = {
  'image/jpeg': { ext: 'jpg', maxBytes: 10 * 1024 * 1024, kind: 'image' },
  'image/png': { ext: 'png', maxBytes: 10 * 1024 * 1024, kind: 'image' },
  'image/webp': { ext: 'webp', maxBytes: 10 * 1024 * 1024, kind: 'image' },
  'application/pdf': { ext: 'pdf', maxBytes: 20 * 1024 * 1024, kind: 'doc' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: 'docx', maxBytes: 20 * 1024 * 1024, kind: 'doc' },
  'audio/mpeg': { ext: 'mp3', maxBytes: 25 * 1024 * 1024, kind: 'audio' },
  'video/mp4': { ext: 'mp4', maxBytes: 50 * 1024 * 1024, kind: 'video' },
}

export const ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,.pdf,.docx,.mp4,.mp3'

const EXT_TO_TYPE: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', mp3: 'audio/mpeg', mp4: 'video/mp4',
}

/** Brauzer ba’zan MIME turini bo‘sh qoldiradi — kengaytma bo‘yicha aniqlaymiz */
export function detectType(file: File): string | null {
  if (file.type && EVIDENCE_TYPES[file.type]) return file.type
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXT_TO_TYPE[ext] ?? null
}

export function validateEvidence(file: File): 'UNSUPPORTED_TYPE' | 'FILE_TOO_LARGE' | null {
  const type = detectType(file)
  if (!type) return 'UNSUPPORTED_TYPE'
  if (file.size > EVIDENCE_TYPES[type].maxBytes || file.size === 0) return 'FILE_TOO_LARGE'
  return null
}

/** Rasmni canvas orqali qayta kodlab, EXIF (GPS, qurilma) metama’lumotlarini olib tashlaydi */
export async function stripImageMetadata(file: File, type: string): Promise<Blob> {
  if (!type.startsWith('image/')) return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    bitmap.close()
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.92))
    return blob && blob.size > 0 ? blob : file
  } catch {
    return file
  }
}

/** Server so‘rovi ~6 MB bilan cheklangan — fayl 4 MB lik bo‘laklarda yuboriladi */
const CHUNK = 4 * 1024 * 1024

/** XHR orqali bitta bo‘lakni yuklash — progress ko‘rsatish uchun */
function postChunk(url: string, blob: Blob, onProgress: (loaded: number) => void) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.withCredentials = true
    xhr.setRequestHeader('content-type', 'application/octet-stream')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded)
    xhr.onload = () => {
      let body: Record<string, unknown> = {}
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        /* bo‘sh javob */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body)
      else reject(new AppError(extractCode(String(body.error ?? 'generic')), String(body.error ?? ''), xhr.status))
    }
    xhr.onerror = () => reject(new AppError('network'))
    xhr.send(blob)
  })
}

export type UploadedAttachment = { id: string; file_name: string; file_type: string; file_size: number; scan_status: string; created_at: string }

export async function uploadEvidence(
  complaintId: string,
  file: File,
  opts: { stripExif: boolean; onProgress: (p: number) => void },
): Promise<UploadedAttachment> {
  const type = detectType(file)
  if (!type) throw new AppError('UNSUPPORTED_TYPE')
  const blob = opts.stripExif ? await stripImageMetadata(file, type) : file
  const size = blob.size
  const parts = Math.ceil(size / CHUNK)
  let attachmentId: string | null = null
  try {
    for (let part = 0; part < parts; part++) {
      const q = new URLSearchParams({ complaint_id: complaintId, file_type: type, file_size: String(size), part: String(part), parts: String(parts) })
      if (attachmentId) q.set('attachment_id', attachmentId)
      const res = await postChunk(`/api/evidence/upload?${q}`, blob.slice(part * CHUNK, (part + 1) * CHUNK), (loaded) =>
        opts.onProgress(Math.min(100, Math.round(((part * CHUNK + loaded) / size) * 100))),
      )
      if (part === 0) attachmentId = String(res.attachment_id ?? (res.attachment as UploadedAttachment | undefined)?.id ?? '')
      if (part === parts - 1) return res.attachment as UploadedAttachment
    }
  } catch (e) {
    // Chala yuklangan faylni o‘chirish
    if (attachmentId) await api.post('/api/evidence/abort', { attachment_id: attachmentId }).catch(() => undefined)
    throw e
  }
  throw new AppError('UPLOAD_INCOMPLETE')
}

/**
 * Dalilni ochish: bo‘laklarni ruxsat bilan yuklab, brauzer ichida birlashtiradi (ommaviy havola yo‘q).
 * Rasm, audio va video yangi oynada ko‘rsatiladi; PDF va DOCX qurilmaga yuklab olinadi.
 */
export async function openEvidence(attachmentId: string, fileType?: string, fileName?: string) {
  const inline = Boolean(fileType && /^(image|video|audio)\//.test(fileType))
  // Popup blokeri ishlamasligi uchun oyna darhol (bosish paytida) ochiladi
  const win = inline ? window.open('', '_blank') : null
  if (win) win.opener = null
  try {
    const get = async (part: number) => {
      const res = await fetch(`/api/evidence/view?id=${attachmentId}&part=${part}`, { credentials: 'same-origin' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new AppError(extractCode(String(body?.error ?? 'generic')), String(body?.error ?? ''), res.status)
      }
      return res
    }
    const first = await get(0)
    const parts = Number(first.headers.get('x-parts') ?? 1)
    const type = first.headers.get('content-type') ?? 'application/octet-stream'
    const name = fileName ?? first.headers.get('x-file-name') ?? 'dalil'
    const chunks: Blob[] = [await first.blob()]
    for (let p = 1; p < parts; p++) chunks.push(await (await get(p)).blob())
    const url = URL.createObjectURL(new Blob(chunks, { type }))
    if (win) {
      win.location.href = url
    } else {
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
    }
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000)
  } catch (e) {
    win?.close()
    throw e
  }
}
