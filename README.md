# ResolveDesk – Customer Support and Ticket Management System

ResolveDesk is a full-stack customer support and ticket management platform built with Spring Boot, React, MySQL, Flyway, and Spring AI. It provides dedicated, role-isolated workspaces for **Customers**, **Agents**, and **Administrators**, alongside public landing and authentication pages.

---

## Project Overview

Support teams often rely on fragmented tools for ticket intake, agent triage, customer communication, self-service documentation, and operational reporting. ResolveDesk centralizes these workflows inside one JWT-secured application:

- **Unified Ticketing Lifecycle:** Tracks tickets from creation (`OPEN`) through assignment (`IN_PROGRESS`), resolution (`RESOLVED`), closure (`CLOSED`), reopening, and 1–5 star customer feedback.
- **Role-Based Workspaces:** Separates customer self-service, agent resolution operations, and administrative governance with strict backend authorization and data isolation.
- **Built-In Knowledge Base & Notifications:** Pairs published self-service articles with persisted, role-scoped ticket lifecycle notifications.
- **AI Assistance with Safe Fallbacks:** Integrates Spring AI (OpenAI) behind prompt-injection sanitization, timeouts, usage logging, and deterministic fallback responses when an API key is unavailable or the provider fails.

---

## Main Features

### Customer Portal (`/customer`)
- **Dashboard (`/customer`):** Personal ticket overview and quick navigation.
- **Create Tickets (`/customer/create`):** Submit new support requests with category and priority selection, live AI classification suggestions, and Knowledge Base article recommendations.
- **My Tickets (`/customer/tickets`):** Server-side paginated list with search, filters, and sorting scoped strictly to the authenticated customer.
- **Ticket Details (`/customer/tickets/:ticketId`):** View ticket status, public conversation history (internal agent notes and sentiment remain hidden), reply to agents, close/reopen tickets, and submit 1–5 star feedback.
- **Knowledge Base (`/customer/kb`, `/customer/kb/:articleId`):** Browse and search published help articles.
- **Notifications (`/customer/notifications`):** View persisted ticket updates, mark individual items or all notifications as read, and jump directly to related tickets.
- **AI Assistant (`/customer/ai-assistant`):** Interactive help assistant backed by 30 structured ResolveDesk FAQ Q&A entries across five categories for offline/fallback guidance.
- **Profile (`/customer/profile`):** View account details and edit supported fields (name and phone); registered email and role are read-only.
- **Settings (`/customer/settings`):** View account preferences, password-reset guidance, privacy notes, and secure sign-out.
- **Contact Support (`/customer/contact-support`):** Quick entry point to submit a ticket, browse the Knowledge Base, and view personal ticket counts.

### Agent Portal (`/agent`)
- **Dashboard (`/agent`):** Personal workload overview, ticket summaries, and recent activity.
- **My Tickets (`/agent/my-tickets`):** Search, filter, sort, and paginate tickets assigned to the authenticated agent.
- **Assigned Tickets (`/agent/assigned-tickets`):** Focused queue of currently assigned tickets with filtering by customer, status, priority, category, and date range.
- **Unassigned Tickets (`/agent/unassigned-tickets`, `/agent/unassigned-tickets/:ticketId`):** Browse unassigned tickets, inspect a restricted read-only preview before claiming, filter Critical/Urgent tickets together, and claim eligible tickets with concurrency protection (`PESSIMISTIC_WRITE` lock).
- **Ticket Conversation Workspace (`/agent/tickets/:ticketId`):** View customer and ticket context, send public replies, add private internal notes, update status and priority, inspect AI summaries/sentiment, and generate editable AI suggested replies.
- **Customer Directory (`/agent/customers`):** Paginated, privacy-scoped directory of customers who have tickets assigned to the authenticated agent.
- **Knowledge Base (`/agent/knowledge-base`, `/agent/knowledge-base/:articleId`):** Search and read published troubleshooting articles.
- **Reports (`/agent/reports`):** Agent-scoped workload, resolution time, first-response time, and status breakdowns over selectable date ranges.
- **Notifications (`/agent/notifications`):** Agent-only persisted notifications with filtering, mark-as-read, and mark-all-as-read actions.
- **Profile (`/agent/profile`) & Settings (`/agent/settings`):** Manage supported profile fields and persistent non-secret preferences (`user_preferences`).

