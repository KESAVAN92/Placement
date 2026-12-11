# PlaceMate AI

PlaceMate AI is a placement-coordinator workspace with a stateful screening agent. It imports applications, applies deterministic drive rules, creates a reviewable shortlist, and pauses for coordinator decisions before any spreadsheet update or student notification. Its local demo mode uses synthetic data and simulates external actions; it does not send email or modify Google Sheets.

## Short project write-up

### Problem

Placement teams often screen many applications by hand, copy approved candidates into spreadsheets, and send notifications without a reliable audit trail. This creates slow review cycles and allows eligibility or external actions to be performed without a clear human checkpoint.

### Architecture

The React/Vite frontend calls an Express REST API. The API uses JWT authentication, role checks, Zod validation, and Prisma/PostgreSQL persistence. A LangGraph workflow loads the selected drive, validates student records, applies deterministic CGPA/backlog/department rules, prepares a shortlist, and saves its state through a PostgreSQL checkpointer. Gemini is used only for resume extraction and task intent classification. Google Sheets and Gmail adapters run only after the workflow resumes from coordinator approval.

### Safety

The agent cannot decide eligibility: the backend eligibility tool applies the drive's configured rules. Resume text is treated as untrusted input, and Gemini output is parsed and validated before it is returned. The workflow pauses at a durable `WAITING_FOR_APPROVAL` checkpoint, and backend approval checks prevent spreadsheet or email tools from running early. Uploads are private and size/type checked, credentials remain in `backend/.env` or a secret manager, and activity logs omit resume contents and secrets.

### Evidence it works

- Backend test suite: 8/8 tests passing, including resume parsing and schema normalization.
- Frontend production build succeeds.
- `/api/health` reports PostgreSQL connected.
- The agent reaches `WAITING_FOR_APPROVAL`, resumes after all decisions, and completes with a persisted report.
- Gemini resume extraction succeeds for the exact `Kesavan_R_Java_Developer_Resume.pdf`; 10 consecutive analysis runs completed without a validation error.
- CSV upload, drive CRUD, approval decisions, email preview, and report export have been exercised through the running frontend API.

## What is implemented

- React/Vite dashboard with pages for dashboard metrics, placement drives, students/applications, resume analysis, agent tasks, approvals, email previews/history, activity logs, reports, and settings.
- Express REST API with JWT authentication, coordinator/admin authorization, request validation, safe errors, rate limits, private resume uploads, and audit records.
- Prisma/PostgreSQL persistence when `DATABASE_URL` is configured, plus a single-process JSON store for local demo mode.
- A LangGraph workflow with saved execution state, durable checkpointer (local SQLite in demo mode or PostgreSQL when configured), restart recovery, deterministic eligibility, and a persisted human-approval interrupt.
- Optional Gemini resume extraction with Zod validation. Uploaded resume text is treated as untrusted data; missing fields must remain null and model output never determines eligibility.
- Google Sheets and Gmail adapters that require explicit shortlist approval. Demo mode records simulated outcomes without external calls.
- Synthetic data for 20 students and the ABC Technologies drive. Five safe PDF resumes can be generated locally.

The backend and frontend have been built. PostgreSQL and Gemini have been verified against live configured services; Google Sheets and Gmail provider write paths still require organization-specific live-provider verification.

## Technology

- Frontend: JavaScript, React, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide React
- Backend: JavaScript, Node.js, Express, JWT, bcrypt, Multer, Zod
- Agent/AI: LangGraph.js, LangChain.js, Google Gemini
- Data: Prisma ORM, PostgreSQL; JSON demo store and SQLite checkpointer for local demos
- Integrations: Google Sheets API, Gmail API

## Requirements

- Node.js 20.19+ (Node.js 22 LTS recommended)
- npm 10+
- PostgreSQL 14+ only when using database mode

## Install and start the safe demo

Run in PowerShell from the repository root:

```powershell
cd C:\Users\kesav\Beyondthechatbox\placemate-ai
npm install
Copy-Item backend\.env.example backend\.env
npm run dev
```

Open <http://localhost:5173>. The API listens at <http://localhost:5000>.

Demo login:

- Coordinator: `coordinator@placemate.test`
- Administrator: `admin@placemate.test`
- Password for either: `DemoPass2026!`

These are demo-only credentials; do not use them in a deployed environment. Demo mode is on by default for local development. Student email addresses use the reserved `.test` domain, and email/Sheets actions are simulated.

The demo file store is created on first startup under `backend/.data/`. It persists task history and approvals between restarts. To start with a separate, clean demo dataset, set `DEMO_DATA_DIR` to a new local directory in `backend\.env`.

Check API readiness:

```powershell
Invoke-RestMethod http://localhost:5000/api/health
```

The health response reports whether Gemini, Sheets, or Gmail credentials are configured; it does not expose credential values.

## PostgreSQL setup

Set `DATABASE_URL` in `backend\.env` to a local development database and set `DEMO_MODE=false` when you intend to use configured external integrations. Do not use production credentials for local testing.

```dotenv
DATABASE_URL="postgresql://placemate:your-password@localhost:5432/placemate?schema=public"
DEMO_MODE=false
JWT_SECRET=replace-with-a-long-random-secret
```

Then generate the Prisma client and create/update the schema:

```powershell
npm run db:generate
npm run db:push
```

