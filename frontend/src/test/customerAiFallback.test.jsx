import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { CustomerAiAssistantPage } from '../components/customer/CustomerAiAssistantPage'
import {
  AI_FALLBACK_CATEGORIES,
  AI_FALLBACK_UNAVAILABLE_BANNER,
  CUSTOMER_AI_FALLBACK_QUESTIONS,
  FEATURED_AI_FALLBACK_QUESTIONS,
  findPredefinedQuestionMatch,
} from '../data/customerAiFallbackData'

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    api: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    },
  }
})

describe('Customer AI Assistant 30 Predefined Q&A and Offline Fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('defines all 30 unique questions across all 5 categories with non-empty grounded answers', () => {
    expect(AI_FALLBACK_CATEGORIES).toHaveLength(5)
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS).toHaveLength(30)
    expect(FEATURED_AI_FALLBACK_QUESTIONS).toHaveLength(6)

    const uniqueIds = new Set(CUSTOMER_AI_FALLBACK_QUESTIONS.map((q) => q.id))
    const uniqueQuestions = new Set(CUSTOMER_AI_FALLBACK_QUESTIONS.map((q) => q.question))
    expect(uniqueIds.size).toBe(30)
    expect(uniqueQuestions.size).toBe(30)

    const expectedCounts = {
      'Tickets and Support': 6,
      'Ticket Priority and Status': 6,
      'Communication and Agent Assistance': 6,
      'Account and Profile': 6,
      'Knowledge Base and Feedback': 6,
    }

    for (const [categoryName, expectedCount] of Object.entries(expectedCounts)) {
      const items = CUSTOMER_AI_FALLBACK_QUESTIONS.filter((q) => q.category === categoryName)
      expect(items).toHaveLength(expectedCount)
    }

    for (const item of CUSTOMER_AI_FALLBACK_QUESTIONS) {
      expect(item.answer.length).toBeGreaterThan(80)
      expect(findPredefinedQuestionMatch(item.question)?.id).toBe(item.id)
    }

    // Spot-check grounded route and label accuracy for updated answers
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 11).answer).toContain(
      'Conversation section'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 18).answer).toContain(
      '/customer/contact-support'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 19).answer).toContain(
      'Full Name'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 19).answer).toContain(
      'Phone Number'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 19).answer).toContain(
      'read-only'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 20).answer).toContain(
      '/reset-password/:token'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 21).answer).toContain(
      'Forgot password?'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 21).answer).toContain(
      'Send reset link'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 21).answer).toContain(
      'Update password'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 27).answer).toContain(
      'Smart Suggestions'
    )
    expect(CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 27).answer).toContain(
      'Open KB'
    )
  })

  it('initially displays 6 suggested questions in Real AI mode, expands all 30 with View All Questions, and filters across all 5 categories', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue({ data: { configured: true, model: 'gpt-4o-mini' } })

    render(<CustomerAiAssistantPage />)

    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
    const faqSection = screen.getByRole('region', { name: 'Predefined Help Questions' })
    expect(within(faqSection).getByText('Suggested Questions (6 of 30)')).toBeInTheDocument()
    expect(within(faqSection).getAllByRole('button', { name: /^Q\d+/ })).toHaveLength(6)

    // Switch through each of the 5 categories
    for (const cat of AI_FALLBACK_CATEGORIES) {
      await user.click(within(faqSection).getByRole('tab', { name: cat.name }))
      expect(within(faqSection).getByText(`${cat.name} (6)`)).toBeInTheDocument()
      expect(within(faqSection).getAllByRole('button', { name: /^Q\d+/ })).toHaveLength(6)
    }

    // View All Questions (30) shows all 30 questions across the 5 categories
    await user.click(within(faqSection).getByRole('button', { name: 'View All Questions (30)' }))
    expect(within(faqSection).getByText('All Help Questions (30)')).toBeInTheDocument()
    expect(within(faqSection).getAllByRole('button', { name: /^Q\d+/ })).toHaveLength(30)

    // Back to Suggestions collapses back to 6 cleanly
    await user.click(within(faqSection).getByRole('button', { name: 'Back to Suggestions (6)' }))
    expect(within(faqSection).getAllByRole('button', { name: /^Q\d+/ })).toHaveLength(6)
  })

  it('activates offline fallback mode automatically when backend is unavailable and maps every one of all 30 questions to its exact answer without calling /api/ai/chat', async () => {
    api.get.mockRejectedValueOnce(new Error('Network Error'))

    render(<CustomerAiAssistantPage />)

    expect(await screen.findByText(AI_FALLBACK_UNAVAILABLE_BANNER)).toBeInTheDocument()
    expect(screen.getByText('Offline Predefined Help Mode (AI Unavailable)')).toBeInTheDocument()

    const faqSection = screen.getByRole('region', { name: 'Predefined Help Questions' })
    expect(within(faqSection).getByText('All Help Questions (30)')).toBeInTheDocument()

    const conversation = screen.getByRole('region', { name: 'AI Support Conversation' })

    // Verify every single one of all 30 question-to-answer mappings interactively without backend connectivity
    const faqButtons = Array.from(faqSection.querySelectorAll('button.cp-ai-prompt-btn'))
    expect(faqButtons).toHaveLength(30)

    for (const item of CUSTOMER_AI_FALLBACK_QUESTIONS) {
      const btn = faqButtons.find((el) => el.textContent?.includes(item.question))
      expect(btn).toBeTruthy()
      fireEvent.click(btn)
      expect(conversation.textContent).toContain(item.answer)
      expect(conversation.textContent).toContain(
        'Predefined Help · Offline Fallback (Not AI-Generated)'
      )
    }

    // Must not call unavailable /api/ai/chat for predefined questions in offline fallback mode
    expect(api.post).not.toHaveBeenCalled()
  })

  it('transitions from Real AI Mode A to Fallback Mode B on timeout and supports single-flight Retry AI back to Real AI Mode', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue({ data: { configured: true, model: 'gpt-4o-mini' } })
    api.post
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })

    render(<CustomerAiAssistantPage />)

    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()

    // Selecting a suggested question in Mode A calls real /api/ai/chat; timeout triggers Mode B + delivers exact predefined answer
    await user.click(screen.getByRole('button', { name: /How can I change my password\?/i }))

    expect(await screen.findByText(AI_FALLBACK_UNAVAILABLE_BANNER)).toBeInTheDocument()
    const passwordItem = CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 20)
    expect(screen.getByText(passwordItem.answer)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)

    // Subsequent predefined question clicks stay completely local without hitting /api/ai/chat again
    await user.click(screen.getByRole('button', { name: /What is the Knowledge Base\?/i }))
    const kbItem = CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 25)
    expect(screen.getByText(kbItem.answer)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)

    // Custom typed query in offline mode uses local keyword match cleanly without hitting /api/ai/chat
    const input = screen.getByLabelText(/Search offline predefined answers/i)
    fireEvent.change(input, { target: { value: 'How can I sign out securely?' } })
    await user.click(screen.getByRole('button', { name: 'Find Answer Offline' }))
    const logoutItem = CUSTOMER_AI_FALLBACK_QUESTIONS.find((q) => q.number === 24)
    expect(screen.getByText(logoutItem.answer)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)

    // Test Retry AI single-flight lock + recovery back to Real AI Mode
    let resolveProbe
    api.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveProbe = resolve
        })
    )

    const retryBtns = screen.getAllByRole('button', { name: 'Retry AI' })
    await user.click(retryBtns[0])
    const retryingBtns = await screen.findAllByRole('button', { name: 'Retrying AI...' })
    expect(retryingBtns[0]).toBeDisabled()
    expect(api.post).toHaveBeenCalledTimes(2)

    resolveProbe({ data: { response: 'AI backend connected.' } })
    expect(await screen.findByText('Reconnected to ResolveDesk AI! Real AI mode is active again.')).toBeInTheDocument()
    expect(screen.getByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
  })

  it('does not falsely activate offline fallback mode on HTTP 403 permission denial', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue({ data: { configured: true, model: 'gpt-4o-mini' } })
    api.post.mockRejectedValueOnce({
      response: { status: 403, data: { message: 'Access denied' } },
    })

    render(<CustomerAiAssistantPage />)

    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
    const input = screen.getByLabelText('Ask a support question')
    fireEvent.change(input, { target: { value: 'Check restricted action' } })
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(
      await screen.findByText(
        'You do not have permission to access this AI action. Please verify your customer account access.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(AI_FALLBACK_UNAVAILABLE_BANNER)).not.toBeInTheDocument()
    expect(screen.getByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
  })

  it('keeps fallback mode when Retry AI receives an empty response and activates fallback on quota error message', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue({ data: { configured: true, model: 'gpt-4o-mini' } })
    api.post
      .mockRejectedValueOnce({
        response: {
          status: 500,
          data: { message: 'You exceeded your current quota, please check billing.' },
        },
      })
      .mockResolvedValueOnce({ data: { response: '   ' } })

    render(<CustomerAiAssistantPage />)

    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
    const input = screen.getByLabelText('Ask a support question')
    fireEvent.change(input, { target: { value: 'Unmatched quota probe XYZ-444' } })
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText(AI_FALLBACK_UNAVAILABLE_BANNER)).toBeInTheDocument()
    expect(screen.getByText(/quota or rate limit was reached/i)).toBeInTheDocument()

    // Empty probe reply must NOT falsely switch back to Real AI mode
    const retryBtns = screen.getAllByRole('button', { name: 'Retry AI' })
    await user.click(retryBtns[0])

    expect(
      await screen.findByText(
        'AI service is still unavailable (offline or quota limit reached). Remaining in predefined help fallback mode.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText('Offline Predefined Help Mode (AI Unavailable)')).toBeInTheDocument()
  })
})