### Admin Portal (`/admin`)
- **Dashboard (`/admin`):** Platform overview featuring Ticket Status Overview (Created, Resolved, and Open Backlog chart), KPI strip, response/resolution metrics, category breakdown, CSAT summary, and recent activity.
- **User Management (`/admin` — Users):** Server-side paginated user directory with search, role/status filters, detail views, activation/deactivation, role management (with self-deactivation and safety guards), and CSV export.
- **Ticket Management (`/admin` — All Tickets):** Platform-wide ticket search and filtering, status/priority updates, assignment/reassignment, and conversation review with confirmation dialogs.
- **Assignments (`/admin` — Assignments):** Unassigned ticket queue, eligible active-agent filtering, assignment/reassignment with workload visibility, and assignment history.
- **Analytics (`/admin` — Analytics):** Date-filtered KPIs, ticket trends, status/priority/category distributions, agent performance metrics, CSAT ratings, and CSV export.
- **Reports and Exports (`/admin` — Reports):** Seven operational reports (Ticket Summary, Status, Priority, Category, Agent Performance, Assignment, Customer Satisfaction) with date-range validation, previews, and CSV/JSON exports (with formula-injection neutralization).
- **Notifications (`/admin` — Notifications):** Platform notification summary, search/filters, detail inspection, read/unread management, and cleanup actions.
- **Audit Logs (`/admin` — Audit Logs):** Immutable `audit_logs` records covering authentication, user management, ticket lifecycle, and administrative operations.
- **Category Management (`/admin` — Categories):** Create, edit, activate/deactivate, search, and paginate support categories with optimistic locking (`version`).
- **Knowledge Base Management (`/admin` — Knowledge Base):** Create, edit, publish/unpublish, filter, and paginate Knowledge Base articles with optimistic locking (`version`).
- **System Health (`/admin` — System Health):** Backend health, JVM/memory status, database/Flyway status, AI configuration status, and SMTP configuration status without exposing secrets.
- **Admin Profile & Settings (`/admin` — My Profile, Settings):** Account details, profile updates, and persistent preferences (`user_preferences`).

### Public Pages
- **Home (`/`):** Redesigned public landing page featuring role overview cards, features grid, 5-step workflow, platform highlights, FAQ accordion, contact card, and minimal copyright footer.
- **Login (`/login`):** Workspace selector (`Customer`, `Agent`, `Admin`) sending optional `expectedRole` validation to the backend (`403` on mismatch), remember-me storage support, and password visibility toggle.
- **Customer Registration (`/register`):** Customer-only self-registration with password strength indicator, validation, and terms confirmation.
- **Forgot Password (`/forgot-password`) & Reset Password (`/reset-password/:token`):** Email-based password recovery workflow using single-use, SHA-256 hashed, expiring reset tokens.
- **Unauthorized (`/unauthorized`):** Access-denied page with role-appropriate redirect and sign-out option.

> Note: Admin portal sub-views are switched within `/admin` state inside `AdminDashboard.jsx`, while Customer and Agent portals support nested URL paths under `/customer/*` and `/agent/*`.

---

## Technology Stack

Versions below are taken directly from [pom.xml](pom.xml), [frontend/package.json](frontend/package.json), [.mvn/wrapper/maven-wrapper.properties](.mvn/wrapper/maven-wrapper.properties), [Dockerfile](Dockerfile), [frontend/Dockerfile](frontend/Dockerfile), and [docker-compose.yml](docker-compose.yml).

