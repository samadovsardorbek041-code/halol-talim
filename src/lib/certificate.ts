/** Viktorina sertifikati (PDF, A4 albom) — brauzerda yaratiladi */
export async function downloadCertificate(opts: {
  holder: string
  quizTitle: string
  score: number
  code: string
  date: string
  verifyUrl: string
  labels: { title: string; subtitle: string; score: string; code: string; verify: string; initiative: string }
}) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()

  doc.setFillColor(7, 20, 38)
  doc.rect(0, 0, w, h, 'F')
  doc.setDrawColor(212, 175, 55)
  doc.setLineWidth(1.5)
  doc.rect(28, 28, w - 56, h - 56)
  doc.setLineWidth(0.5)
  doc.rect(36, 36, w - 72, h - 72)

  // Qalqon belgisi
  const cx = w / 2
  doc.setFillColor(37, 99, 235)
  doc.triangle(cx - 22, 70, cx + 22, 70, cx, 118, 'F')
  doc.setFillColor(16, 185, 129)
  doc.rect(cx - 22, 62, 44, 14, 'F')

  doc.setTextColor(212, 175, 55)
  doc.setFontSize(12)
  doc.text('HALOL TA’LIM', cx, 146, { align: 'center' })
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(34)
  doc.text(opts.labels.title, cx, 196, { align: 'center' })
  doc.setFontSize(12)
  doc.setTextColor(190, 205, 225)
  doc.text(opts.labels.subtitle, cx, 226, { align: 'center' })
  doc.setFontSize(28)
  doc.setTextColor(255, 255, 255)
  doc.text(opts.holder, cx, 276, { align: 'center' })
  doc.setDrawColor(212, 175, 55)
  doc.line(cx - 160, 290, cx + 160, 290)
  doc.setFontSize(14)
  doc.text(`«${opts.quizTitle}»`, cx, 324, { align: 'center' })
  doc.setFontSize(11)
  doc.setTextColor(190, 205, 225)
  doc.text(`${opts.labels.score}: ${opts.score}%   ·   ${opts.date}`, cx, 350, { align: 'center' })

  doc.setFontSize(9)
  doc.text(`${opts.labels.code}: ${opts.code}`, 60, h - 72)
  doc.text(`${opts.labels.verify}: ${opts.verifyUrl}`, 60, h - 58)
  doc.text(opts.labels.initiative, w - 60, h - 58, { align: 'right', maxWidth: 360 })

  doc.save(`sertifikat-${opts.code}.pdf`)
}
