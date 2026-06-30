import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'

export default function AiAssistant({ tasks = [], projectName = '' }) {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function askClaude() {
    if (!question.trim() || loading) return
    setLoading(true)
    setAnswer('')
    setError('')

    const projectData = {
      projectName,
      totalTasks: tasks.length,
      tasks: tasks.map(t => ({
        name: t.name,
        weight: t.weight,
        percentComplete: t.percent_complete,
        planStart: t.plan_start,
        planDuration: t.plan_duration,
        actualStart: t.actual_start,
        assignee: t.assignee,
      })),
    }

    const { data, error: fnError } = await supabase.functions.invoke('ask-claude', {
      body: { prompt: question, projectData },
    })

    setLoading(false)

    if (fnError) {
      setError('เกิดข้อผิดพลาด: ' + fnError.message)
    } else {
      setAnswer(data.answer)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) askClaude()
  }

  return (
    <div
      style={{
        padding: '16px',
        border: '1px solid var(--border)',
        borderRadius: '10px',
        background: 'var(--surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '18px' }}>🤖</span>
        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>AI วิเคราะห์โปรเจกต์</h4>
      </div>

      <textarea
        placeholder={`ถามเกี่ยวกับโปรเจกต์ "${projectName}" เช่น:\n- งานไหนล่าช้ากว่าแผน?\n- ความคืบหน้าโดยรวมเป็นยังไง?\n- งานไหนควรเร่งก่อน?`}
        value={question}
        onChange={e => setQuestion(e.target.value)}
        onKeyDown={handleKeyDown}
        rows={3}
        style={{ resize: 'vertical', fontSize: '13px' }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          onClick={askClaude}
          disabled={loading || !question.trim()}
          className="primary"
          style={{ fontSize: '13px' }}
        >
          {loading ? 'กำลังวิเคราะห์...' : 'ถาม Claude'}
        </button>
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>หรือกด ⌘ Enter</span>
      </div>

      {error && <p className="error-text">{error}</p>}

      {answer && (
        <div
          style={{
            padding: '12px 14px',
            background: 'var(--surface-2)',
            borderRadius: '8px',
            fontSize: '13px',
            lineHeight: '1.7',
            whiteSpace: 'pre-wrap',
            borderLeft: '3px solid var(--primary)',
          }}
        >
          {answer}
        </div>
      )}
    </div>
  )
}