### Backend
- **Java:** 25 (`eclipse-temurin:25-jdk` / `25-jre` in Docker)
- **Spring Boot:** 4.2.0
- **Spring Security:** Managed by Spring Boot 4.2.0 (stateless JWT RBAC)
- **Spring Data JPA / Hibernate:** Managed by Spring Boot 4.2.0
- **Spring AI:** `spring-ai-starter-model-openai` 2.1.0
- **Spring Boot Actuator & Mail & Validation & WebMVC:** Managed by Spring Boot 4.2.0
- **OpenAPI / Swagger UI:** `springdoc-openapi-starter-webmvc-ui` 3.2.1
- **JWT:** `io.jsonwebtoken` (`jjwt-api`, `jjwt-impl`, `jjwt-jackson`) 0.12.6
- **Build Tool:** Apache Maven via Maven Wrapper 3.3.4 (Maven 3.10.1)

### Database
- **MySQL:** 8.0 (`mysql-connector-j` runtime driver)
- **Flyway:** `spring-boot-starter-flyway` + `flyway-mysql` (`V1`–`V6` migrations)
- **Test Database:** H2 (in-memory MySQL compatibility mode)

### Frontend
- **React:** `^19.3.1` (`react-dom` `^19.3.1`)
- **Vite:** `^8.3.6` (`@vitejs/plugin-react` `^6.1.2`)
- **Routing:** `react-router-dom` `^7.18.6`
- **HTTP Client:** `axios` `^1.21.1`
- **Styling:** Scoped CSS design systems (`tokens.css`, `components.css`, `layout.css`, `public-pages.css`, `customer-portal.css`, `agent-portal.css`, `admin-dashboard.css`)
- **Linting & Testing:** `oxlint` `^1.90.0`, `vitest` `^5.1.2`, `@vitest/coverage-v8` `^5.1.2`, `@testing-library/react` `^16.3.3`, `@testing-library/user-event` `^14.6.14`, `@testing-library/jest-dom` `^8.0.0`, `jsdom` `^29.1.1`, `@playwright/test` `^1.65.2`

### Infrastructure
- **Docker:** Multi-stage Dockerfiles (`Dockerfile`, `frontend/Dockerfile`)
- **Docker Compose:** `docker-compose.yml` (`mysql`, `backend`, `frontend`)
- **Web Server / Reverse Proxy:** `nginx:1.27-alpine` (`frontend/nginx.conf`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)

---

## Architecture

### Overview

```mermaid
flowchart TD
    Browser["Browser (Public / Customer / Agent / Admin)"] --> Nginx["Nginx (Docker :3000) / Vite Dev (:5173)"]
    Nginx -->|"Static SPA"| ReactApp["React 19 SPA (Role Portals + Axios)"]
    Nginx -->|"/api/* & /actuator/*"| Filters["CorrelationIdFilter -> RateLimitFilter -> JwtAuthenticationFilter"]
    Filters --> Security["Spring Security RBAC + Method Security"]
    Security --> Controllers["14 REST Controllers (/api/**)"]
    Controllers --> Services["Service Layer (Ownership, IDOR, Locking, Auditing)"]
    Services --> JPA["Spring Data JPA + Flyway (V1-V6)"]
    JPA --> MySQL[("MySQL 8.0")]
    Services --> Notify["NotificationService (Persisted Events)"]
    Services --> Audit["AuditLogService (Immutable Audit Trail)"]
    Services --> AI["AiService (SpringAiServiceImpl + Fallbacks)"]
    AI --> OpenAI["OpenAI Chat Model (Optional)"]
    Services --> Mail["SmtpEmailServiceImpl (Password Reset Emails)"]
```

