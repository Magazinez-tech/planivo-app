import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import PlanivoLogo from '../components/PlanivoLogo'
import ThemeToggle from '../components/ThemeToggle'
import TaskPanel from '../components/TaskPanel'
import MilestonePanel from '../components/MilestonePanel'
import ProjectPanel from '../components/ProjectPanel'
import { fmtDate, addDays, dayDiff, generateExportHTML } from '../lib/exportUtils'

const COLW = 20

export default function GanttPage({ projectId, mode, onBack }) {
  const readOnly = mode === 'view'
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [milestones, setMilestones] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [scurveOn, setScurveOn] = useState(true)
  const [saving, setSaving] = useState(false)
  const [panelState, setPanelState] = useState({ open: false, task: null })
  const [milestonePanel, setMilestonePanel] = useState({ open: false, milestone: null })
  const [projectPanelOpen, setProjectPanelOpen] = useState(false)
  const dragState = useRef(null)
  const reorderDragId = useRef(null)

  async function loadAll() {
    setLoading(true)
    setError('')
    const [{ data: proj, error: projErr }, { data: taskRows, error: taskErr }, { data: msRows, error: msErr }] =
      await Promise.all([
        supabase.from('projects').select('*').eq('id', projectId).single(),
        supabase
          .from('tasks')
          .select('*')
          .eq('project_id', projectId)
          .order('sort_order', { ascending: true, nullsFirst: false })
          .order('plan_start', { ascending: true }),
        supabase.from('milestones').select('*').eq('project_id', projectId).order('day'),
      ])
    if (projErr || taskErr || msErr) {
      setError((projErr || taskErr || msErr).message)
    } else {
      setProject(proj)
      setTasks(taskRows || [])
      setMilestones(msRows || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  const timelineStart = useMemo(() => {
    if (tasks.length === 0) return new Date().toISOString().slice(0, 10)
    return tasks.reduce((min, t) => (t.plan_start < min ? t.plan_start : min), tasks[0].plan_start)
  }, [tasks])

  const totalDays = useMemo(() => {
    if (tasks.length === 0) return 28
    const end = tasks.reduce((max, t) => {
      const e = addDays(t.plan_start, t.plan_duration)
      return e > max ? e : max
    }, tasks[0].plan_start)
    return Math.max(28, dayDiff(end, timelineStart) + 5)
  }, [tasks, timelineStart])

  const totalWeight = tasks.reduce((s, t) => s + (Number(t.weight) || 0), 0)

  function shiftDependents(parentId, deltaDays, draft, visited = new Set()) {
    draft
      .filter(t => t.depends_on === parentId)
      .forEach(child => {
        if (visited.has(child.id)) return
        visited.add(child.id)
        child.plan_start = addDays(child.plan_start, deltaDays)
        shiftDependents(child.id, deltaDays, draft, visited)
      })
  }

  function startDrag(e, taskId) {
    if (readOnly) return
    e.preventDefault()
    const task = tasks.find(t => t.id === taskId)
    dragState.current = { taskId, startX: e.clientX, originalStart: task.plan_start }
    window.addEventListener('mousemove', onDrag)
    window.addEventListener('mouseup', endDrag)
  }

  function onDrag(e) {
    if (!dragState.current) return
    const deltaPx = e.clientX - dragState.current.startX
    const deltaDays = Math.round(deltaPx / COLW)
    const newStart = addDays(dragState.current.originalStart, deltaDays)
    setTasks(prev => {
      const draft = prev.map(t => ({ ...t }))
      const task = draft.find(t => t.id === dragState.current.taskId)
      if (task.plan_start !== newStart) {
        const diff = dayDiff(newStart, task.plan_start)
        task.plan_start = newStart
        shiftDependents(task.id, diff, draft)
      }
      return draft
    })
  }

  async function endDrag() {
    window.removeEventListener('mousemove', onDrag)
    window.removeEventListener('mouseup', endDrag)
    if (!dragState.current) return
    dragState.current = null
    setSaving(true)
    const errors = (await Promise.all(
      tasks.map(t => supabase.from('tasks').update({ plan_start: t.plan_start }).eq('id', t.id))
    )).map(r => r.error).filter(Boolean)
    setSaving(false)
    if (errors.length) alert('บันทึกวันที่ไม่สำเร็จ: ' + errors[0].message)
  }

  // ลาก task สลับลำดับบน-ล่างในตาราง (ไม่เกี่ยวกับวันที่ — แค่เปลี่ยนลำดับการแสดงผล)
  function handleRowDragStart(e, taskId) {
    if (readOnly) return
    reorderDragId.current = taskId
    e.dataTransfer.effectAllowed = 'move'
  }

  function handleRowDragOver(e) {
    if (readOnly) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  async function handleRowDrop(e, targetTaskId) {
    if (readOnly) return
    e.preventDefault()
    const draggedId = reorderDragId.current
    reorderDragId.current = null
    if (!draggedId || draggedId === targetTaskId) return

    const fromIndex = tasks.findIndex(t => t.id === draggedId)
    const toIndex = tasks.findIndex(t => t.id === targetTaskId)
    if (fromIndex === -1 || toIndex === -1) return

    const reordered = [...tasks]
    const [moved] = reordered.splice(fromIndex, 1)
    reordered.splice(toIndex, 0, moved)

    // กำหนด sort_order ใหม่ตามตำแหน่งที่เรียงล่าสุด
    const withNewOrder = reordered.map((t, i) => ({ ...t, sort_order: i + 1 }))
    setTasks(withNewOrder)

    setSaving(true)
    const errors = (await Promise.all(
      withNewOrder.map(t => supabase.from('tasks').update({ sort_order: t.sort_order }).eq('id', t.id))
    )).map(r => r.error).filter(Boolean)
    setSaving(false)
    if (errors.length) alert('บันทึกลำดับงานไม่สำเร็จ: ' + errors[0].message)
  }

  const scurve = useMemo(() => {
    const labels = []
    const planned = []
    const actual = []
    const todayStr = new Date().toISOString().slice(0, 10)
    for (let d = 0; d < totalDays; d++) {
      const day = addDays(timelineStart, d)
      let p = 0
      let a = 0
      tasks.forEach(t => {
        const w = Number(t.weight) || 0
        // planned cumulative
        const pEnd = addDays(t.plan_start, t.plan_duration)
        if (day >= pEnd) p += w
        else if (day >= t.plan_start) p += w * ((dayDiff(day, t.plan_start) + 1) / t.plan_duration)
        // actual cumulative: สะสมตาม actual_start + actual_duration จริง
        if (t.actual_start && day >= t.actual_start) {
          const pct = (Number(t.percent_complete) || 0) / 100
          const dur = Math.max(Number(t.actual_duration) || 1, 1)
          const aEnd = addDays(t.actual_start, dur)
          if (day >= aEnd) {
            a += w * pct
          } else {
            a += w * pct * ((dayDiff(day, t.actual_start) + 1) / dur)
          }
        }
      })
      labels.push(d + 1)
      planned.push(Math.round(p * 10) / 10)
      actual.push(day <= todayStr ? Math.round(a * 10) / 10 : null)
    }
    return { labels, planned, actual }
  }, [tasks, timelineStart, totalDays])

  // หา index ของ "วันนี้" จริง ๆ เทียบกับจุดเริ่มไทม์ไลน์ แทนการ hardcode
  const todayIndex = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const idx = dayDiff(todayStr, timelineStart)
    return Math.max(0, Math.min(idx, totalDays - 1))
  }, [timelineStart, totalDays])

  function exportHTML() {
    const html = generateExportHTML(project, tasks, milestones)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(project.name || 'planivo').replace(/[^\w฀-๿]/g, '_')}.html`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  function exportPDF() {
    const html = generateExportHTML(project, tasks, milestones)
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    setTimeout(() => win.print(), 400)
  }

  if (loading) return <div className="page">กำลังโหลดข้อมูลโปรเจกต์...</div>
  if (error) return <div className="page error-text">โหลดข้อมูลไม่สำเร็จ: {error}</div>
  if (!project) return <div className="page">ไม่พบโปรเจกต์นี้</div>

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="brand" onClick={onBack}>
            <PlanivoLogo size={22} />
            <span>Planivo</span>
          </div>
          <span style={{ color: 'var(--text-muted)' }}>›</span>
          <button onClick={onBack}>โปรเจกต์ทั้งหมด</button>
          {readOnly && (
            <span
              style={{
                fontSize: 11,
                padding: '3px 8px',
                borderRadius: 6,
                background: 'var(--surface-1)',
                color: 'var(--text-secondary)',
              }}
            >
              อ่านอย่างเดียว
            </span>
          )}
          {saving && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>กำลังบันทึก...</span>}
        </div>
        <ThemeToggle />
      </div>

      <div className="page">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            background: 'var(--surface-1)',
            borderRadius: 'var(--radius-lg)',
            padding: '14px 16px',
            marginBottom: 18,
          }}
        >
          {/* ซ้าย: โลโก้ลูกค้า + ชื่อโครงการ */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {project.client_logo_url && (
              <img
                src={project.client_logo_url}
                alt="client logo"
                style={{ height: 88, maxWidth: 160, objectFit: 'contain', borderRadius: 4 }}
              />
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {project.client_name && (
                <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>ลูกค้า: {project.client_name}</p>
              )}
              <p style={{ fontWeight: 700, fontSize: 15, margin: 0 }}>{project.name}</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                {fmtDate(project.start_date)} – {fmtDate(project.end_date)}
              </p>
            </div>
          </div>

          {/* ขวา: โลโก้บริษัทตัวเอง + ชื่อบริษัท + ปุ่มแก้ไข */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ textAlign: 'right' }}>
              {project.company_name && (
                <p style={{ fontWeight: 600, fontSize: 13, margin: 0 }}>{project.company_name}</p>
              )}
            </div>
            {project.company_logo_url && (
              <img
                src={project.company_logo_url}
                alt="company logo"
                style={{ height: 88, maxWidth: 160, objectFit: 'contain', borderRadius: 4 }}
              />
            )}
            {!readOnly && (
              <button
                onClick={() => setProjectPanelOpen(true)}
                style={{ width: 34, height: 34, padding: 0, fontSize: 14, flexShrink: 0 }}
                title="แก้ไขข้อมูลโครงการ"
              >
                ✏️
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 8,
          }}
        >
          {!readOnly && (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
              ℹ️ ลาก task เพื่อขยับวันที่ — งานที่ผูก dependency จะเลื่อนตามอัตโนมัติ
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            {!readOnly && <button onClick={() => setMilestonePanel({ open: true, milestone: null })}>🚩 เพิ่มงวดงาน</button>}
            {!readOnly && <button onClick={() => setPanelState({ open: true, task: null })}>+ เพิ่ม task</button>}
            <button onClick={exportHTML} title="ดาวน์โหลดไฟล์ HTML">⬇ HTML</button>
            <button onClick={exportPDF} title="เปิดหน้าพิมพ์ / บันทึก PDF">🖨 PDF</button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '460px 1fr',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            background: 'var(--surface)',
            userSelect: 'none',
          }}
        >
          <div style={{ borderRight: '1px solid var(--border)' }}>
            {/* Header row */}
            <div
              style={{
                height: 40,
                display: 'grid',
                gridTemplateColumns: '20px 32px 1fr 110px 110px 32px',
                alignItems: 'center',
                padding: '0 4px',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--text-muted)',
                borderBottom: '1px solid var(--border)',
                background: 'var(--surface-1)',
              }}
            >
              <span />
              <span style={{ textAlign: 'center' }}>No.</span>
              <span style={{ paddingLeft: 8 }}>งาน</span>
              <span>วันแผน</span>
              <span>วันจริง</span>
              <span />
            </div>
            {tasks.map((t, idx) => (
              <div
                key={t.id}
                draggable={!readOnly}
                onDragStart={e => handleRowDragStart(e, t.id)}
                onDragOver={handleRowDragOver}
                onDrop={e => handleRowDrop(e, t.id)}
                style={{
                  height: 52,
                  display: 'grid',
                  gridTemplateColumns: '20px 32px 1fr 110px 110px 32px',
                  alignItems: 'center',
                  padding: '0 4px',
                  fontSize: 13,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <span
                  style={{
                    cursor: readOnly ? 'default' : 'grab',
                    color: 'var(--text-muted)',
                    fontSize: 14,
                    textAlign: 'center',
                    userSelect: 'none',
                    visibility: readOnly ? 'hidden' : 'visible',
                  }}
                  title="ลากเพื่อเรียงลำดับ"
                >
                  ⠿
                </span>
                <span style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>{idx + 1}</span>
                <div style={{ paddingLeft: 8, overflow: 'hidden' }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    {t.weight ?? 0}%{t.assignee ? ` · ${t.assignee}` : ''}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, paddingRight: 4 }}>
                  <div>{fmtDate(t.plan_start)}</div>
                  <div style={{ color: 'var(--text-muted)' }}>{fmtDate(addDays(t.plan_start, t.plan_duration - 1))}</div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, paddingRight: 4 }}>
                  {t.actual_start ? (
                    <>
                      <div>{fmtDate(t.actual_start)}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{fmtDate(addDays(t.actual_start, (t.actual_duration || 1) - 1))}</div>
                    </>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </div>
                {!readOnly ? (
                  <button
                    onClick={() => setPanelState({ open: true, task: t })}
                    style={{ width: 28, height: 28, padding: 0, fontSize: 12 }}
                    aria-label={`แก้ไข ${t.name}`}
                    title="แก้ไข task"
                  >
                    ✏️
                  </button>
                ) : <span />}
              </div>
            ))}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: totalDays * COLW }}>
              <div
                style={{
                  height: 40,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${totalDays}, ${COLW}px)`,
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--surface-1)',
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  alignItems: 'end',
                  paddingBottom: 4,
                  position: 'relative',
                }}
              >
                {Array.from({ length: totalDays }).map((_, i) => (
                  <div key={i} style={{ textAlign: 'center' }}>
                    {i + 1}
                  </div>
                ))}
                {!readOnly &&
                  milestones.map(m => {
                    const left = dayDiff(m.day, timelineStart) * COLW + COLW / 2
                    return (
                      <button
                        key={m.id}
                        onClick={() => setMilestonePanel({ open: true, milestone: m })}
                        title={`${m.label} — คลิกเพื่อแก้ไข`}
                        style={{
                          position: 'absolute',
                          top: 1,
                          left: left - 9,
                          width: 18,
                          height: 18,
                          padding: 0,
                          border: 'none',
                          background: 'transparent',
                          fontSize: 14,
                          lineHeight: 1,
                          cursor: 'pointer',
                          zIndex: 5,
                        }}
                      >
                        🚩
                      </button>
                    )
                  })}
              </div>

              <div style={{ position: 'relative' }}>
                {tasks.map(t => {
                  const left = dayDiff(t.plan_start, timelineStart) * COLW
                  const width = t.plan_duration * COLW - 4
                  return (
                    <div
                      key={t.id}
                      style={{
                        position: 'relative',
                        height: 52,
                        borderBottom: '1px solid var(--border)',
                        backgroundImage:
                          'repeating-linear-gradient(to right, var(--border) 0, var(--border) 1px, transparent 1px, transparent 20px)',
                      }}
                    >
                      <div
                        onMouseDown={e => startDrag(e, t.id)}
                        style={{
                          position: 'absolute',
                          top: 8,
                          left,
                          width,
                          height: 16,
                          borderRadius: 6,
                          background: 'var(--purple)',
                          cursor: readOnly ? 'default' : 'grab',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '0 6px',
                          overflow: 'hidden',
                          userSelect: 'none',
                        }}
                      >
                        <span style={{ fontSize: 10, color: '#fff', whiteSpace: 'nowrap' }}>{t.assignee}</span>
                      </div>
                      {t.actual_start && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 30,
                            left: dayDiff(t.actual_start, timelineStart) * COLW,
                            width: Math.max(t.actual_duration || 1, 1) * COLW - 4,
                            height: 14,
                            borderRadius: 5,
                            background: '#993C1D',
                          }}
                        />
                      )}
                    </div>
                  )
                })}

                {milestones.map(m => {
                  const left = dayDiff(m.day, timelineStart) * COLW + COLW / 2
                  return (
                    <div
                      key={m.id}
                      title={m.label}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left,
                        width: 1,
                        height: tasks.length * 52,
                        background: 'var(--warning)',
                        opacity: 0.5,
                        pointerEvents: 'none',
                      }}
                    />
                  )
                })}

                {/* ลูกศร dependency */}
                <svg
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: totalDays * COLW,
                    height: tasks.length * 52,
                    pointerEvents: 'none',
                    overflow: 'visible',
                  }}
                >
                  {tasks.map(child => {
                    if (!child.depends_on) return null
                    const parentIdx = tasks.findIndex(t => t.id === child.depends_on)
                    if (parentIdx === -1) return null
                    const childIdx = tasks.findIndex(t => t.id === child.id)
                    const parent = tasks[parentIdx]

                    const x1 = dayDiff(parent.plan_start, timelineStart) * COLW + parent.plan_duration * COLW - 4
                    const y1 = parentIdx * 52 + 16
                    const x2 = dayDiff(child.plan_start, timelineStart) * COLW
                    const y2 = childIdx * 52 + 16
                    // elbowX ห้ามเกิน x2 — ป้องกัน segment ย้อนกลับสร้างรูปสี่เหลี่ยม
                    const elbowX = Math.min(x1 + 10, x2)

                    return (
                      <g key={child.id}>
                        <path
                          d={`M ${x1} ${y1} H ${elbowX} V ${y2} H ${x2}`}
                          fill="none"
                          stroke="var(--purple)"
                          strokeWidth={1.5}
                          strokeDasharray="5,3"
                          opacity={0.65}
                        />
                        {/* หัวลูกศรชี้ขวาที่ปลายทาง */}
                        <polygon
                          points={`${x2},${y2} ${x2 - 6},${y2 - 3} ${x2 - 6},${y2 + 3}`}
                          fill="var(--purple)"
                          opacity={0.75}
                        />
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>
          </div>
        </div>

        {tasks.length > 0 && Math.round(totalWeight) !== 100 && (
          <p style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 12, color: 'var(--warning)' }}>
            ⚠️ น้ำหนักงานรวมตอนนี้ {Math.round(totalWeight)}% ควรปรับให้รวมเป็น 100%
          </p>
        )}

        <div style={{ display: 'flex', gap: 18, marginTop: 14, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
          <span>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: 'var(--purple)', marginRight: 6 }} />
            แผน (Planning)
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 10, height: 3, background: '#993C1D', marginRight: 6 }} />
            จริง (Actual)
          </span>
          <span>🚩 งวดงาน</span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 30,
            marginBottom: 14,
            paddingTop: 22,
            borderTop: '1px solid var(--border)',
          }}
        >
          <h3 style={{ fontSize: 15, margin: 0, fontWeight: 700 }}>S-curve ความคืบหน้างาน</h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--text-secondary)' }}>
            <input type="checkbox" checked={scurveOn} onChange={e => setScurveOn(e.target.checked)} style={{ width: 'auto' }} />
            {scurveOn ? 'เปิดอยู่' : 'ปิดอยู่'}
          </label>
        </div>

        {scurveOn && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 12, marginBottom: 16 }}>
              <MetricCard label="น้ำหนักงานรวม" value={`${Math.round(totalWeight)}%`} />
              <MetricCard label="ความคืบหน้าตามแผน (วันนี้)" value={`${Math.round(scurve.planned[todayIndex] || 0)}%`} />
              <MetricCard label="ความคืบหน้าจริง" value={`${Math.round(scurve.actual[todayIndex] ?? 0)}%`} />
            </div>
            <SCurveChart labels={scurve.labels} planned={scurve.planned} actual={scurve.actual} />
          </div>
        )}
      </div>

      <ProjectPanel
        open={projectPanelOpen}
        project={project}
        onClose={() => setProjectPanelOpen(false)}
        onSaved={(saved) => {
          setProject(saved)
          setProjectPanelOpen(false)
        }}
      />

      <TaskPanel
        open={panelState.open}
        projectId={projectId}
        task={panelState.task}
        allTasks={tasks}
        onClose={() => setPanelState({ open: false, task: null })}
        onSaved={(savedTask, isEdit) => {
          setTasks(prev =>
            isEdit ? prev.map(t => (t.id === savedTask.id ? savedTask : t)) : [...prev, savedTask]
          )
          setPanelState({ open: false, task: null })
        }}
        onDeleted={deletedId => {
          setTasks(prev =>
            prev
              .filter(t => t.id !== deletedId)
              .map(t => (t.depends_on === deletedId ? { ...t, depends_on: null } : t))
          )
          setPanelState({ open: false, task: null })
        }}
      />

      <MilestonePanel
        open={milestonePanel.open}
        projectId={projectId}
        milestone={milestonePanel.milestone}
        onClose={() => setMilestonePanel({ open: false, milestone: null })}
        onSaved={(savedMilestone, isEdit) => {
          setMilestones(prev => {
            const next = isEdit
              ? prev.map(m => (m.id === savedMilestone.id ? savedMilestone : m))
              : [...prev, savedMilestone]
            return next.sort((a, b) => (a.day < b.day ? -1 : 1))
          })
          setMilestonePanel({ open: false, milestone: null })
        }}
        onDeleted={deletedId => {
          setMilestones(prev => prev.filter(m => m.id !== deletedId))
          setMilestonePanel({ open: false, milestone: null })
        }}
      />
    </div>
  )
}

