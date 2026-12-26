import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PublicFooter, PublicHeader } from '../components/public/PublicChrome'
import { PublicGrowthChart, PublicHeroArt } from '../components/public/PublicHeroArt'
import {
  IconArrowRight,
  IconBell,
  IconBook,
  IconChart,
  IconCheck,
  IconHeadset,
  IconMail,
  IconShield,
  IconSparkles,
  IconTicket,
  IconUsers,
} from '../components/ui/Icons'
import '../styles/public-pages.css'

const ROLE_CARDS = [
  {
    role: 'CUSTOMER',
    title: 'Customer',
    tone: 'is-blue',
    icon: <IconUsers size={26} />,
    points: ['Create support tickets.', 'Track requests.', 'Browse knowledge-base articles.'],
  },
  {
    role: 'AGENT',
    title: 'Agent',
    tone: 'is-sky',
    icon: <IconHeadset size={26} />,
    points: ['Manage assigned tickets.', 'Claim unassigned tickets.', 'Communicate with customers.'],
  },
  {
    role: 'ADMIN',
    title: 'Admin',
    tone: 'is-indigo',
    icon: <IconShield size={26} />,
    points: ['Manage users and tickets.', 'Monitor platform activity.', 'Access analytics and reports.'],
  },
]

const FEATURES = [
  {
    title: 'Ticket Management',
    tone: 'is-blue',
    icon: <IconTicket size={21} />,
    description: 'Create, categorize, prioritize, track, and resolve requests across every workflow stage.',
  },
  {
    title: 'AI Assistant',
    tone: 'is-purple',
    icon: <IconSparkles size={21} />,
    description: 'Get instant answers to common questions, triage help, and suggested reply drafts.',
  },
  {
    title: 'Knowledge Base',
    tone: 'is-sky',
    icon: <IconBook size={21} />,
    description: 'Search published troubleshooting guides curated by administrators before raising a ticket.',
  },
  {
    title: 'Notifications',
    tone: 'is-amber',
    icon: <IconBell size={21} />,
    description: 'Stay informed about assignments, public replies, priority changes, and status updates.',
  },
  {
    title: 'Analytics and Reports',
    tone: 'is-green',
    icon: <IconChart size={21} />,
    description: 'Review workload trends, resolution times, status breakdowns, and operational exports.',
  },
  {
    title: 'Agent Assignment',
    tone: 'is-navy',
    icon: <IconUsers size={21} />,
    description: 'Assign, reassign, and claim unassigned tickets safely with full assignment history.',
  },
]

const WORKFLOW_STEPS = [
  {
    num: '1',
    title: 'Customer submits a support ticket',
    desc: 'Share the issue details, category, and priority from the Customer Portal.',
  },
  {
    num: '2',
    title: 'Ticket reaches an agent',
    desc: 'An agent claims it from the unassigned queue or receives an admin assignment.',
  },
  {
    num: '3',
    title: 'Agent investigates and responds',
    desc: 'Use internal notes, Knowledge Base guides, and public replies to resolve.',
  },
  {
    num: '4',
    title: 'Customer receives updates',
    desc: 'Notifications and the ticket timeline keep every update easy to follow.',
  },
  {
    num: '5',
    title: 'Ticket is resolved',
    desc: 'Close, reopen if needed, or rate the support experience from 1 to 5 stars.',
  },
]

const BENEFITS = [
  'Centralized support',
  'Organized ticket management',
  'Better communication',
  'Faster issue resolution',
  'Knowledge sharing',
  'Performance visibility',
]

const FAQS = [
  {
    question: 'How do I create a support ticket?',
    answer:
      'Register for a Customer account, sign in to the Customer Portal, and open Create Ticket to enter your subject, description, category, and priority.',
  },
  {
    question: 'How can I track my ticket?',
    answer:
      'Open My Tickets in the Customer Portal to filter, search, and check the real-time status and conversation history of every request you submitted.',
  },
  {
    question: 'Can I communicate with an agent?',
    answer:
      'Yes. Inside Ticket Details, you can post public replies and read responses from the assigned support agent while internal staff notes remain private.',
  },
  {
    question: 'How do agents access their workspace?',
    answer:
      'Agents sign in from the Login page after selecting the Agent workspace. Agent accounts are provisioned by platform administrators rather than public registration.',
  },
  {
    question: 'Who can create an Admin account?',
    answer:
      'Public registration creates Customer accounts only. Admin accounts are provisioned through authorized setup and existing administrative role management.',
  },
  {
    question: 'How can I reset my password?',
    answer:
      'Use the Forgot Password link on the Login page and enter your registered email address to receive password reset instructions.',
  },
]