- **Frontend Architecture:** Single-page application mounted in `frontend/src/main.jsx` with `AuthProvider`, `ToastProvider`, `BrowserRouter`, and lazy-loaded `CustomerDashboard`, `AgentDashboard`, and `AdminDashboard` chunks. Public routes (`/`, `/login`, `/register`, `/forgot-password`, `/reset-password/:token`) use scoped `.public-site` styles; each portal uses its own shell and CSS namespace (`.customer-portal`, `.agent-portal`, `.admin-portal`).
- **Backend Architecture:** Layered Spring Boot application (`config`, `controller`, `dto`, `entity`, `exception`, `repository`, `security`, `service`, `service.impl`) with `spring.jpa.open-in-view=false`.
- **API Communication:** `frontend/src/api/client.js` creates an Axios instance targeting `VITE_API_BASE_URL` (default `http://localhost:8080/api`, `/api` in Docker behind Nginx). It injects `Authorization: Bearer <token>` on outgoing requests and clears auth on unexpected `401` responses.
- **Authentication & JWT Security:** `POST /api/users/login` validates credentials (and optional `expectedRole`), issuing an HS256-signed JWT stored in `localStorage` or `sessionStorage` depending on **Remember Me**. Tokens are parsed and validated for expiry on both client and server.
- **Role-Based Authorization:** `SecurityConfig` and service-layer ownership checks restrict `/customer/**` to `CUSTOMER`, `/agent/**` to `AGENT`, and `/admin/**` to `ADMIN`, preventing cross-customer ticket reads, cross-agent mutations, and privilege escalation.
- **Database Persistence:** Hibernate validates schema against Flyway-managed tables (`V1`–`V6`). Optimistic locking (`version`) protects tickets, categories, and KB articles, while `PESSIMISTIC_WRITE` protects ticket claiming.
- **Notification Flow:** Ticket lifecycle actions persist role-relevant rows in `notifications`, queried by each portal's notification bell and center with per-recipient ownership enforcement.
- **AI Integration:** `SpringAiServiceImpl` wraps untrusted user text inside `<untrusted_input>` tags, enforces timeouts and length limits, logs usage metrics to `ai_usage_logs` (without storing ticket content), and falls back deterministically when OpenAI is unconfigured or unavailable.

---

## Project Structure

Actual repository layout (excluding generated `node_modules/`, `target/`, `dist/`, and `.git/`):

```text
customer-support/
├── .github/workflows/ci.yml        # GitHub Actions CI (backend + frontend)
├── .mvn/wrapper/                   # Maven Wrapper configuration
├── .dockerignore
├── .env.example                    # Environment variable template (safe placeholders)
├── .gitattributes
├── .gitignore
├── docker-compose.yml              # MySQL 8.0, backend, and frontend (Nginx) stack
├── Dockerfile                      # Multi-stage Java 25 backend image
├── mvnw / mvnw.cmd                 # Maven Wrapper scripts
├── pom.xml                         # Spring Boot 4.2.0 / Java 25 build definition
├── README.md
├── src/
│   ├── main/
│   │   ├── java/com/vcube/customer_support/
│   │   │   ├── CustomerSupportApplication.java
│   │   │   ├── config/             # AI, CORS, correlation ID, OpenAPI, prod validator (5 files)
│   │   │   ├── controller/         # 14 REST controllers (/api/**)
│   │   │   ├── dto/                # Request/response DTOs (63 files)
│   │   │   ├── entity/             # JPA entities (10 files)
│   │   │   ├── exception/          # Global exception handler & custom exceptions (4 files)
│   │   │   ├── repository/         # Spring Data JPA repositories & specs (17 files)
│   │   │   ├── security/           # SecurityConfig, JWT, rate limiting, user helpers (10 files)
│   │   │   └── service/            # Service interfaces & impl/ classes (41 files)
│   │   └── resources/
│   │       ├── application.properties
│   │       ├── application-dev.properties
│   │       ├── application-prod.properties
│   │       ├── logback-spring.xml
│   │       └── db/migration/       # Flyway SQL migrations V1–V6
│   └── test/
│       ├── java/com/vcube/customer_support/   # 31 backend JUnit/integration test classes
│       └── resources/application.properties   # H2 MySQL-mode test profile
└── frontend/
    ├── .dockerignore
    ├── .gitignore
    ├── .oxlintrc.json              # oxlint configuration
    ├── Dockerfile                  # Multi-stage Node 24 -> Nginx 1.27 image
    ├── index.html
    ├── nginx.conf                  # SPA fallback & /api/, /actuator/ reverse proxy
    ├── package.json
    ├── package-lock.json
    ├── playwright.config.js        # Playwright E2E configuration
    ├── vite.config.js
    ├── e2e/support-workflow.spec.js
    ├── public/favicon.svg
    └── src/
        ├── App.jsx                 # Top-level routes & lazy portal loading
        ├── index.css               # Global base CSS imports
        ├── main.jsx                # React root entry
        ├── api/client.js           # Axios client & JWT interceptors
        ├── components/             # Shared UI + admin/, agent/, auth/, customer/, public/, ui/
        ├── context/                # AuthContext & useAuth hook
        ├── data/                   # Customer AI offline FAQ fallback dataset (30 Q&As)
        ├── pages/                  # HomePage, UnauthorizedPage, portal dashboards, auth/
        ├── styles/                 # Scoped CSS design systems
        ├── test/                   # 37 Vitest unit/integration test & helper files
        └── utils/                  # Auth storage, notification helpers, health probe hook
```

