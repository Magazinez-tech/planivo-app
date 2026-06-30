import { useState } from 'react'
import { AuthProvider, useAuth } from './lib/AuthContext'
import LoginPage from './pages/LoginPage'
import ProjectListPage from './pages/ProjectListPage'
import GanttPage from './pages/GanttPage'

function AppRoutes() {
  const { user, loading } = useAuth()
  const [view, setView] = useState({ name: 'list' }) // { name: 'list' } | { name: 'gantt', projectId, mode }

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>กำลังตรวจสอบสถานะผู้ใช้...</div>
  }

  if (!user) {
    return <LoginPage />
  }

  if (view.name === 'gantt') {
    return (
      <GanttPage
        projectId={view.projectId}
        mode={view.mode}
        onBack={() => setView({ name: 'list' })}
      />
    )
  }

  return (
    <ProjectListPage
      onOpenProject={(projectId, mode) => setView({ name: 'gantt', projectId, mode })}
    />
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
