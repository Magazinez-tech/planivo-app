import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import PlanivoLogo from '../components/PlanivoLogo'
import ThemeToggle from '../components/ThemeToggle'
import ProjectPanel from '../components/ProjectPanel'
import { generateExportHTML } from '../lib/exportUtils'

const STATUS_COLOR = {
  กำลังทำ: 'accent',
  ใกล้เสร็จ: 'success',
  เสร็จสิ้น: 'success',
  เพิ่งเริ่ม: 'warning',
  ล่าช้ากว่าแผน: 'danger',
}

function deriveProgress(tasks) {
  if (!tasks || tasks.length === 0) return 0
  const totalWeight = tasks.reduce((s, t) => s + (t.weight || 0), 0)
  if (totalWeight === 0) return 0
  // ใช้ actual_duration เป็นตัวบ่งชี้คร่าว ๆ ว่า task ไหนเริ่มทำงานจริงแล้ว
  const done = tasks.reduce((s, t) => (t.actual_start ? s + (t.weight || 0) : s), 0)
  return Math.round((done / totalWeight) * 100)
}

export default function ProjectListPage({ onOpenProject }) {
  const { user, signOut } = useAuth()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [openMenuId, setOpenMenuId] = useState(null)
  const [projectPanel, setProjectPanel] = useState({ open: false, project: null })
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [exporting, setExporting] = useState(null)

  async function loadProjects() {
    setLoading(true)
    setError('')
    const { data, error } = await supabase
      .from('projects')
      .select('*, tasks(*)')
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setProjects(data || [])
    setLoading(false)
  }

  useEffect(() => {
    loadProjects()
  }, [])

  function handleCreateProject() {
    setProjectPanel({ open: true, project: null })
  }

  async function loadProjectData(projectId) {
    const [{ data: tasks }, { data: milestones }] = await Promise.all([
      supabase.from('tasks').select('*').eq('project_id', projectId).order('sort_order'),
      supabase.from('milestones').select('*').eq('project_id', projectId).order('day'),
    ])
    return { tasks: tasks || [], milestones: milestones || [] }
  }

  async function handleExportHTML(project) {
    setExporting(project.id + '-html')
    setOpenMenuId(null)
    const { tasks, milestones } = await loadProjectData(project.id)
    const html = generateExportHTML(project, tasks, milestones)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = (project.name || 'planivo') + '-gantt.html'
    a.click()
    URL.revokeObjectURL(url)
    setExporting(null)
  }

  async function handleExportPDF(project) {
    setExporting(project.id + '-pdf')
    setOpenMenuId(null)
    const { tasks, milestones } = await loadProjectData(project.id)
    const html = generateExportHTML(project, tasks, milestones)
    const w = window.open('', '_blank')
    w.document.write(html)
    w.document.close()
    w.onload = () => { w.print() }
    setExporting(null)
  }

  async function handleDelete(project) {
    const { error } = await supabase.from('projects').delete().eq('id', project.id)
    if (error) { alert('ลบไม่สำเร็จ: ' + error.message); return }
    setProjects(prev => prev.filter(p => p.id !== project.id))
    setDeleteConfirm(null)
  }

  const filtered = projects.filter(p => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return p.name?.toLowerCase().includes(q) || p.client_name?.toLowerCase().includes(q)
  })

  return (
    <div>
      <div className="topbar">
        <div className="brand">
          <PlanivoLogo size={28} />
          <span>Planivo</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            type="text"
            placeholder="ค้นหาโปรเจกต์หรือลูกค้า"
            style={{ width: 200 }}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button onClick={handleCreateProject}>
            + โปรเจกต์ใหม่
          </button>
          <ThemeToggle />
          <div className="avatar">{(user?.email || '?').slice(0, 2).toUpperCase()}</div>
          <button onClick={signOut}>ออกจากระบบ</button>
        </div>
      </div>

      <div className="page">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h2 style={{ fontSize: 19, margin: 0, fontWeight: 700 }}>โปรเจกต์ของฉัน</h2>
        </div>

        {loading && <p style={{ color: 'var(--text-secondary)' }}>กำลังโหลดโปรเจกต์...</p>}
        {error && <p className="error-text">โหลดข้อมูลไม่สำเร็จ: {error}</p>}

        {!loading && !error && filtered.length === 0 && (
          <p style={{ color: 'var(--text-secondary)' }}>
            ยังไม่มีโปรเจกต์ — กดปุ่ม "+ โปรเจกต์ใหม่" เพื่อเริ่มต้น
          </p>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {filtered.map(p => {
            const progress = deriveProgress(p.tasks)
            const taskCount = p.tasks?.length || 0
            const status = progress === 100 ? 'เสร็จสิ้น' : progress > 0 ? 'กำลังทำ' : 'เพิ่งเริ่ม'
            const color = STATUS_COLOR[status] || 'accent'
            return (
              <div
                key={p.id}
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    {p.company_name && (
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '0 0 2px' }}>
                        {p.company_name}
                      </p>
                    )}
                    <h3
                      style={{
                        fontSize: 14,
                        margin: 0,
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.name}
                    </h3>
                    <p
                      style={{
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        margin: '3px 0 0',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.client_name || 'ไม่ระบุลูกค้า'}
                    </p>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '4px 9px',
                      borderRadius: 999,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      fontWeight: 600,
                      background: `var(--${color === 'accent' ? 'accent-bg' : color + '-bg'})`,
                      color: `var(--${color === 'accent' ? 'accent-ink' : color === 'success' ? 'success-ink' : color})`,
                    }}
                  >
                    {status}
                  </span>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      marginBottom: 5,
                    }}
                  >
                    <span>ความคืบหน้า</span>
                    <span>{progress}%</span>
                  </div>
                  <div style={{ height: 6, background: 'var(--surface-1)', borderRadius: 3, overflow: 'hidden' }}>
                    <div
                      style={{ height: '100%', width: `${progress}%`, background: 'var(--purple)', borderRadius: 3 }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>📋 {taskCount} งาน</span>
                  <span>📅 {p.end_date || 'ยังไม่กำหนด'}</span>
                </div>

                <div style={{ display: 'flex', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12, position: 'relative' }}>
                  <button style={{ flex: 1, fontSize: 12, height: 34 }} onClick={() => onOpenProject(p.id, 'view')}>
                    เปิดดู
                  </button>
                  <button style={{ flex: 1, fontSize: 12, height: 34 }} onClick={() => onOpenProject(p.id, 'edit')}>
                    Gantt
                  </button>
                  <button
                    style={{ width: 34, padding: 0, fontSize: 13, height: 34 }}
                    title="แก้ไขข้อมูลโครงการ"
                    onClick={() => setProjectPanel({ open: true, project: p })}
                  >
                    ✏️
                  </button>
                  <div style={{ position: 'relative' }}>
                    <button
                      style={{ width: 34, flex: 'none', padding: 0, fontSize: 12, height: 34 }}
                      onClick={() => setOpenMenuId(openMenuId === p.id ? null : p.id)}
                      aria-label="export"
                      title="ส่งออก"
                    >
                      {exporting?.startsWith(p.id) ? '…' : '⬇'}
                    </button>
                    {openMenuId === p.id && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 42,
                          right: 0,
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--radius)',
                          padding: 6,
                          minWidth: 150,
                          zIndex: 20,
                          boxShadow: 'var(--shadow)',
                        }}
                      >
                        <DropdownBtn label="📄 ส่งออกเป็น PDF" onClick={() => handleExportPDF(p)} />
                        <DropdownBtn label="🌐 ส่งออกเป็น HTML" onClick={() => handleExportHTML(p)} />
                      </div>
                    )}
                  </div>
                  <button
                    style={{ width: 34, padding: 0, fontSize: 14, height: 34, color: 'var(--danger)' }}
                    title="ลบโครงการ"
                    onClick={() => { setDeleteConfirm(p); setOpenMenuId(null) }}
                  >
                    🗑
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* backdrop ปิด dropdown */}
      {openMenuId && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 10 }}
          onClick={() => setOpenMenuId(null)}
        />
      )}

      <ProjectPanel
        open={projectPanel.open}
        project={projectPanel.project}
        userId={user?.id}
        onClose={() => setProjectPanel({ open: false, project: null })}
        onSaved={(saved, isEdit) => {
          if (isEdit) {
            setProjects(prev => prev.map(p => (p.id === saved.id ? { ...p, ...saved } : p)))
          } else {
            loadProjects()
          }
          setProjectPanel({ open: false, project: null })
        }}
      />

      {/* Delete confirm dialog */}
      {deleteConfirm && (
        <>
          <div
            onClick={() => setDeleteConfirm(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 300 }}
          />
          <div
            style={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%,-50%)',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow)',
              padding: '28px 28px 22px',
              zIndex: 301,
              maxWidth: 380,
              width: '90vw',
            }}
          >
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 10px' }}>ลบโครงการ?</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 20px', lineHeight: 1.6 }}>
              ลบ <strong>"{deleteConfirm.name}"</strong> ออกอย่างถาวร รวมถึง Task และ Milestone ทั้งหมด — ไม่สามารถกู้คืนได้
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button style={{ flex: 1 }} onClick={() => setDeleteConfirm(null)}>ยกเลิก</button>
              <button
                style={{ flex: 1, background: 'var(--danger)', color: '#fff', borderColor: 'var(--danger)' }}
                onClick={() => handleDelete(deleteConfirm)}
              >
                ลบถาวร
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function DropdownBtn({ label, onClick }) {
  return (
    <button
      style={{
        width: '100%',
        textAlign: 'left',
        fontSize: 12,
        border: 'none',
        height: 32,
        justifyContent: 'flex-start',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
      onClick={onClick}
    >
      {label}
    </button>
  )
}
