import { useEffect, useState } from 'react'

export function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('planivo-theme') === 'dark')

  useEffect(() => {
    document.body.setAttribute('data-theme', dark ? 'dark' : 'light')
    localStorage.setItem('planivo-theme', dark ? 'dark' : 'light')
  }, [dark])

  return [dark, setDark]
}

// ปุ่มสลับธีมแบบ inline ใช้วางในแถบ topbar เพื่อไม่ให้ไปทับปุ่มอื่นที่มุมขวาบน
export default function ThemeToggle() {
  const [dark, setDark] = useTheme()

  return (
    <button
      onClick={() => setDark(d => !d)}
      style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}
      aria-label="สลับธีมสว่าง/มืด"
    >
      <span>{dark ? '🌙' : '☀️'}</span>
      <span>{dark ? 'โหมดมืด' : 'โหมดสว่าง'}</span>
    </button>
  )
}
