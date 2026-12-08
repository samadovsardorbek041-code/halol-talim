import { downloadBlob } from './utils'

export type Column<T> = { header: string; value: (row: T) => string | number | null | undefined }

function stamp() {
  return new Date().toISOString().slice(0, 10)
}

export function exportCsv<T>(name: string, rows: T[], columns: Column<T>[]) {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    // CSV-injection himoyasi: formulaga o‘xshash qiymatlar oldiga apostrof
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const lines = [columns.map((c) => esc(c.header)).join(','), ...rows.map((r) => columns.map((c) => esc(c.value(r))).join(','))]
  downloadBlob(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `${name}-${stamp()}.csv`)
}

export async function exportXlsx<T>(name: string, sheets: { title: string; rows: T[]; columns: Column<T>[] }[]) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const payload = sheets.map((s) => ({
    sheet: s.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31),
    data: [
      s.columns.map((c) => ({ value: c.header, fontWeight: 'bold' as const })),
      ...s.rows.map((r) =>
        s.columns.map((c) => {
          const v = c.value(r)
          return typeof v === 'number' ? { type: Number, value: v } : { type: String, value: v == null ? '' : String(v) }
        }),
      ),
    ],
  }))
  await writeXlsxFile(payload as never).toFile(`${name}-${stamp()}.xlsx`)
}

export async function exportPdf<T>(
  name: string,
  title: string,
  subtitle: string,
  sections: { heading: string; rows: T[]; columns: Column<T>[] }[],
) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  doc.setFillColor(7, 20, 38)
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(15)
  doc.text(title, 40, 32)
  doc.setFontSize(9)
  doc.setTextColor(212, 175, 55)
  doc.text(subtitle, 40, 50)
  let y = 90
  for (const s of sections) {
    doc.setTextColor(7, 20, 38)
    doc.setFontSize(11)
    doc.text(s.heading, 40, y)
    autoTable(doc, {
      startY: y + 8,
      head: [s.columns.map((c) => c.header)],
      body: s.rows.map((r) => s.columns.map((c) => String(c.value(r) ?? ''))),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [245, 247, 250] },
      margin: { left: 40, right: 40 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28
    if (y > doc.internal.pageSize.getHeight() - 80) {
      doc.addPage()
      y = 60
    }
  }
  doc.save(`${name}-${stamp()}.pdf`)
}