Create the first administrator from a trusted shell by setting the one-time bootstrap values and running:

```powershell
$env:BOOTSTRAP_ADMIN_NAME = "Placement Administrator"
$env:BOOTSTRAP_ADMIN_EMAIL = "admin@your-college.edu"
$env:BOOTSTRAP_ADMIN_PASSWORD = Read-Host "Enter a unique password (at least 16 characters)"
npm run bootstrap:admin --workspace backend
Remove-Item Env:BOOTSTRAP_ADMIN_NAME, Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_PASSWORD
```

The bootstrap command requires `DEMO_MODE=false` and a database URL, hashes the password, and refuses to overwrite an existing account. Registration through the app only creates coordinator accounts.

## Optional service configuration

All secrets belong in `backend\.env` or your deployment secret manager, never in source control.

### Gemini resume extraction

Set `GEMINI_API_KEY` and, optionally, `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`). Resume PDF parsing can be used without Gemini, but structured AI analysis correctly reports an unavailable-service error until the key is configured.

### Google Sheets

Create a Google Cloud service account, enable the Google Sheets API, and share the target spreadsheet with that service account. Set:

```dotenv
GOOGLE_SHEETS_SPREADSHEET_ID=your-spreadsheet-id
GOOGLE_CLIENT_EMAIL=service-account@your-project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

The integration updates rows by student ID and drive ID and only includes applications approved in the agent task.

### Gmail

Configure an OAuth client and refresh token with the Gmail send scope. Set:

```dotenv
GMAIL_CLIENT_ID=your-oauth-client-id
GMAIL_CLIENT_SECRET=your-oauth-client-secret
GMAIL_REFRESH_TOKEN=your-refresh-token
GMAIL_SENDER=placements@your-college.edu
```

Real Gmail calls are disabled while `DEMO_MODE=true`. In live mode, `.test` recipients are blocked. Only send to real recipients after reviewing the approval list and email preview.

## Run services separately

```powershell
npm run dev:backend
npm run dev:frontend
```

For production, configure PostgreSQL and a unique long `JWT_SECRET`, run migrations/schema setup, build the frontend, serve `frontend\dist` from a static host or reverse proxy, and route `/api` requests to the backend started with `npm start --workspace backend`. Terminate demo credentials and use a production secret manager before deployment.

## Demo workflow

1. Sign in using the demo coordinator credentials.
2. Visit **Student Applications** and **Placement Drives** to review the synthetic students and ABC Technologies drive.
3. Visit **AI Agent**, select the drive, enter a screening instruction, and start the task.
4. Wait for the agent to reach `WAITING_FOR_APPROVAL`. It applies the configured CGPA, backlog, and department rules without letting Gemini decide eligibility.
5. In **Approval Center**, review candidate reasons and approve or reject each candidate. The workflow resumes only after decisions are recorded.
6. Review simulated email outcomes, logs, dashboard metrics, and CSV report export. No email or spreadsheet write is made in demo mode.

To generate five synthetic resume PDFs:

```powershell
node sample_data\generate-sample-resumes.mjs
```

The CSV import sample is [sample_data/students.csv](./sample_data/students.csv). It contains 20 valid synthetic students and two invalid rows to demonstrate row validation. Uploading it to the application-import flow creates applications for valid rows and reports invalid rows; duplicate student/drive applications are detected.

## API areas

- `/api/auth`: register, login, current user, logout
- `/api/students`, `/api/applications`: list, detail, CSV import
- `/api/drives`: list and coordinator drive management
- `/api/resumes/analyze`: private PDF upload, parsing, optional Gemini extraction
- `/api/agent`: start and inspect persisted tasks
- `/api/approvals`: inspect and record shortlist decisions
- `/api/emails`: preview, explicitly send approved notifications, and view history
- `/api/logs`, `/api/reports`: privacy-conscious activity and summary/export
- `/api/health`: service, storage, demo, and integration readiness

Protected endpoints require `Authorization: Bearer <token>`. JSON responses use `{ "success": true, "data": ... }`; errors use a safe message and machine-readable code.

## Validate

From the repository root:

```powershell
npm test
npm run build
```

`npm test` runs the backend eligibility-rule tests. The build compiles all React pages; a bundle-size advisory may be shown by Vite. Verify API connectivity at `/api/health` and exercise the approval-gated demo flow before presenting.

## Security notes and limitations

- Keep `.env`, private keys, OAuth tokens, and real student records out of Git. `.gitignore` excludes local environment files, uploaded resumes, and demo storage.
- Resume uploads are private, size/type checked, and never served from a public static directory. Activity logs omit resume contents and credentials.
- Eligibility depends only on validated CGPA, active backlogs, department, and drive rules.
- Backend checks enforce approval before Sheets updates and email sends; frontend confirmation alone is not trusted.
- Demo JSON storage is designed for local single-process demonstrations, not concurrent production instances. Use PostgreSQL for shared/deployed workflows.
- OAuth/service-account setup and provider permissions vary by organization. Live integrations, database deployment, and production hardening require environment-specific verification.
- The app does not claim delivery until an external provider reports success. Email preview is not a send operation.

## Future work

- Add deployment-specific database migrations, backup/retention policies, and observability.
- Add provider integration tests against isolated Google test resources.
- Expand audit exports and configurable organization-level policies.
- Add explicit concurrency handling for task execution in a multi-instance deployment.