---

## Prerequisites

- **Git**
- **Java:** JDK 25 (e.g., Eclipse Temurin 25)
- **Maven Wrapper:** Included (`./mvnw` or `.\mvnw.cmd`, configured for Maven 3.10.1)
- **Node.js & npm:** Node.js 24 (matches Docker & CI) with npm
- **Database / Containers:** MySQL 8.0 for local development, **or** Docker Desktop with Docker Compose

---

## Local Setup Instructions

### 1. Clone the repository
```powershell
git clone <repository-url>
cd customer-support
```

### 2. Configure backend environment
Copy `.env.example` to `.env` (gitignored — never commit `.env`) and set strong values for at least:
- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`
- `JWT_SECRET` (minimum 32 characters)
- `ADMIN_BOOTSTRAP_TOKEN` (minimum 24 characters, for first-time admin setup)

### 3. Configure MySQL database
Ensure MySQL 8.0 is running and create the database:
```sql
CREATE DATABASE IF NOT EXISTS customersupport;
```
Flyway automatically applies `V1`–`V6` migrations on backend startup.

### 4. Start the backend
In PowerShell:
```powershell
$env:JAVA_HOME = "<path-to-jdk-25>"
$env:SPRING_PROFILES_ACTIVE = "dev"
$env:DB_PASSWORD = "<your-mysql-password>"
$env:JWT_SECRET = "<at-least-32-char-random-secret>"
$env:ADMIN_BOOTSTRAP_TOKEN = "<at-least-24-char-bootstrap-token>"
.\mvnw.cmd spring-boot:run
```
On macOS/Linux:
```bash
export SPRING_PROFILES_ACTIVE=dev
export DB_PASSWORD="<your-mysql-password>"
export JWT_SECRET="<at-least-32-char-random-secret>"
export ADMIN_BOOTSTRAP_TOKEN="<at-least-24-char-bootstrap-token>"
./mvnw spring-boot:run
```

### 5. Configure and start the frontend
```powershell
npm --prefix frontend ci
npm --prefix frontend run dev
```
Optional: set `VITE_API_BASE_URL` in `frontend/.env.local` if the backend is not at `http://localhost:8080/api`.

### 6. Create the initial Admin account (fresh database only)
No default admin password is shipped. When no `ADMIN` exists and `ADMIN_BOOTSTRAP_TOKEN` is configured, call the one-time bootstrap endpoint:
```powershell
curl.exe -X POST http://localhost:8080/api/bootstrap/admin `
  -H "Content-Type: application/json" `
  -H "X-Bootstrap-Token: $env:ADMIN_BOOTSTRAP_TOKEN" `
  -d '{"name":"System Admin","email":"admin@example.com","password":"ChangeMe123!"}'
```
Once an admin account exists, `/api/bootstrap/admin` permanently returns `409 Conflict`.

### 7. Run tests
See the [Testing](#testing) section for exact backend, frontend, lint, build, and E2E commands.

---

## Docker Setup

Requires **Docker Desktop** running locally and a root `.env` file copied from `.env.example` containing valid `DB_PASSWORD` and `JWT_SECRET` (minimum 32 characters).

### Services (`docker-compose.yml`)
| Service | Image / Build | Port Mapping | Health Check |
| --- | --- | --- | --- |
| `mysql` | `mysql:8.0` | Internal network only (`support-net`) | `mysqladmin ping` (10s interval) |
| `backend` | `./Dockerfile` (Java 25) | `8080:8080` | `GET /actuator/health` (30s interval) |
| `frontend` | `./frontend/Dockerfile` (Nginx 1.27) | `3000:80` | `GET http://127.0.0.1:80/` (30s interval) |

