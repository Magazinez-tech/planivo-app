import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

function emptyForm() {
  return { label: '', day: '' }
}

export default function MilestonePanel({ open, projectId, milestone, onClose, onSaved, onDeleted }) {
  const isEdit = Boolean(milestone)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    if (milestone) {
      setForm({ label: milestone.label || '', day: milestone.day || '' })
    } else {
      setForm(emptyForm())
    }
    setError('')
  }, [open, milestone])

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

    if (!form.label.trim()) {
      setError('กรุณากรอกชื่องวดงาน')
      return
    }
    if (!form.day) {
      setError('กรุณาเลือกวันที่')
      return
    }

    const payload = { label: form.label.trim(), day: form.day }

    setSaving(true)
    let result
    if (isEdit) {
      result = await supabase.from('milestones').update(payload).eq('id', milestone.id).select().single()
    } else {
      result = await supabase
        .from('milestones')
        .insert({ ...payload, project_id: projectId })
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
    if (!milestone) return
    const confirmed = window.confirm(`ลบงวดงาน "${milestone.label}" ใช่หรือไม่?`)
    if (!confirmed) return

    setDeleting(true)
    const { error } = await supabase.from('milestones').delete().eq('id', milestone.id)
    setDeleting(false)

    if (error) {
      setError(error.message)
      return
    }
    onDeleted(milestone.id)
  }

  if (!open) return null

  return (
    <>
      <div onClick={handleClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200 }} />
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
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{isEdit ? 'แก้ไขงวดงาน' : 'เพิ่มงวดงาน'}</h3>
          <button onClick={handleClose} style={{ width: 32, height: 32, padding: 0 }} aria-label="ปิด">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ชื่องวดงาน
            </label>
            <input
              type="text"
              placeholder="เช่น ส่งมอบดีไซน์, ชำระงวด 2"
              value={form.label}
              onChange={e => update('label', e.target.value)}
              autoFocus
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              วันที่
            </label>
            <input type="date" value={form.day} onChange={e => update('day', e.target.value)} />
          </div>

          {error && <p className="error-text">{error}</p>}

          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={handleClose} style={{ flex: 1 }}>
              ยกเลิก
            </button>
            <button type="submit" className="primary" style={{ flex: 1 }} disabled={saving || deleting}>
              {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มงวดงาน'}
            </button>
          </div>

          {isEdit && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving || deleting}
              style={{ color: 'var(--danger)', borderColor: 'var(--danger-bg)', marginTop: 4 }}
            >
              {deleting ? 'กำลังลบ...' : 'ลบงวดงานนี้'}
            </button>
          )}
        </form>
      </div>
    </>
  )
}
