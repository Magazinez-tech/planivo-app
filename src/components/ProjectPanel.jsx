import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

function emptyForm() {
  return { name: '', companyName: '', clientName: '', startDate: '', endDate: '' }
}

async function uploadLogo(projectId, file, type) {
  const ext = file.name.split('.').pop().toLowerCase()
  const path = `${projectId}/${type}.${ext}`
  const { error } = await supabase.storage
    .from('project-logos')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  const { data } = supabase.storage.from('project-logos').getPublicUrl(path)
  return data.publicUrl
}

function LogoBox({ preview, placeholder, onClick, onRemove, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
      <div
        onClick={onClick}
        style={{
          width: 76,
          height: 76,
          border: '2px dashed var(--border)',
          borderRadius: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          overflow: 'hidden',
          flexShrink: 0,
          background: 'var(--surface-1)',
          position: 'relative',
        }}
        title="คลิกเพื่ออัปโหลดโลโก้"
      >
        {preview ? (
          <img src={preview} style={{ width: '100%', height: '100%', objectFit: 'contain' }} alt="" />
        ) : (
          <span style={{ fontSize: 28, opacity: 0.3 }}>{placeholder}</span>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center', paddingTop: 4 }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
        <button type="button" onClick={onClick} style={{ fontSize: 11, padding: '4px 10px', width: 'fit-content' }}>
          {preview ? '🔄 เปลี่ยนรูป' : '📎 อัปโหลดโลโก้'}
        </button>
        {preview && (
          <button
            type="button"
            onClick={onRemove}
            style={{ fontSize: 11, padding: '4px 10px', width: 'fit-content', color: 'var(--danger)', borderColor: 'var(--danger-bg)' }}
          >
            ✕ ลบโลโก้
          </button>
        )}
      </div>
    </div>
  )
}

export default function ProjectPanel({ open, project, userId, onClose, onSaved }) {
  const isEdit = Boolean(project)
  const [form, setForm] = useState(emptyForm())
  const [companyLogoUrl, setCompanyLogoUrl] = useState('')
  const [clientLogoUrl, setClientLogoUrl] = useState('')
  const [companyLogoFile, setCompanyLogoFile] = useState(null)
  const [clientLogoFile, setClientLogoFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const companyRef = useRef(null)
  const clientRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setCompanyLogoFile(null)
    setClientLogoFile(null)
    if (project) {
      setForm({
        name: project.name || '',
        companyName: project.company_name || '',
        clientName: project.client_name || '',
        startDate: project.start_date || '',
        endDate: project.end_date || '',
      })
      setCompanyLogoUrl(project.company_logo_url || '')
      setClientLogoUrl(project.client_logo_url || '')
    } else {
      setForm(emptyForm())
      setCompanyLogoUrl('')
      setClientLogoUrl('')
    }
    setError('')
  }, [open, project])

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
  }

  const companyPreview = companyLogoFile ? URL.createObjectURL(companyLogoFile) : companyLogoUrl
  const clientPreview = clientLogoFile ? URL.createObjectURL(clientLogoFile) : clientLogoUrl

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!form.name.trim()) { setError('กรุณากรอกชื่อโครงการ'); return }

    setSaving(true)

    const payload = {
      name: form.name.trim(),
      company_name: form.companyName.trim() || null,
      client_name: form.clientName.trim() || null,
      start_date: form.startDate || null,
      end_date: form.endDate || null,
    }

    // Step 1: save project
    let result
    if (isEdit) {
      result = await supabase.from('projects').update(payload).eq('id', project.id).select().single()
    } else {
      result = await supabase.from('projects').insert({ ...payload, owner_id: userId }).select().single()
    }

    if (result.error) { setError(result.error.message); setSaving(false); return }
    const projectId = result.data.id

    // Step 2: handle logos
    const logoUpdates = {}

    // company logo
    if (companyLogoFile) {
      try { logoUpdates.company_logo_url = await uploadLogo(projectId, companyLogoFile, 'company') }
      catch (err) { setError('อัปโหลดโลโก้บริษัทไม่สำเร็จ: ' + err.message); setSaving(false); return }
    } else if (!companyLogoUrl && project?.company_logo_url) {
      logoUpdates.company_logo_url = null
    }

    // client logo
    if (clientLogoFile) {
      try { logoUpdates.client_logo_url = await uploadLogo(projectId, clientLogoFile, 'client') }
      catch (err) { setError('อัปโหลดโลโก้ลูกค้าไม่สำเร็จ: ' + err.message); setSaving(false); return }
    } else if (!clientLogoUrl && project?.client_logo_url) {
      logoUpdates.client_logo_url = null
    }

    // Step 3: update with logo URLs if any changed
    let finalProject = result.data
    if (Object.keys(logoUpdates).length > 0) {
      const { data: updated, error: upErr } = await supabase
        .from('projects')
        .update(logoUpdates)
        .eq('id', projectId)
        .select()
        .single()
      if (upErr) { setError(upErr.message); setSaving(false); return }
      finalProject = updated
    }

    setSaving(false)
    onSaved(finalProject, isEdit)
  }

  if (!open) return null

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200 }}
      />
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width: 380,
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
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
            {isEdit ? 'แก้ไขข้อมูลโครงการ' : 'สร้างโครงการใหม่'}
          </h3>
          <button onClick={onClose} style={{ width: 32, height: 32, padding: 0 }} aria-label="ปิด">✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* ชื่อโครงการ */}
          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              ชื่อโครงการ
            </label>
            <input
              type="text"
              placeholder="เช่น โครงการก่อสร้างอาคาร A"
              value={form.name}
              onChange={e => update('name', e.target.value)}
              autoFocus
            />
          </div>

          {/* บริษัทตัวเอง */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px', fontWeight: 600 }}>
              บริษัทของคุณ
            </p>
            <LogoBox
              preview={companyPreview}
              placeholder="🏢"
              label="PNG / JPG ขนาดไม่เกิน 2MB"
              onClick={() => companyRef.current?.click()}
              onRemove={() => { setCompanyLogoFile(null); setCompanyLogoUrl('') }}
            />
            <input
              ref={companyRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={e => setCompanyLogoFile(e.target.files[0] || null)}
            />
            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                ชื่อบริษัท
              </label>
              <input
                type="text"
                placeholder="เช่น บริษัท ABC Construction จำกัด"
                value={form.companyName}
                onChange={e => update('companyName', e.target.value)}
              />
            </div>
          </div>

          {/* ลูกค้า */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px', fontWeight: 600 }}>
              ลูกค้า / เจ้าของโครงการ
            </p>
            <LogoBox
              preview={clientPreview}
              placeholder="🏗"
              label="PNG / JPG ขนาดไม่เกิน 2MB"
              onClick={() => clientRef.current?.click()}
              onRemove={() => { setClientLogoFile(null); setClientLogoUrl('') }}
            />
            <input
              ref={clientRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={e => setClientLogoFile(e.target.files[0] || null)}
            />
            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                ชื่อลูกค้า
              </label>
              <input
                type="text"
                placeholder="เช่น บริษัท XYZ จำกัด"
                value={form.clientName}
                onChange={e => update('clientName', e.target.value)}
              />
            </div>
          </div>

          {/* ระยะเวลา */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, fontWeight: 600 }}>ระยะเวลาโครงการ</p>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>วันเริ่มต้น</label>
              <input type="date" value={form.startDate} onChange={e => update('startDate', e.target.value)} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>วันสิ้นสุด</label>
              <input type="date" value={form.endDate} onChange={e => update('endDate', e.target.value)} />
            </div>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button type="button" onClick={onClose} style={{ flex: 1 }}>ยกเลิก</button>
            <button type="submit" className="primary" style={{ flex: 1 }} disabled={saving}>
              {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'สร้างโครงการ'}
            </button>
          </div>
        </form>
      </div>
    </>
  )
}