function MetricCard({ label, value }) {
  return (
    <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '1rem' }}>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 4px' }}>{label}</p>
      <p style={{ fontSize: 24, fontWeight: 500, margin: 0 }}>{value}</p>
    </div>
  )
}

// แปลง array ของ [x,y] เป็น smooth cubic bezier path (Catmull-Rom → Bezier)
function smoothPath(pts) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(i + 2, pts.length - 1)]
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

function SCurveChart({ labels, planned, actual }) {
  const n = labels.length
  if (n === 0) return <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>ยังไม่มีข้อมูล task</p>

  const W = 800, H = 200
  const PL = 38, PR = 16, PT = 8, PB = 28
  const cW = W - PL - PR
  const cH = H - PT - PB

  const toX = i => PL + (n > 1 ? i / (n - 1) : 0.5) * cW
  const toY = v => PT + cH * (1 - v / 100)

  // downsample เพื่อให้ bezier curve สวยขึ้น (ลดจุดที่ซ้ำค่าเดิม)
  const sampleStep = Math.max(1, Math.floor(n / 40))
  const sampledIdx = Array.from({ length: n }, (_, i) => i).filter(
    (i, _, arr) => i % sampleStep === 0 || i === arr[arr.length - 1]
  )

  const plannedXY = sampledIdx.map(i => [toX(i), toY(planned[i])])
  const plannedD = smoothPath(plannedXY)

  // actual: แยก segments ตรงที่มีค่า null
  const actualSegPaths = []
  let seg = []
  actual.forEach((v, i) => {
    if (v != null && sampledIdx.includes(i)) {
      seg.push([toX(i), toY(v)])
    } else if (v == null && seg.length) {
      actualSegPaths.push(smoothPath(seg))
      seg = []
    }
  })
  if (seg.length) actualSegPaths.push(smoothPath(seg))

  const lastActualIdx = actual.reduce((last, v, i) => (v != null ? i : last), -1)

  const yGrid = [0, 25, 50, 75, 100]
  const step = Math.max(1, Math.ceil(n / 12))
  const xTicks = Array.from({ length: n }, (_, i) => i).filter(i => i % step === 0 || i === n - 1)

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <svg width={24} height={10}><line x1={0} y1={5} x2={24} y2={5} stroke="#2a78d6" strokeWidth={2} /></svg>
          แผน (Planning)
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <svg width={24} height={10}><line x1={0} y1={5} x2={24} y2={5} stroke="#eb6834" strokeWidth={2} /></svg>
          จริง (Actual)
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: H, display: 'block' }}
        preserveAspectRatio="xMidYMid meet"
      >
        {yGrid.map(v => (
          <g key={v}>
            <line x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)} stroke="var(--border)" strokeWidth={v === 0 ? 1 : 0.5} />
            <text x={PL - 5} y={toY(v) + 3.5} textAnchor="end" fontSize={9} fill="var(--text-muted)">{v}%</text>
          </g>
        ))}
        {xTicks.map(i => (
          <text key={i} x={toX(i)} y={H - 4} textAnchor="middle" fontSize={9} fill="var(--text-muted)">
            {labels[i]}
          </text>
        ))}
        {plannedD && (
          <path d={plannedD} fill="none" stroke="#2a78d6" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        )}
        {actualSegPaths.map((d, si) => (
          <path key={si} d={d} fill="none" stroke="#eb6834" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {lastActualIdx >= 0 && (
          <circle
            cx={toX(lastActualIdx)}
            cy={toY(actual[lastActualIdx])}
            r={5}
            fill="#eb6834"
            stroke="#fff"
            strokeWidth={1.5}
          />
        )}
      </svg>
    </div>
  )
}
