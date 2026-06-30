import { useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import PlanivoLogo from '../components/PlanivoLogo'
import ThemeToggle from '../components/ThemeToggle'

export default function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error } = await signIn(email, password)
    setLoading(false)
    if (error) setError(error.message)
    // ถ้า login สำเร็จ AuthContext จะอัปเดต session เอง แล้ว App.jsx จะสลับหน้าให้อัตโนมัติ
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 360 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <ThemeToggle />
        </div>
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: '36px 32px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 26 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
              <PlanivoLogo size={54} />
            </div>
            <h1 style={{ fontSize: 21, fontWeight: 700, margin: 0, letterSpacing: '-0.3px' }}>Planivo</h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '5px 0 0' }}>
              เข้าสู่ระบบจัดการโปรเจกต์
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                อีเมล
              </label>
              <input
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                รหัสผ่าน
              </label>
              <input
                type="password"
                placeholder="กรอกรหัสผ่าน"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)', marginTop: 18 }}>
            ยังไม่มีบัญชี? ติดต่อผู้ดูแลระบบเพื่อสร้างบัญชีให้
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 22 }}>
          <svg width="18" height="18" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
              <linearGradient id="ev-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7FD4E8" />
                <stop offset="50%" stopColor="#3987E5" />
                <stop offset="100%" stopColor="#0C2A6B" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="44" fill="none" stroke="url(#ev-grad)" strokeWidth="1.5" opacity="0.5" />
            <path d="M30 15 L65 50 L30 85 L45 50 Z" fill="url(#ev-grad)" />
          </svg>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>พัฒนาโดย ENNERVERSE Co., Ltd.</span>
        </div>
      </div>
    </div>
  )
}
