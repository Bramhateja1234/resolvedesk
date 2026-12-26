import { expect, test } from '@playwright/test'

const API_URL = process.env.E2E_API_URL || 'http://localhost:8080/api'
const BOOTSTRAP_TOKEN =
  process.env.E2E_BOOTSTRAP_TOKEN || 'e2e-bootstrap-token-at-least-32-chars'

test.describe('End-to-End Support Workflow (Full Stack)', () => {
  test('customer registration, ticket lifecycle, agent claim/reply/internal note, feedback, and admin management', async ({
    browser,
    request,
  }) => {
    const unique = Date.now()
    const adminEmail = `admin.e2e.${unique}@test.local`
    const agentEmail = `agent.e2e.${unique}@test.local`
    const customerEmail = `customer.e2e.${unique}@test.local`
    const password = 'Password123!'

    // 1. Ensure an admin token (bootstrap if fresh DB, otherwise login with E2E_ADMIN_EMAIL/PASSWORD)
    let adminToken
    const statusRes = await request.get(`${API_URL}/bootstrap/status`)
    expect(statusRes.ok()).toBeTruthy()
    const statusBody = await statusRes.json()

    if (statusBody.bootstrapAvailable) {
      const bootRes = await request.post(`${API_URL}/bootstrap/admin`, {
        headers: { 'X-Bootstrap-Token': BOOTSTRAP_TOKEN },
        data: { name: 'E2E Admin', email: adminEmail, password },
      })
      expect(bootRes.ok()).toBeTruthy()
      adminToken = (await bootRes.json()).token
    } else {
      const loginRes = await request.post(`${API_URL}/users/login`, {
        data: {
          email: process.env.E2E_ADMIN_EMAIL || adminEmail,
          password: process.env.E2E_ADMIN_PASSWORD || password,
        },
      })
      expect(loginRes.ok()).toBeTruthy()
      adminToken = (await loginRes.json()).token
    }

    // 2. Admin creates category & promotes an agent account via API setup
    const categoryName = `Billing-${unique}`
    await request.post(`${API_URL}/categories`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { categoryName, description: 'E2E Billing Category' },
    })

    const agentReg = await request.post(`${API_URL}/users/register`, {
      data: { name: 'E2E Agent', email: agentEmail, password },
    })
    expect(agentReg.ok()).toBeTruthy()
    const agentUser = await agentReg.json()

    await request.put(`${API_URL}/users/${agentUser.userId}/role`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { role: 'AGENT' },
    })

    // 3. Customer registers in browser UI and creates a ticket
    const custContext = await browser.newContext()
    const custPage = await custContext.newPage()
    await custPage.goto('/register')
    await custPage.getByLabel('Full Name').fill('E2E Customer')
    await custPage.getByLabel('Email Address').fill(customerEmail)
    await custPage.getByRole('textbox', { name: 'Password', exact: true }).fill(password)
    await custPage.getByRole('textbox', { name: 'Confirm Password', exact: true }).fill(password)
    await custPage.getByRole('checkbox', { name: /terms/i }).check()
    await custPage.getByRole('button', { name: 'Create Account' }).click()

    await expect(custPage).toHaveURL(/\/customer/)
    await expect(custPage.getByText('Good morning, E2E Customer!')).toBeVisible()

    // Customer cannot access /admin or /agent
    await custPage.goto('/admin')
    await expect(custPage).toHaveURL(/\/unauthorized/)
    await custPage.goto('/agent')
    await expect(custPage).toHaveURL(/\/unauthorized/)
    await custPage.goto('/customer')

    const ticketSubject = `E2E Invoice Issue ${unique}`
    await custPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'Create Ticket', exact: true }).click()
    await custPage.locator('#cust-ticket-subject').fill(ticketSubject)
    await custPage.locator('#cust-ticket-desc').fill('Duplicate invoice charge on order')
    await custPage.locator('#cust-ticket-category').selectOption({ label: categoryName })
    await custPage.getByRole('button', { name: 'Submit Ticket', exact: true }).click()
    await expect(custPage).toHaveURL(/\/customer\/tickets\/\d+/)
    await custPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'My Tickets', exact: true }).click()
    await expect(custPage.getByText(ticketSubject).first()).toBeVisible()

    // 4. Agent logs in, claims ticket, posts internal note + public reply, and resolves
    const agentContext = await browser.newContext()
    const agentPage = await agentContext.newPage()
    await agentPage.goto('/login')
    await agentPage.getByLabel('Email Address').fill(agentEmail)
    await agentPage.getByRole('textbox', { name: 'Password', exact: true }).fill(password)
    await agentPage.getByRole('button', { name: 'Sign In' }).click()
    await expect(agentPage).toHaveURL(/\/agent/)

    await agentPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'Unassigned Queue', exact: true }).click()
    const queueRow = agentPage.locator('tr', { hasText: ticketSubject })
    await expect(queueRow).toBeVisible()
    await queueRow.getByRole('button', { name: 'Claim', exact: true }).click()

    await agentPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'Assigned Queue', exact: true }).click()
    const assignedRow = agentPage.locator('tr', { hasText: ticketSubject })
    await assignedRow.getByRole('button', { name: /open & ai assist/i }).click()

    const internalSecretNote = `Staff internal note ${unique}`
    const publicReply = `Refund processed for ${unique}`

    await agentPage.getByLabel('Reply visibility').selectOption('INTERNAL')
    await agentPage.getByPlaceholder('Write a private staff note...').fill(internalSecretNote)
    await agentPage.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(agentPage.getByText(internalSecretNote)).toBeVisible()

    await agentPage.getByLabel('Reply visibility').selectOption('PUBLIC')
    await agentPage.getByPlaceholder('Write a reply...').fill(publicReply)
    await agentPage.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(agentPage.getByText(publicReply)).toBeVisible()

    await agentPage.locator('.staff-controls select').first().selectOption('RESOLVED')
    await expect(agentPage.getByText(/status updated to resolved/i).first()).toBeVisible()

    // 5. Customer refreshes, verifies public reply is visible, internal note is hidden, and submits feedback
    await custPage.reload()
    await custPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'My Tickets', exact: true }).click()
    const custTicketRow = custPage.locator('.cp-mt-table tbody tr', { hasText: ticketSubject })
    await custTicketRow.getByRole('button', { name: 'View Details' }).click()

    await expect(custPage.getByText(publicReply)).toBeVisible()
    await expect(custPage.getByText(internalSecretNote)).toHaveCount(0)

    await custPage.getByRole('button', { name: '5 stars' }).click()
    await custPage.getByPlaceholder('Optional feedback comment...').fill('Great fast support')
    await custPage.getByRole('button', { name: 'Submit Feedback' }).click()
    await expect(custPage.getByText(/customer rating:/i)).toBeVisible()

    // 6. Admin views and manages tickets in Admin Portal
    const adminContext = await browser.newContext()
    const adminPage = await adminContext.newPage()
    await adminPage.goto('/login')
    await adminPage.getByLabel('Email Address').fill(process.env.E2E_ADMIN_EMAIL || adminEmail)
    await adminPage.getByRole('textbox', { name: 'Password', exact: true }).fill(process.env.E2E_ADMIN_PASSWORD || password)
    await adminPage.getByRole('button', { name: 'Sign In' }).click()
    await expect(adminPage).toHaveURL(/\/admin/)
    await adminPage.locator('nav[aria-label$="navigation"]').getByRole('button', { name: 'All Tickets', exact: true }).click()
    await expect(adminPage.getByText(ticketSubject).first()).toBeVisible()

    await custContext.close()
    await agentContext.close()
    await adminContext.close()
  })
})
