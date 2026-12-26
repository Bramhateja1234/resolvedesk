import { useState } from 'react'
import { api, getApiError } from '../api/client'
import { Button } from './ui/Button'
import { Badge } from './ui/Feedback'
import { Input } from './ui/FormControls'
import { IconSend, IconSparkles } from './ui/Icons'
import { Card, CardHeader } from './ui/Surface'

export function AiAssistantPanel() {
  const [chat, setChat] = useState([])
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  async function sendChat(event) {
    event.preventDefault()
    const text = message.trim()
    if (!text || sending) return
    setChat((current) => [...current, { role: 'user', text }])
    setMessage('')
    setSending(true)
    try {
      const { data } = await api.post('/ai/chat', { message: text })
      setChat((current) => [...current, { role: 'assistant', text: data.response }])
    } catch (err) {
      setChat((current) => [
        ...current,
        { role: 'assistant', text: getApiError(err, 'AI assistant is unavailable') },
      ])
    } finally {
      setSending(false)
    }
  }

  return (
    <Card className="ai-chat-card">
      <CardHeader
        title="AI Assistant"
        subtitle="Ask support troubleshooting or ticket triage questions"
        actions={
          <Badge tone="success" dot>
            Online
          </Badge>
        }
      />

      <div className="ai-chat-messages">
        {chat.length === 0 ? (
          <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 260, display: 'grid', gap: 8 }}>
            <div className="ui-state-icon" style={{ margin: '0 auto' }}>
              <IconSparkles size={18} />
            </div>
            <strong style={{ color: 'var(--color-navy)', fontSize: 'var(--text-sm)' }}>
              Support Copilot Ready
            </strong>
            <p className="ui-field-helper" style={{ margin: 0 }}>
              Ask about a ticket or support issue.
            </p>
          </div>
        ) : (
          chat.map((item, index) => (
            <div key={index} className={`ai-chat-bubble ai-chat-bubble--${item.role}`}>
              {item.text}
            </div>
          ))
        )}
      </div>

      <form className="ai-chat-form" onSubmit={sendChat}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Input
            size="sm"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type a message..."
            aria-label="Message to AI Assistant"
          />
        </div>
        <Button type="submit" variant="primary" size="sm" loading={sending}>
          <IconSend size={13} />
          {sending ? '...' : 'Send'}
        </Button>
      </form>
    </Card>
  )
}
