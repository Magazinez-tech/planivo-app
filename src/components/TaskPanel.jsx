import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const ASSIGNEE_PLACEHOLDER = 'เช่น นัท, พลอย, กิต'

function emptyForm() {
  return {
    name: '',
    planStart: '',
    planDuration: 1,
    actualStart: '',
    actualDuration: '',
    assignee: '',
    weight: 0,
    percentComplete: 0,
    dependsOn: '',
  }
}

export default function TaskPanel({ open, projectId, task, allTasks, onClose, onSaved, onDeleted }) {
  const isEdit = Boolean(task)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  // เติมข้อมูลฟอร์มเมื่อเปิด panel ในโหมดแก้ไข หรือรีเซ็ตเมื่อเปิดในโหมดสร้างใหม่
  useEffect(() => {
    if (!open) return
    if (task) {
      setForm({
        name: task.name || '',
        planStart: task.plan_start || '',
        planDuration: task.plan_duration ?? 1,
        actualStart: task.actual_start || '',
        actualDuration: task.actual_duration ?? '',
        assignee: task.assignee || '',
        weight: task.weight ?? 0,
        percentComplete: task.percent_complete ?? 0,
        dependsOn: task.depends_on || '',
      })
    } else {
      setForm(emptyForm())
    }
    setError('')
  }, [open, task])

  function handleClose() {
    setError('')
    onClose()
  }

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!form.name.trim()) {
      setError('กรุณากรอกชื่องาน')
      return
    }
    if (!form.planStart) {
      setError('กรุณาเลือกวันที่เริ่มงาน')
      return
    }
    if (Number(form.planDuration) < 1) {
      setError('ระยะเวลาต้องอย่างน้อย 1 วัน')
      return
    }
    if (form.actualStart && Number(form.actualDuration) < 1) {
      setError('ถ้ากรอกวันที่เริ่มงานจริง ต้องระบุระยะเวลาจริงอย่างน้อย 1 วันด้วย')
      return
    }

    const payload = {
      name: form.name.trim(),
      plan_start: form.planStart,
      plan_duration: Number(form.planDuration),
      actual_start: form.actualStart || null,
      actual_duration: form.actualStart ? Number(form.actualDuration) || 1 : null,
      assignee: form.assignee.trim() || null,
      weight: Number(form.weight) || 0,
      percent_complete: Number(form.percentComplete) || 0,
      depends_on: form.dependsOn || null,
    }

    setSaving(true)
    let result
    if (isEdit) {
      result = await supabase.from('tasks').update(payload).eq('id', task.id).select().single()
    } else {
      const maxOrder = (allTasks || []).reduce((max, t) => Math.max(max, t.sort_order ?? 0), 0)
      result = await supabase
        .from('tasks')
        .insert({ ...payload, project_id: projectId, sort_order: maxOrder + 1 })
        .select()
        .single()
    }
    setSaving(false)

    if (result.error) {
      setError(result.error.message)
      return
    }

    onSaved(result.data, isEdit)
  }

  async function handleDelete() {
    if (!task) return
    const confirmed = window.confirm(`ลบ task "${task.name}" ใช่หรือไม่? การลบนี้ย้อนกลับไม่ได้`)
    if (!confirmed) return

    setDeleting(true)
    const { error } = await supabase.from('tasks').delete().eq('id', task.id)
    setDeleting(false)

    if (error) {
      setError(error.message)
      return
    }
    onDeleted(task.id)
  }

  if (!open) return null

  // task อื่น ๆ ที่เลือกเป็น dependency ได้ (ไม่รวมตัวเอง เพื่อกันเลือกผูกกับตัวเอง)
  const dependencyOptions = (allTasks || []).filter(t => t.id !== task?.id)

  return (
    <>
      <div
        onClick={handleClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200 }}
      />
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width: 360,
          maxWidth: '90vw',
          background: 'var(--surface)',
          borderLeft: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
          zIndex: 201,
          display: 'flex',
          flexDirection: 'column',
          padding: '24px 22px',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{isEdit ? 'แก้ไข task' : 'เพิ่ม task ใหม่'}</h3>
          <button onClick={handleClose} style={{ width: 32, height: 32, padding: 0 }} aria-label="ปิด">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ชื่องาน
            </label>
            <input
              type="text"
              placeholder="เช่น ออกแบบหน้า Dashboard"
              value={form.name}
              onChange={e => update('name', e.target.value)}
              autoFocus
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              วันที่เริ่มงาน (แผน)
            </label>
            <input type="date" value={form.planStart} onChange={e => update('planStart', e.target.value)} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ระยะเวลา (วัน)
            </label>
            <input
              type="number"
              min="1"
              value={form.planDuration}
              onChange={e => update('planDuration', e.target.value)}
            />
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border)',
              paddingTop: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, fontWeight: 500 }}>
              ความคืบหน้าจริง (ไม่บังคับ)
            </p>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                วันที่เริ่มงานจริง (Actual)
              </label>
              <input type="date" value={form.actualStart} onChange={e => update('actualStart', e.target.value)} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                ระยะเวลาจริง (วัน)
              </label>
              <input
                type="number"
                min="1"
                value={form.actualDuration}
                onChange={e => update('actualDuration', e.target.value)}
                disabled={!form.actualStart}
                placeholder={form.actualStart ? '' : 'กรอกวันที่เริ่มงานจริงก่อน'}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ผู้รับผิดชอบ
            </label>
            <input
              type="text"
              placeholder={ASSIGNEE_PLACEHOLDER}
              value={form.assignee}
              onChange={e => update('assignee', e.target.value)}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              น้ำหนักงาน (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.weight}
              onChange={e => update('weight', e.target.value)}
            />
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '6px 0 0' }}>
              ใช้คำนวณกราฟ S-curve — ผลรวมน้ำหนักของทุก task ในโปรเจกต์ควรเท่ากับ 100%
            </p>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ความคืบหน้าจริง (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.percentComplete}
              onChange={e => update('percentComplete', e.target.value)}
            />
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '6px 0 0' }}>
              ใช้คำนวณเส้น Actual ใน S-curve — กรอก 0–100
            </p>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              เริ่มหลังงาน (dependency)
            </label>
            <select value={form.dependsOn} onChange={e => update('dependsOn', e.target.value)}>
              <option value="">— ไม่ผูกกับงานไหน —</option>
              {dependencyOptions.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '6px 0 0' }}>
              เมื่อลากเลื่อนวันที่งานที่เลือกไว้นี้ งานนี้จะเลื่อนตามอัตโนมัติ
            </p>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={handleClose} style={{ flex: 1 }}>
              ยกเลิก
            </button>
            <button type="submit" className="primary" style={{ flex: 1 }} disabled={saving || deleting}>
              {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'เพิ่ม task'}
            </button>
          </div>

          {isEdit && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving || deleting}
              style={{ color: 'var(--danger)', borderColor: 'var(--danger-bg)', marginTop: 4 }}
            >
              {deleting ? 'กำลังลบ...' : 'ลบ task นี้'}
            </button>
          )}

          {!isEdit && (
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0' }}>
              เลือกผูก dependency ตอนนี้ได้เลย หรือกลับมาแก้ไขทีหลังก็ได้
            </p>
          )}
        </form>
      </div>
    </>
  )
}
