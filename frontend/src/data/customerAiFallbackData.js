export const AI_FALLBACK_UNAVAILABLE_BANNER =
  'AI Assistant is temporarily unavailable. You can still use our predefined help questions and answers.'

export const AI_FALLBACK_CATEGORIES = [
  {
    id: 'tickets-support',
    name: 'Tickets and Support',
  },
  {
    id: 'priority-status',
    name: 'Ticket Priority and Status',
  },
  {
    id: 'communication-agents',
    name: 'Communication and Agent Assistance',
  },
  {
    id: 'account-profile',
    name: 'Account and Profile',
  },
  {
    id: 'knowledge-feedback',
    name: 'Knowledge Base and Feedback',
  },
]

export const CUSTOMER_AI_FALLBACK_QUESTIONS = [
  // Category 1: Tickets and Support (1-6)
  {
    id: 'q1',
    number: 1,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: true,
    question: 'How do I create a new support ticket?',
    answer:
      'Click Create Ticket in the left sidebar (or click Create New Ticket from your Dashboard or My Tickets page) to open /customer/create. Enter a clear Subject (3 to 200 characters) and a detailed Description (5 to 5,000 characters), choose a Category and Priority level (Low, Medium, High, Critical, or Urgent), and click Submit Ticket. Once submitted, ResolveDesk creates your ticket in Open status and opens its Ticket Details page automatically.',
    keywords: ['create', 'new', 'ticket', 'submit', 'open request', 'support request'],
  },
  {
    id: 'q2',
    number: 2,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: true,
    question: 'How can I check the status of my ticket?',
    answer:
      'Open My Tickets from the left sidebar (/customer/tickets) or check the My Requests card on your Dashboard (/customer). Each ticket displays a colored status badge (Open, In Progress, Resolved, or Closed). For full progress details, click View Details on any ticket to open /customer/tickets/:ticketId and review its Ticket Overview card and Ticket Progress timeline.',
    keywords: ['check', 'status', 'track', 'progress', 'badge', 'ticket status'],
  },
  {
    id: 'q3',
    number: 3,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: false,
    question: 'How do I view all my submitted tickets?',
    answer:
      'Click My Tickets in the left navigation bar to go to /customer/tickets. You will see the complete list of tickets submitted under your customer account (private to you). Above the table, you can search by ticket ID or subject, filter by Status, Priority, Category, or Date range, sort columns, and move through pages with the Previous and Next controls.',
    keywords: ['view', 'all tickets', 'my tickets', 'list', 'submitted', 'history'],
  },
  {
    id: 'q4',
    number: 4,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: false,
    question: 'How can I update my ticket description?',
    answer:
      'ResolveDesk does not currently allow editing a ticket’s original description text after submission. To update or correct details on an existing ticket, go to My Tickets (/customer/tickets), click View Details on that ticket, scroll down to Conversation -> Reply to Ticket, and send a Public Reply containing the corrected information so your assigned agent sees it.',
    keywords: ['update', 'edit', 'description', 'modify ticket', 'change details'],
  },
  {
    id: 'q5',
    number: 5,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: false,
    question: 'How do I reopen a closed ticket?',
    answer:
      'Navigate to My Tickets (/customer/tickets), find the closed or resolved ticket (you can filter by Status: Closed or Resolved), and click View Details to open /customer/tickets/:ticketId. Near the top right of the page header, click the Reopen Ticket button. This moves the ticket back into Open status so an agent can review your follow-up.',
    keywords: ['reopen', 'closed ticket', 'resolved ticket', 're-open'],
  },
  {
    id: 'q6',
    number: 6,
    categoryId: 'tickets-support',
    category: 'Tickets and Support',
    featured: false,
    question: 'What should I do if my ticket is taking too long to resolve?',
    answer:
      'Open the ticket from My Tickets -> View Details (/customer/tickets/:ticketId) and inspect the Assigned Agent and Last Updated fields inside Ticket Overview. Scroll to Reply to Ticket and send a polite public follow-up summarizing any new impact or urgent deadlines. Because customers cannot alter ticket priority directly after creation, explain any increased urgency clearly in your reply while also checking Knowledge Base guides (/customer/kb) for workarounds.',
    keywords: ['taking too long', 'delay', 'slow', 'waiting', 'follow up', 'overdue'],
  },

  // Category 2: Ticket Priority and Status (7-12)
  {
    id: 'q7',
    number: 7,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: true,
    question: 'What is the difference between Low, Medium, High and Critical priority?',
    answer:
      'When submitting a ticket on Create Ticket (/customer/create), priority indicates urgency and business impact: Low is for general questions or minor issues with no workflow disruption; Medium covers standard single-workflow issues where a workaround exists; High is for broken major features or billing issues needing prompt attention; and Critical is reserved for severe blockers that prevent essential work with no practical workaround.',
    keywords: ['low', 'medium', 'high', 'critical', 'priority difference', 'levels'],
  },
  {
    id: 'q8',
    number: 8,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: false,
    question: 'When should I select Urgent priority?',
    answer:
      'Select Urgent priority on Create Ticket (/customer/create) for time-sensitive emergencies or active outages that require immediate intervention—such as complete account lockout blocking urgent operations, repeated live payment errors, or widespread feature outages. Using Urgent strictly for real emergencies helps the support team respond fastest to critical incidents.',
    keywords: ['urgent', 'emergency', 'outage', 'when to select', 'immediate'],
  },
  {
    id: 'q9',
    number: 9,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: false,
    question: 'What does Open status mean?',
    answer:
      'Open status means your ticket has been successfully recorded in ResolveDesk and is waiting in the support queue for an agent to claim and investigate it. Every newly created or reopened ticket starts in Open status, and you can already open its details page (/customer/tickets/:ticketId) to add extra context via a Public Reply.',
    keywords: ['open', 'open status', 'newly created', 'queue'],
  },
  {
    id: 'q10',
    number: 10,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: false,
    question: 'What does In Progress status mean?',
    answer:
      'In Progress status means a support agent has claimed or been assigned to your ticket and is actively investigating your issue or working on a fix. You can view the assigned agent’s name on your Ticket Details page (/customer/tickets/:ticketId), track public messages in the Conversation section, and reply whenever more details are needed.',
    keywords: ['in progress', 'assigned', 'working', 'agent claimed'],
  },
  {
    id: 'q11',
    number: 11,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: false,
    question: 'What does Pending status mean?',
    answer:
      'ResolveDesk does not currently use a separate Pending status in its ticket workflow. Tickets use four states: Open (waiting for review), In Progress (actively handled by an agent), Resolved (solution provided), and Closed (finished). When an agent asks a question and waits for your reply, your ticket stays in Open or In Progress—check Notifications (/customer/notifications) or the ticket Conversation section to answer.',
    keywords: ['pending', 'waiting on customer', 'status mean', 'statuses'],
  },
  {
    id: 'q12',
    number: 12,
    categoryId: 'priority-status',
    category: 'Ticket Priority and Status',
    featured: false,
    question: 'What happens when my ticket is marked Resolved?',
    answer:
      'When an agent marks a ticket Resolved, ResolveDesk records the resolution time, creates a notification in Notifications (/customer/notifications), and unlocks customer review actions on /customer/tickets/:ticketId. From there, you can submit a 1–5 star rating and comment under Feedback & Rating, click Close Ticket (and confirm in the dialog) if everything is working, or click Reopen Ticket if the issue returns.',
    keywords: ['resolved', 'marked resolved', 'after resolved', 'close', 'reopen'],
  },

  // Category 3: Communication and Agent Assistance (13-18)
  {
    id: 'q13',
    number: 13,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: true,
    question: 'How can I reply to an agent?',
    answer:
      'Open My Tickets (/customer/tickets), click View Details on your ticket (/customer/tickets/:ticketId), and scroll to the Reply to Ticket box at the bottom of the Conversation card. Type your message (up to 3,000 characters) and click Send Reply. Your public reply appears immediately in the ticket conversation for your assigned agent.',
    keywords: ['reply', 'respond', 'agent', 'message', 'comment', 'send reply'],
  },
  {
    id: 'q14',
    number: 14,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: false,
    question: 'How do I provide additional information about my issue?',
    answer:
      'ResolveDesk does not currently support editing a submitted description or uploading file attachments on tickets. Instead, open My Tickets -> View Details (/customer/tickets/:ticketId) and use Reply to Ticket to post extra details, exact error messages, browser steps, or affected dates as a public reply.',
    keywords: ['additional information', 'more details', 'attachments', 'extra info', 'error message'],
  },
  {
    id: 'q15',
    number: 15,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: false,
    question: 'How can I know whether an agent has replied?',
    answer:
      'Check the Notification Bell icon in the top bar (which displays your unread count badge) or click Notifications in the sidebar (/customer/notifications) to inspect Agent Replied events linked directly to your ticket. You can also check Recent Activity on your Dashboard (/customer) or open /customer/tickets/:ticketId to view the Conversation thread. Note that notifications refresh on navigation or page refresh rather than live browser push alerts.',
    keywords: ['know', 'agent replied', 'notification bell', 'updates', 'alerts'],
  },
  {
    id: 'q16',
    number: 16,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: false,
    question: "What should I do if I do not understand the agent's response?",
    answer:
      'Stay in the same ticket on /customer/tickets/:ticketId and post a Public Reply using the Reply to Ticket composer asking for clarification. Mention the exact step or term that was unclear and describe what you see on your screen. Replying in the existing ticket keeps your full history together so your agent can clarify without starting over.',
    keywords: ['understand', 'clarify', 'unclear', 'confused', 'agent response'],
  },
  {
    id: 'q17',
    number: 17,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: false,
    question: 'Can I request additional help for an unresolved issue?',
    answer:
      'Yes. If your ticket is still Open or In Progress, open /customer/tickets/:ticketId and add a Public Reply detailing what did not work yet. If the ticket was already marked Resolved or Closed, click Reopen Ticket in the Ticket Details header to move it back to Open status, then submit your follow-up message.',
    keywords: ['additional help', 'unresolved', 'still broken', 'continue', 'reopen'],
  },
  {
    id: 'q18',
    number: 18,
    categoryId: 'communication-agents',
    category: 'Communication and Agent Assistance',
    featured: false,
    question: 'How can I contact the support team?',
    answer:
      'Click Contact Support at the bottom of the left sidebar to open /customer/contact-support, where you can view portal support details, check your personal ticket counts, browse published Knowledge Base articles, and click Create Support Ticket (/customer/create). You can also reply inside any existing ticket on My Tickets (/customer/tickets), or use AI Assistant (/customer/ai-assistant) for quick help topics. (Real-time phone, live agent chat, and direct support email are not currently configured in this portal.)',
    keywords: ['contact', 'support team', 'reach support', 'talk to agent', 'contact support'],
  },

  // Category 4: Account and Profile (19-24)
  {
    id: 'q19',
    number: 19,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: false,
    question: 'How do I update my profile information?',
    answer:
      'Click My Profile in the left sidebar (or open your top-right avatar menu -> My Profile) to view /customer/profile. Click Edit Profile to update your Full Name (2 to 100 characters) and optional Phone Number (5 to 25 characters), then click Save Changes. Your registered Email Address remains read-only (submit a ticket on /customer/create to request an email change), and profile photo uploads are not currently supported.',
    keywords: ['update profile', 'profile information', 'edit name', 'account overview'],
  },
  {
    id: 'q20',
    number: 20,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: true,
    question: 'How can I change my password?',
    answer:
      'Go to My Profile (/customer/profile) and click Change Password under Password & Security, open Settings (/customer/settings) and click Change Password under Security, or click your top-right avatar dropdown and select Change Password. All three open /forgot-password, where ResolveDesk uses the verified email recovery workflow to email you a single-use reset link (/reset-password/:token) to choose a new password securely.',
    keywords: ['change password', 'reset password', 'security', 'new password'],
  },
  {
    id: 'q21',
    number: 21,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: false,
    question: 'What should I do if I forget my password?',
    answer:
      'On the Sign In page (/login), click Forgot password? to open /forgot-password. Type your registered email address and click Send reset link. Open the reset link sent to your email inbox to access /reset-password/:token, enter a new password (minimum 8 characters), and click Update password, then return to /login to sign in.',
    keywords: ['forgot password', 'locked out', 'cannot sign in', 'recover password'],
  },
  {
    id: 'q22',
    number: 22,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: false,
    question: 'How can I update my registered email address?',
    answer:
      'ResolveDesk currently treats your registered email address as a read-only sign-in identifier and does not provide a self-service email update form in My Profile or Settings. To request an email change, sign in to your account and submit a request on Create Ticket (/customer/create) stating both your current and desired email addresses.',
    keywords: ['email address', 'change email', 'update email', 'registered email'],
  },
  {
    id: 'q23',
    number: 23,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: false,
    question: 'How do I manage my account settings?',
    answer:
      'Click Settings in the left sidebar or your top-right account menu to open /customer/settings. It organizes Account Preferences (link to My Profile), Notification Preferences (live counts and link to Notification Center at /customer/notifications), Security (link to Change Password), Privacy and Account (link to Contact Support / Create Ticket), and Session (Sign Out). Email/push notification opt-outs, custom UI themes, and self-service account deletion are not configurable yet.',
    keywords: ['settings', 'account settings', 'preferences', 'notification settings'],
  },
  {
    id: 'q24',
    number: 24,
    categoryId: 'account-profile',
    category: 'Account and Profile',
    featured: false,
    question: 'How can I securely log out of my account?',
    answer:
      'Click Sign Out at the bottom of the left sidebar, click your initials/avatar dropdown in the top-right header bar and choose Sign Out, or click Sign Out inside the Session card on Settings (/customer/settings). Logging out removes your JWT authentication token from this browser session and returns you safely to the /login screen.',
    keywords: ['log out', 'sign out', 'logout', 'end session', 'jwt'],
  },

  // Category 5: Knowledge Base and Feedback (25-30)
  {
    id: 'q25',
    number: 25,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: false,
    question: 'What is the Knowledge Base?',
    answer:
      'The Knowledge Base (/customer/kb) is ResolveDesk’s library of published self-service articles, troubleshooting steps, and product guides maintained by ResolveDesk administrators. Checking the Knowledge Base lets you solve common questions anytime—even without opening a ticket—and only published customer-safe guides appear there.',
    keywords: ['knowledge base', 'what is kb', 'articles', 'self service', 'guides'],
  },
  {
    id: 'q26',
    number: 26,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: true,
    question: 'How can I search for solutions to common problems?',
    answer:
      'Click Knowledge Base in the left sidebar (/customer/kb) and use the Search articles input or category filter chips to browse published guides. From anywhere inside the Customer Portal, you can also press Ctrl + K (or Cmd + K on Mac) or click the top search bar to search both your tickets and matching Knowledge Base articles quickly.',
    keywords: ['search', 'solutions', 'common problems', 'ctrl k', 'find answers'],
  },
  {
    id: 'q27',
    number: 27,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: false,
    question: 'How do I find articles related to my issue?',
    answer:
      'Visit Knowledge Base (/customer/kb) to filter by topic category and keywords and open any article at /customer/kb/:articleId. On this AI Assistant page (/customer/ai-assistant), sending a message or running Ticket Draft Triage also populates Suggested Knowledge Base with clickable links directly to /customer/kb/:articleId. While drafting a ticket on Create Ticket (/customer/create), clicking AI Suggest & Help displays related article previews under Smart Suggestions along with an Open KB link to browse the full Knowledge Base.',
    keywords: ['related articles', 'find articles', 'suggestions', 'kb suggest'],
  },
  {
    id: 'q28',
    number: 28,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: false,
    question: 'How can I submit feedback after my ticket is resolved?',
    answer:
      'Open My Tickets (/customer/tickets) and click View Details on a ticket with status Resolved or Closed (/customer/tickets/:ticketId). On the right side, locate the Feedback & Rating card, select your rating from 1 to 5 stars, add an optional comment, and click Submit Feedback. Ticket feedback can be submitted once per resolved or closed ticket. (Yes/No voting inside Knowledge Base articles is not currently enabled.)',
    keywords: ['submit feedback', 'ticket resolved', 'feedback card', 'review'],
  },
  {
    id: 'q29',
    number: 29,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: false,
    question: 'How can I rate the support I received?',
    answer:
      'Once a ticket reaches Resolved or Closed status, navigate to /customer/tickets/:ticketId and open the Feedback & Rating panel. Click 1 to 5 stars to score your support experience, optionally write a brief note describing what helped or could improve, and submit your rating. Submitted ratings contribute to the Customer Satisfaction card on your Dashboard and cannot be submitted twice for the same ticket.',
    keywords: ['rate', 'rating', 'stars', 'csat', 'satisfaction'],
  },
  {
    id: 'q30',
    number: 30,
    categoryId: 'knowledge-feedback',
    category: 'Knowledge Base and Feedback',
    featured: false,
    question: 'What should I do if the suggested solution does not work?',
    answer:
      'Double-check every prerequisite in the Knowledge Base article (/customer/kb) first. If the problem continues, open Create Ticket (/customer/create) to report the issue with the steps you tried and the exact error message. If you already had a ticket that was marked Resolved or Closed, open its details page (/customer/tickets/:ticketId), click Reopen Ticket, and send a Public Reply explaining that the issue persists.',
    keywords: ['does not work', 'still failing', 'workaround failed', 'next step'],
  },
]

