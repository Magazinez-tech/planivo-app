export function fmtDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  return `${d.getDate()} ${['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][d.getMonth()]}`
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function dayDiff(a, b) {
  return Math.round((new Date(a) - new Date(b)) / 86400000)
}

export function generateExportHTML(project, tasks, milestones) {
  const now = new Date()
  const exportDate = fmtDate(now.toISOString().slice(0, 10))
  const totalWeight = tasks.reduce((s, t) => s + (Number(t.weight) || 0), 0)
  const earnedValue =
    Math.round(
      tasks.reduce((sum, t) => sum + (Number(t.weight) || 0) * ((Number(t.percent_complete) || 0) / 100), 0) * 10
    ) / 10

  const tlStart = tasks.length === 0
    ? new Date().toISOString().slice(0, 10)
    : tasks.reduce((min, t) => (t.plan_start < min ? t.plan_start : min), tasks[0].plan_start)
  const tlDays = tasks.length === 0
    ? 28
    : (() => {
        const end = tasks.reduce((max, t) => {
          const e = addDays(t.plan_start, t.plan_duration)
          return e > max ? e : max
        }, tasks[0].plan_start)
        return Math.max(28, dayDiff(end, tlStart) + 5)
      })()

  const LEFT_W = 350
  const COLW = Math.max(8, Math.min(20, Math.floor(700 / tlDays)))
  const ROW_H = 34
  const HDR_H = 30
  const SVG_W = LEFT_W + tlDays * COLW
  const SVG_H = HDR_H + tasks.length * ROW_H + 2
  const NO_W = 28
  const DATE_W = 84
  const tr = (s, n) => (!s ? '' : s.length > n ? s.slice(0, n) + '…' : s)

  const p = []

  p.push('<rect width="' + SVG_W + '" height="' + SVG_H + '" fill="white"/>')
  p.push('<rect x="0" y="0" width="' + SVG_W + '" height="' + HDR_H + '" fill="#f3f4f6"/>')

  for (let d = 0; d <= tlDays; d++) {
    if (d % 7 === 0) {
      const x = LEFT_W + d * COLW
      p.push('<line x1="' + x + '" y1="' + HDR_H + '" x2="' + x + '" y2="' + SVG_H + '" stroke="#f0f0f0" stroke-width="1"/>')
    }
  }

  const lblStep = Math.max(1, Math.ceil(tlDays / 20))
  for (let d = 0; d < tlDays; d++) {
    if (d === 0 || (d + 1) % lblStep === 0) {
      const x = LEFT_W + d * COLW + COLW / 2
      p.push('<text x="' + x + '" y="' + (HDR_H - 8) + '" text-anchor="middle" font-size="8" fill="#9ca3af">' + (d + 1) + '</text>')
    }
  }

  p.push('<text x="' + (NO_W / 2) + '" y="' + (HDR_H - 8) + '" text-anchor="middle" font-size="9" fill="#6b7280" font-weight="bold">No.</text>')
  p.push('<text x="' + (NO_W + 6) + '" y="' + (HDR_H - 8) + '" font-size="9" fill="#6b7280" font-weight="bold">งาน / ผู้รับผิดชอบ</text>')
  p.push('<text x="' + (LEFT_W - DATE_W * 2 + 4) + '" y="' + (HDR_H - 8) + '" font-size="9" fill="#6b7280" font-weight="bold">วันแผน</text>')
  p.push('<text x="' + (LEFT_W - DATE_W + 4) + '" y="' + (HDR_H - 8) + '" font-size="9" fill="#6b7280" font-weight="bold">วันจริง</text>')

  p.push('<line x1="0" y1="' + HDR_H + '" x2="' + SVG_W + '" y2="' + HDR_H + '" stroke="#e5e7eb" stroke-width="1"/>')
  p.push('<line x1="' + LEFT_W + '" y1="0" x2="' + LEFT_W + '" y2="' + SVG_H + '" stroke="#e5e7eb" stroke-width="1"/>')

  tasks.forEach((t, i) => {
    const rowY = HDR_H + i * ROW_H
    const midY = rowY + ROW_H / 2

    if (i % 2 === 1) p.push('<rect x="0" y="' + rowY + '" width="' + SVG_W + '" height="' + ROW_H + '" fill="#fafafa"/>')
    p.push('<line x1="0" y1="' + (rowY + ROW_H) + '" x2="' + SVG_W + '" y2="' + (rowY + ROW_H) + '" stroke="#f3f4f6" stroke-width="1"/>')

    p.push('<text x="' + (NO_W / 2) + '" y="' + (midY + 4) + '" text-anchor="middle" font-size="10" fill="#9ca3af">' + (i + 1) + '</text>')
    p.push('<text x="' + (NO_W + 6) + '" y="' + (rowY + ROW_H / 2) + '" font-size="11" fill="#111827" font-family="system-ui,sans-serif" font-weight="500">' + tr(t.name, 26) + '</text>')
    const sub = [t.assignee, (t.weight ?? 0) + '%', t.percent_complete != null ? '✓' + t.percent_complete + '%' : ''].filter(Boolean).join(' · ')
    p.push('<text x="' + (NO_W + 6) + '" y="' + (rowY + ROW_H / 2 + 11) + '" font-size="8" fill="#9ca3af" font-family="system-ui,sans-serif">' + tr(sub, 38) + '</text>')

    p.push('<text x="' + (LEFT_W - DATE_W * 2 + 4) + '" y="' + (rowY + ROW_H / 2) + '" font-size="9" fill="#374151">' + fmtDate(t.plan_start) + '</text>')
    p.push('<text x="' + (LEFT_W - DATE_W * 2 + 4) + '" y="' + (rowY + ROW_H / 2 + 11) + '" font-size="9" fill="#9ca3af">' + fmtDate(addDays(t.plan_start, t.plan_duration - 1)) + '</text>')

    if (t.actual_start) {
      p.push('<text x="' + (LEFT_W - DATE_W + 4) + '" y="' + (rowY + ROW_H / 2) + '" font-size="9" fill="#374151">' + fmtDate(t.actual_start) + '</text>')
      p.push('<text x="' + (LEFT_W - DATE_W + 4) + '" y="' + (rowY + ROW_H / 2 + 11) + '" font-size="9" fill="#9ca3af">' + fmtDate(addDays(t.actual_start, (t.actual_duration || 1) - 1)) + '</text>')
    } else {
      p.push('<text x="' + (LEFT_W - DATE_W + 4) + '" y="' + (midY + 4) + '" font-size="9" fill="#d1d5db">—</text>')
    }

    const planLeft = dayDiff(t.plan_start, tlStart) * COLW
    const planWidth = Math.max(t.plan_duration, 1) * COLW - 2
    p.push('<rect x="' + (LEFT_W + planLeft) + '" y="' + (rowY + 6) + '" width="' + planWidth + '" height="12" rx="4" fill="#4f46e5"/>')
    if (t.assignee && planWidth > 28) {
      p.push('<text x="' + (LEFT_W + planLeft + 4) + '" y="' + (rowY + 15) + '" font-size="7" fill="white" font-family="system-ui,sans-serif">' + tr(t.assignee, 14) + '</text>')
    }

    if (t.actual_start) {
      const actualLeft = dayDiff(t.actual_start, tlStart) * COLW
      const actualWidth = Math.max(t.actual_duration || 1, 1) * COLW - 2
      p.push('<rect x="' + (LEFT_W + actualLeft) + '" y="' + (rowY + 20) + '" width="' + actualWidth + '" height="9" rx="3" fill="#993C1D" opacity="0.85"/>')
    }
  })

  milestones.forEach(m => {
    const x = LEFT_W + dayDiff(m.day, tlStart) * COLW
    if (x >= LEFT_W && x <= SVG_W) {
      p.push('<line x1="' + x + '" y1="' + HDR_H + '" x2="' + x + '" y2="' + SVG_H + '" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="4,3"/>')
      p.push('<text x="' + (x + 2) + '" y="' + (HDR_H + 11) + '" font-size="8" fill="#d97706">' + tr(m.label, 14) + '</text>')
    }
  })

  p.push('<rect x="0.5" y="0.5" width="' + (SVG_W - 1) + '" height="' + (SVG_H - 1) + '" fill="none" stroke="#e5e7eb" stroke-width="1" rx="7"/>')

  const ganttSVG = '<svg viewBox="0 0 ' + SVG_W + ' ' + SVG_H + '" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">' + p.join('') + '</svg>'

  const msSection = milestones.length
    ? '<div style="margin-top:18px"><h3 style="font-size:13px;font-weight:600;margin-bottom:8px">งวดงาน</h3><table><thead><tr><th>วันที่</th><th>รายการ</th></tr></thead><tbody>' +
      milestones.map(m => '<tr><td>' + fmtDate(m.day) + '</td><td>&#x1F6A9; ' + m.label + '</td></tr>').join('') +
      '</tbody></table></div>'
    : ''

  const legendMs = milestones.length
    ? '<span><span style="display:inline-block;width:20px;border-top:2px dashed #f59e0b;margin-right:5px;vertical-align:middle"></span>งวดงาน</span>'
    : ''

  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${project.name || 'Planivo'} – Gantt Export</title>
<style>
@page{size:A4 landscape;margin:12mm 14mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,sans-serif;font-size:13px;color:#111827;padding:20px 24px;background:white;line-height:1.4}
h1{font-size:20px;font-weight:700;margin-bottom:4px}
.meta{font-size:11px;color:#6b7280;margin-bottom:14px}
.metrics{display:flex;gap:12px;margin-bottom:14px;flex-wrap:wrap}
.metric{background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:10px 16px;min-width:110px}
.m-label{font-size:10px;color:#6b7280;margin-bottom:3px}
.m-val{font-size:20px;font-weight:600}
.legend{display:flex;gap:20px;margin-bottom:10px;font-size:11px;color:#6b7280;align-items:center}
.dot{display:inline-block;width:20px;height:10px;border-radius:3px;margin-right:5px;vertical-align:middle}
h3{font-size:13px;font-weight:600}
table{border-collapse:collapse}
th{background:#f3f4f6;text-align:left;padding:7px 12px;font-size:11px;border-bottom:2px solid #e5e7eb;color:#374151;font-weight:600}
td{padding:7px 12px;border-bottom:1px solid #f3f4f6;font-size:12px}
footer{margin-top:16px;padding-top:10px;border-top:1px solid #e5e7eb;font-size:10px;color:#9ca3af}
@media print{body{padding:0}svg{page-break-inside:avoid}}
</style>
</head>
<body>
<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;gap:16px">
  <div style="display:flex;align-items:center;gap:12px">
    ${project.client_logo_url ? `<img src="${project.client_logo_url}" style="height:96px;max-width:200px;object-fit:contain" alt="">` : ''}
    <div>
      ${project.client_name ? `<p style="font-size:11px;color:#6b7280;margin:0 0 2px">ลูกค้า: ${project.client_name}</p>` : ''}
      <h1 style="font-size:20px;font-weight:700;margin:0 0 2px">${project.name || 'โปรเจกต์'}</h1>
      <p class="meta" style="margin:0">${fmtDate(project.start_date)} – ${fmtDate(project.end_date)} &nbsp;·&nbsp; ส่งออกเมื่อ ${exportDate}</p>
    </div>
  </div>
  <div style="display:flex;align-items:center;gap:12px;flex-shrink:0">
    <div style="text-align:right">
      ${project.company_name ? `<p style="font-size:13px;font-weight:600;margin:0">${project.company_name}</p>` : ''}
    </div>
    ${project.company_logo_url ? `<img src="${project.company_logo_url}" style="height:96px;max-width:200px;object-fit:contain" alt="">` : ''}
  </div>
</div>
<div class="metrics">
  <div class="metric"><div class="m-label">น้ำหนักรวม</div><div class="m-val">${Math.round(totalWeight)}%</div></div>
  <div class="metric"><div class="m-label">ความคืบหน้าจริง</div><div class="m-val">${earnedValue}%</div></div>
  <div class="metric"><div class="m-label">จำนวน Task</div><div class="m-val">${tasks.length}</div></div>
</div>
<div class="legend">
  <span><span class="dot" style="background:#4f46e5"></span>แผน (Planning)</span>
  <span><span class="dot" style="background:#993C1D"></span>จริง (Actual)</span>
  ${legendMs}
</div>
${ganttSVG}
${msSection}
<footer>Generated by Planivo &nbsp;·&nbsp; ${exportDate}</footer>
</body>
</html>`
}