### Commands
```powershell
# Build and start all services in the background
docker compose up -d --build

# View running status and health
docker compose ps

# Follow logs (all services or one service)
docker compose logs -f
docker compose logs -f backend

# Stop containers while preserving MySQL volume (mysql_data)
docker compose down
```
> Avoid `docker compose down -v` unless you intentionally want to wipe the persistent `mysql_data` volume.

---

## Application URLs

| Surface | Local Development | Docker Compose |
| --- | --- | --- |
| **Frontend (SPA)** | `http://localhost:5173` | `http://localhost:3000` |
| **Backend REST API** | `http://localhost:8080/api` | `http://localhost:3000/api` (proxied) or `http://localhost:8080/api` |
| **Actuator Health** | `http://localhost:8080/actuator/health` | `http://localhost:3000/actuator/health` or `http://localhost:8080/actuator/health` |
| **Swagger UI** | `http://localhost:8080/swagger-ui.html` (`dev` profile) | Disabled by default in `prod` (`SWAGGER_ENABLED=false`) |
| **OpenAPI JSON** | `http://localhost:8080/v3/api-docs` (`dev` profile) | Disabled by default in `prod` (`OPENAPI_ENABLED=false`) |

---

## Environment Variables

Keys verified from [application.properties](src/main/resources/application.properties), [.env.example](.env.example), and [docker-compose.yml](docker-compose.yml). Never commit real secrets.

| Variable | Purpose | Required | Default / Placeholder |
| --- | --- | :---: | --- |
| `SPRING_PROFILES_ACTIVE` | Active Spring profile (`dev`, `prod`, `test`) | No | `dev` (`prod` in Docker) |
| `SERVER_PORT` | Backend HTTP port | No | `8080` |
| `DB_URL` | JDBC MySQL connection URL | Yes (outside Docker) | `jdbc:mysql://localhost:3306/customersupport` |
| `DB_USERNAME` | MySQL username | Yes | `root` |
| `DB_PASSWORD` | MySQL password | Yes | `<your_mysql_password>` |
| `MYSQL_DATABASE` | Database name used by Docker Compose | No | `customersupport` |
| `JPA_DDL_AUTO` | Hibernate schema strategy (`validate` in prod) | No | `validate` (`update` override in `dev` if unset) |
| `JPA_SHOW_SQL` | Log Hibernate SQL statements | No | `false` |
| `JWT_SECRET` | HS256 signing secret (min 32 chars or `base64:` prefix) | Yes | `<random-32+-char-secret>` |
| `JWT_EXPIRATION_MS` | JWT validity duration in milliseconds | No | `86400000` (24h) |
| `ADMIN_BOOTSTRAP_TOKEN` | One-time token for initial admin creation (min 24 chars) | For initial setup | `<random-24+-char-token>` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed browser origins | No | `http://localhost:5173,http://127.0.0.1:5173` |
| `RATE_LIMIT_ENABLED` | Enable IP sliding-window rate limiter | No | `true` |
| `RATE_LIMIT_AUTH_MAX` | Max auth requests per window | No | `30` |
| `RATE_LIMIT_RESET_MAX` | Max password-reset requests per window | No | `10` |
| `RATE_LIMIT_WINDOW_SECONDS` | Rate-limit window size in seconds | No | `60` |
| `RATE_LIMIT_MAX_BUCKETS` | Maximum tracked client+endpoint rate-limit buckets in memory (must be >= 1) | No | `10000` |
| `RATE_LIMIT_CLEANUP_INTERVAL_SECONDS` | Interval (seconds) for periodic expired-bucket eviction (must be >= 1) | No | `60` |
| `OPENAI_API_KEY` | OpenAI API key for Spring AI | No | Empty (uses fallback mode) |
| `OPENAI_MODEL` | OpenAI chat model name | No | `gpt-4o-mini` |
| `AI_TIMEOUT_MS` | Timeout per AI call (ms) | No | `12000` |
| `AI_MAX_INPUT_CHARS` | Max sanitized input characters sent to AI | No | `4000` |
| `AI_MAX_OUTPUT_CHARS` | Max AI output characters accepted | No | `2000` |
| `SMTP_HOST` | SMTP server host for password-reset email | No | Empty (`smtp.gmail.com` in example) |
| `SMTP_PORT` | SMTP port | No | `587` |
| `SMTP_USERNAME` | SMTP login username | No | Empty |
| `SMTP_PASSWORD` | SMTP password / app password | No | Empty |
| `SMTP_AUTH` | Enable SMTP authentication | No | `true` |
| `SMTP_STARTTLS` | Enable STARTTLS | No | `true` |
| `SMTP_CONNECTION_TIMEOUT` | SMTP connect timeout (ms) | No | `5000` |
| `SMTP_TIMEOUT` | SMTP read timeout (ms) | No | `5000` |
| `SMTP_WRITE_TIMEOUT` | SMTP write timeout (ms) | No | `5000` |
| `MAIL_FROM` | Sender address for outgoing emails | No | `no-reply@customersupport.local` |
| `MAIL_HEALTH_ENABLED` | Include SMTP health check in Actuator | No | `false` |
| `APP_RESET_BASE_URL` | Base URL embedded in password-reset links | No | `http://localhost:5173` (`http://localhost:3000` in Docker) |
| `SWAGGER_ENABLED` | Toggle Swagger UI | No | `true` in `dev`, `false` in `prod` |
| `OPENAPI_ENABLED` | Toggle `/v3/api-docs` | No | `true` in `dev`, `false` in `prod` |
| `VITE_API_BASE_URL` | Frontend build/dev API base URL | No | `http://localhost:8080/api` (`/api` in Docker build arg) |