export const FEATURED_AI_FALLBACK_QUESTIONS = CUSTOMER_AI_FALLBACK_QUESTIONS.filter(
  (item) => item.featured
)

/**
 * Find a matching predefined FAQ entry for exact question clicks or keyword-matched offline search.
 */
export function findPredefinedQuestionMatch(rawQuery) {
  const clean = String(rawQuery || '').trim().toLowerCase()
  if (!clean) return null

  const exact = CUSTOMER_AI_FALLBACK_QUESTIONS.find(
    (item) => item.question.toLowerCase() === clean
  )
  if (exact) return exact

  const normalizedWords = clean
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)

  if (normalizedWords.length === 0) return null

  let bestItem = null
  let bestScore = 0

  for (const item of CUSTOMER_AI_FALLBACK_QUESTIONS) {
    let score = 0
    const questionLower = item.question.toLowerCase()
    const keywords = item.keywords || []

    for (const kw of keywords) {
      if (clean.includes(kw.toLowerCase())) {
        score += 4
      }
    }
    for (const word of normalizedWords) {
      if (questionLower.includes(word)) {
        score += 2
      } else if (keywords.some((kw) => kw.toLowerCase().includes(word))) {
        score += 1
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestItem = item
    }
  }

  return bestScore >= 4 ? bestItem : null
}