export function HomePage() {
  const location = useLocation()

  useEffect(() => {
    if (!location.hash) return
    const targetId = location.hash.slice(1)
    const el = document.getElementById(targetId)
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }, [location.hash])

  return (
    <div className="public-site" id="home">
      <PublicHeader activeSection="home" />

      <main className="public-home" id="main-content" tabIndex="-1">
        {/* Hero Band */}
        <section className="public-home-hero-band" aria-labelledby="public-hero-heading">
          <div className="public-home-hero">
            <div className="public-home-hero-copy">
              <h1 id="public-hero-heading" className="public-home-title">
                Helping People.<br />
                Resolving Faster.
              </h1>
              <p className="public-home-lead">
                One platform for customers to get help, agents to resolve issues, and
                administrators to manage support operations.
              </p>
              <div className="public-home-cta-row">
                <Link className="public-btn public-btn--primary" to="/register">
                  Get Started
                </Link>
                <a className="public-btn public-btn--outline" href="#features">
                  Explore Features
                </a>
              </div>
            </div>

            <div className="public-home-hero-art">
              <PublicHeroArt />
            </div>
          </div>
        </section>

        {/* Three Role Overview Cards */}
        <section className="public-role-band" aria-label="ResolveDesk workspaces">
          <div className="public-container">
            <div className="public-role-grid">
              {ROLE_CARDS.map((card) => (
                <article className="public-role-card" key={card.role}>
                  <span className={`public-role-icon ${card.tone}`} aria-hidden="true">
                    {card.icon}
                  </span>
                  <h2>{card.title}</h2>
                  <ul className="public-role-list">
                    {card.points.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                  <Link
                    className="public-role-arrow"
                    to={`/login?role=${card.role}`}
                    aria-label={`Sign in to ${card.title} workspace`}
                  >
                    <IconArrowRight size={16} />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Features Section (6 Cards) */}
        <section className="public-section" id="features" aria-labelledby="features-heading">
          <div className="public-container">
            <div className="public-section-heading">
              <h2 id="features-heading">Powerful Features</h2>
              <p>Real tools powering every stage of Customer, Agent, and Admin support workflows.</p>
            </div>
            <div className="public-feature-grid">
              {FEATURES.map((feat) => (
                <article className="public-feature-card" key={feat.title}>
                  <span className={`public-feature-icon ${feat.tone}`} aria-hidden="true">
                    {feat.icon}
                  </span>
                  <div>
                    <h3>{feat.title}</h3>
                    <p>{feat.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works (5-Step Horizontal Workflow) */}
        <section
          className="public-section public-section--white"
          id="how-it-works"
          aria-labelledby="how-heading"
        >
          <div className="public-container">
            <div className="public-section-heading">
              <h2 id="how-heading">How It Works</h2>
              <p>A clear five-step support workflow from submission to resolution.</p>
            </div>
            <ol className="public-steps">
              {WORKFLOW_STEPS.map((step) => (
                <li className="public-step" key={step.num}>
                  <span className="public-step-num" aria-hidden="true">
                    {step.num}
                  </span>
                  <h3 className="public-step-title">{step.title}</h3>
                  <p className="public-step-desc">{step.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why ResolveDesk? */}
        <section className="public-why-band" aria-labelledby="why-heading">
          <div className="public-container">
            <div className="public-why-inner">
              <div>
                <h2 id="why-heading">Why ResolveDesk?</h2>
                <p>
                  Built as one cohesive platform where every role works in a dedicated, secure
                  workspace without losing visibility across tickets or conversations.
                </p>
                <ul className="public-benefit-grid">
                  {BENEFITS.map((benefit) => (
                    <li key={benefit}>
                      <span className="public-benefit-check" aria-hidden="true">
                        <IconCheck size={14} />
                      </span>
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="public-why-graphic">
                <PublicGrowthChart />
              </div>
            </div>
          </div>
        </section>

        {/* Knowledge Base Notice + FAQ + Contact */}
        <section className="public-section" id="knowledge-base" aria-labelledby="faq-heading">
          <div className="public-container">
            <div className="public-bottom-grid">
              <div className="public-panel-card">
                <h2 id="faq-heading">Frequently Asked Questions</h2>
                <p className="public-panel-sub">
                  Honest answers about how ResolveDesk works today.
                </p>
                <div className="public-faq-list">
                  {FAQS.map((faq) => (
                    <details className="public-faq-item" key={faq.question}>
                      <summary>
                        <span>{faq.question}</span>
                        <span className="public-faq-plus" aria-hidden="true">+</span>
                      </summary>
                      <p>{faq.answer}</p>
                    </details>
                  ))}
                </div>
              </div>

              <div className="public-panel-card public-contact-card" id="contact">
                <div>
                  <h2>Contact Us</h2>
                  <p className="public-panel-sub">
                    Need help with an issue or your ResolveDesk account?
                  </p>
                </div>
                <p className="public-contact-note">
                  Support requests are handled directly inside ResolveDesk. Sign in to your
                  Customer Portal to open Contact Support or submit a tracked support ticket.
                </p>
                <Link className="public-btn public-btn--primary" to="/login?role=CUSTOMER">
                  <IconMail size={16} />
                  Contact Support
                </Link>
                <Link className="public-btn public-btn--outline" to="/register">
                  Create Customer Account
                </Link>
              </div>
            </div>

            <div className="public-kb-callout">
              <div className="public-kb-callout-copy">
                <span className="public-feature-icon is-sky" aria-hidden="true">
                  <IconBook size={20} />
                </span>
                <p>
                  <strong>Knowledge Base:</strong> Published help articles are available inside
                  the Customer and Agent portals after signing in.
                </p>
              </div>
              <Link className="public-btn public-btn--outline public-btn--sm" to="/login">
                Sign In to Browse
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