---

## Database and Migrations

Schema evolution is managed exclusively by **Flyway** (`spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=0`). Migrations live in `src/main/resources/db/migration/` and follow Flyway versioned naming (`V<version>__<description>.sql`):

| Migration | Description |
| --- | --- |
| `V1__initial_schema.sql` | Core tables: `users`, `categories`, `tickets`, `ticket_assignments`, `ticket_comments`, `knowledge_articles`, `ai_usage_logs` |
| `V2__notifications.sql` | Persisted `notifications` table linked to users and tickets |
| `V3__audit_logs.sql` | Immutable `audit_logs` table for security and operational events |
| `V4__category_management.sql` | Adds `active`, `created_at`, and optimistic lock `version` to `categories` |
| `V5__kb_optimistic_lock.sql` | Adds optimistic lock `version` and status/category index to `knowledge_articles` |
| `V6__admin_preferences.sql` | Adds `user_preferences` table for non-secret per-user settings |

**Important:** Never rename, reorder, delete, or alter an already-applied migration. Add a new versioned migration (`V7__...sql`) for any future schema change. No demo users or sample tickets are seeded automatically by the migrations.

---

## Testing

### Backend (JUnit / Spring Boot Test + H2)
```powershell
.\mvnw.cmd test
# Or offline when Maven cache is populated:
.\mvnw.cmd -o test
```

### Frontend Lint (`oxlint`)
```powershell
npm --prefix frontend run lint
```

### Frontend Unit & Integration Tests (`vitest`)
```powershell
npm --prefix frontend run test
# With coverage output (gitignored):
npm --prefix frontend run test:coverage
```

### Frontend Production Build (`vite`)
```powershell
npm --prefix frontend run build
```

### End-to-End Tests (`playwright`)
One-time browser install:
```powershell
npx --prefix frontend playwright install chromium
```
With the backend running against a test database (`ADMIN_BOOTSTRAP_TOKEN` configured) and a built frontend:
```powershell
npm --prefix frontend run test:e2e
```

---

## Security

- **Authentication:** Stateless HS256 JWT tokens validated on every protected request via `JwtAuthenticationFilter`. Passwords are stored using BCrypt hashing.
- **Role-Based Access Control:** Endpoint and service-level authorization enforces separation between `CUSTOMER`, `AGENT`, and `ADMIN` roles. Login supports optional `expectedRole` enforcement (`403` when mismatched, with no JWT issued).
- **Customer Data Isolation:** Customers can view and interact only with their own tickets, published KB articles, and their own notifications. Internal staff notes and AI sentiment labels are masked from customer responses.
- **Agent Ownership:** Agents manage only tickets currently assigned to them; unassigned tickets expose only a restricted read-only preview until claimed atomically with `PESSIMISTIC_WRITE` locking.
- **Admin Governance:** Protects against self-deactivation and unsafe admin changes; exports sanitize CSV fields against formula injection and omit passwords, hashes, JWTs, and reset tokens.
- **Password Recovery:** Reset tokens are stored as SHA-256 hashes with expiry and single-use consumption.
- **Operational Controls:** Sliding-window IP rate limiting on sensitive endpoints (`429`) with bounded bucket capacity, periodic TTL eviction, and fail-closed saturation protection; request correlation IDs (`X-Correlation-ID`), immutable `audit_logs`, and startup checks via `ProdEnvironmentValidator`.
- **Secrets Management:** Secrets are supplied via environment variables or untracked `.env` files, never committed to source control.

---

## AI Integration

- **Capabilities:** Ticket category/priority classification preview, staff-only sentiment analysis, cached conversation summaries, KB-grounded editable reply drafts, admin insights, and a 30-question ResolveDesk offline fallback assistant in the Customer Portal.
- **Configuration:** Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` (default `gpt-4o-mini`), `AI_TIMEOUT_MS`, `AI_MAX_INPUT_CHARS`, and `AI_MAX_OUTPUT_CHARS`.
- **Fallback Behavior:** When `OPENAI_API_KEY` is blank, invalid, timed out, or out of provider quota, the backend falls back cleanly to deterministic non-LLM logic and logs metadata (`success`, `fallback_used`, latency, error type, and token counts when available) to `ai_usage_logs` without recording ticket text or secrets.

---

## Deployment

The current repository packages the application as a three-container Docker Compose stack (`mysql:8.0`, Spring Boot `backend` running as non-root `appuser`, and `nginx:1.27-alpine` serving the built SPA and reverse-proxying `/api/` and `/actuator/`).

**Production-hardening considerations before exposing publicly:**
- Terminate **TLS/HTTPS** in front of Nginx (the included `nginx.conf` listens on HTTP port `80` only).
- Restrict direct exposure of backend port `8080` and Actuator endpoints (do not expose unnecessary metrics publicly).
- Replace the in-memory single-instance rate limiter with a distributed store (e.g., Redis) for multi-replica deployments.
- Use managed database backups, automated secret rotation, and a dedicated least-privilege MySQL application user instead of `root` in `docker-compose.yml`.

---

## Known Limitations

- In-memory rate limiting applies per backend instance rather than across multiple replicas.
- Knowledge Base search uses relational `LIKE` matching rather than full-text or vector semantic search.
- AI token dollar-cost estimates are not calculated server-side (raw prompt/completion/total token counts are logged when provided by OpenAI).
- Public Contact Support directs users to sign in and create a ticket inside the Customer Portal; no external SMTP support address, phone number, or business hours are hardcoded.
- `user_preferences` settings are persisted, and email delivery requires valid SMTP credentials (`SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`) to be configured externally.
- Four shared React components (`DashboardCharts.jsx`, `ProfilePage.jsx`, `TicketStatusOverview.jsx`, `WorkloadDistribution.jsx`) are retained strictly because active unit tests cover them; all 11 unreferenced legacy frontend files have been removed.

---

## Future Improvements

- Redis-backed distributed rate limiting and caching.
- Real-time ticket and notification updates via WebSockets / SSE.
- Configurable SLA policies and escalation timers.
- File attachment upload with malware scanning and object storage.
- Full-text or embedding-backed semantic search for the Knowledge Base.
- Dedicated least-privilege MySQL user and TLS reverse-proxy configuration in deployment manifests.

---

## License

No license has been specified for this repository.
