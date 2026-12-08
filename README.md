# Staff Evaluate

A full-stack Next.js and Prisma app for the TC staff evaluation system. It started with the Service team ("TC Evaluation App – Design", Version 1 – Service) and is built so more departments (e.g. Technician) can be added **without code changes**.

**Design rule:** only a new *module* (a new kind of screen) needs code. Departments, their score points and weights, job types, report deadlines, roles and what each role can do, and who has which role are all set by an Admin in **Setup**. The table design is in the "Database tables" Notion page and the *Evaluation database tables* page.

## How scoring works

Each department has its own **score points** (Setup → Departments → Score points). Every point is scored 1–5 each month, and the final score is the **weighted average × 20** (0–100).

The month's **result** comes from the final score: **90–100 Excellent · 75–89 Passed · 60–74 Conditional pass · below 60 Needs training** (`RESULT_BANDS` in `src/lib/scoring.ts`). It is shown next to every final score, counted on the dashboard, and added as a "Result" column in the reports and CSV export.

A point is one of four types:

| Type | How the 1–5 is made |
|---|---|
| **Weekly check** | Supervisor scores 1–5 every Saturday (week Mon–Sat). **Month score of a point = (week 1 + week 2 + week 3 + week 4) ÷ number of weeks checked**, so it can be a decimal such as 4.5. A week not checked is left out (not counted as 0); a month with 5 Saturdays has 5 weeks. |
| **Training (quiz)** | Face-to-face ✓/✕ checks and online quiz answers in the month. Percent correct: 90%+ = 5, 75–89% = 4, 60–74% = 3, 40–59% = 2, below 40% = 1. Below the pass mark = ask again later. |
| **Daily KPI** | Low days in the month (count below the low-day limit): 0 → 5, 1 → 4, 2 → 3, 3–4 → 2, 5+ → 1. Days off are not counted. |
| **Monthly check** | Supervisor scores 1–5 once a month (on the Weekly check page). |

The test data has two departments:

| Department | Points (weight) | Daily KPI | Pass mark |
|---|---|---|---|
| Service | Training (25%), Dress (25%), Customer service (25%), Daily KPI (25%) | target 7, low below 5 | 60% |
| Technician | Training (20%), Safety (30%), Repair quality (30%), Daily jobs (20%) | target 5, low below 3 | 70% |

Formulas are in `src/lib/scoring.ts`; the per-department score engine is `src/lib/evaluation.ts`.

## Access: roles, permissions, departments

- **One place:** **Setup → 3 Roles → pick a role → pick a department → tick.** Each department has its **own ticks** for each role (no default). For each **module** — Dashboard, Daily reports, Weekly check, Training sessions, Topics, Staff, Reports, Setup, Document & Video, and the staff rows **My score & sign-off**, **My daily report**, **My quizzes** — and **action** (view, edit, approve, manage).
- **A module with nothing ticked** is not used by that role in that department: hidden from the menu, its page refuses, and department pickers leave that department out. Example: untick *Staff → Technician → My daily report* and Technician staff stop sending daily reports, while Service staff still do.
- **Score points follow the work:** a kind of work counts as used in a department when any role has a tick for it there (e.g. no daily reports or supervisor counts → the Daily KPI point is left out of the final).
- A person gets a role **for one department or for all** (Setup → Users → **+ Role**). One person can have **several roles** and switches with the **Working as** menu (e.g. Tech Lead: *Supervisor · Technician* and *Staff · Technician*). A role for all departments uses each department's own ticks.
- A new department starts with the **same access as** a department you choose (Setup → Departments → + Add department). **Copy ticks from…** on the Roles screen copies one department's grid to another.
- **Built-in roles** (can't be deleted, ticks can change): **Admin**, **Supervisor**, **Staff**. The built-in **Admin always keeps Setup** (shown ticked and locked), and the app refuses to remove the last active Admin for all departments, so nobody can be locked out.
- Code: the module list is `src/lib/modules.ts`; ticks are rows in `RolePermission` (role × department × module × action). Checks are in `src/lib/access.ts` / `src/lib/auth.ts`: every page checks its permission, and every server action checks it again in the staff member's own department.
- The old per-department module switch (`DeptModule` table) is no longer used; it was folded into the role ticks on 7 Dec 2026 (backup: `prisma/evaluate.before-role-departments.db`) and can be dropped in the next table update.

## Pages

- `/` **Dashboard**: department average, staff evaluated, average per day, quiz pass rate, average by point, needs attention, and a table with one column per score point. Month and department pickers, CSV export.
- `/training`: create a training (topic, date, trainer, who joins), tick who came, then mark ✓/✕ face to face for each person.
- `/questions` **Topics** (tabs: Questions · Document & Video · Training sessions · Quizzes & results): topics are for one department or **shared by all**. Add questions (A–D with the correct answer), see the correct rate per question, send a quiz to staff (search by name or department; people with the quiz still open can't be picked again; late answers are **Late**, unanswered past due are **Overdue**).
- `/quiz/[id]`: the staff member's quiz link. Answers are checked on the server; the correct answer is never sent to the browser.
- `/monthly` **Weekly check**: every Saturday, score each person's weekly points (from the department's setup), plus any monthly-check points. Beside it: the month so far, points from the system (training, daily KPI) and the final. **Send** the month for sign-off.
- `/visits` **Daily reports**: who sent (Sent, Late, Missing, Not sent yet, Day off), each person's visit list, corrections with − / + (with a reason; shown as *Set by &lt;name&gt;*), days off, and the month grid with low days → KPI.
- `/staff` and `/staff/[id]`: staff grouped by department; one person's points, sign-off, review requests, history, edit/remove, and login.
- `/reports` **Reports**: month and department pickers; 4 downloads, each as **PDF** (print view `/print/<report>`) and **Excel** (`/api/reports/<report>`): Monthly team report, Staff scorecards with signature lines, Training results, Daily KPI. Plus a score trend, a by-department comparison, average by point month by month, and a training summary.
- `/settings` **Setup** (Setup permission; pages 1 Departments · 2 Question types · 3 Roles · 4 Users): Departments (name, report deadline, modules, score points with weights and settings, job types), Roles (tick grid), Users (roles per person, unlock, reset password, on/off).
- `/account` **My account**: change password, see your roles.
- Staff: `/me` (score, sign or ask for a review, quizzes, this month so far, history) and `/report` (daily report).
- `/api/export?month=YYYY-MM&dept=<id>[&kind=visits]`: CSV export.

## Daily report (replaces the Telegram group)

- **Staff** open **Daily report** and list each visit: customer, area, job type (from their department's list), **Done** or **Not done**, and a note. The **done** visits become the day's count straight away.
- **Due by the department's deadline** (21:00 by default) the same day. Sent later = **Late** (still counts). It can be corrected later (up to 31 days back) without becoming late. A work day (Mon–Sat) with no report by the deadline is **Missing**.
- **Supervisor corrections** win over the report and keep who corrected it and why; a later edit of the staff report doesn't overwrite them.
- **Days off:** **Day off…** for one person (Leave, Sick, Other) or **Holiday for everyone**. Shown as *Day off* instead of *Missing* and left out of the KPI. Sundays are always off.
- **Supervisor enters the count instead:** Setup → Departments → *Daily visit count entered by* → **Supervisor: types the count only**. Staff then don't see Daily report at all, nothing is *Missing* or *Late*, and Daily reports shows a **week grid** (staff × Mon–Sat) where the supervisor types each day's done visits. The KPI works the same. Stored in the `Setting` table (`countBy:<departmentId>`), so no table change; switch back to *Staff* any time.

## Weekly checks and sign-off

- A week runs Monday to Saturday and counts toward the month its **Saturday** falls in.
- Sending a month saves every point (`EvaluationScore`) and the final, so later rule changes don't change sent months.
- **Before the staff member signs:** change the checks and press **Send again**. **After they sign:** **Reopen to fix a mistake** on the staff page (reason required), fix it, send again, and they sign again.
- Every step is kept in the **History** list: sent, signed, review asked, replied, reopened (with the reason), sent again (old → new scores).

## Run it

```bash
npm install
npx prisma db push     # create the database (SQLite, prisma/evaluate.db — set in .env)
npm run db:seed        # load mock data (see below)
npm run dev            # http://localhost:3000
```

`npm run db:reset` wipes the database and loads the mock data again.

**Faster: production mode.** `npm run dev` compiles each page the first time you open it. For day-to-day use or demos:

```bash
npm run build      # once after each code change
npm start          # http://localhost:3000
```

**First Admin on a real install:** `npm run create-admin -- <email> <password> "<Full name>"`. It also creates the built-in roles if missing, and running it again resets that Admin's password and unlocks it.

## Sign-in and security

- Everyone signs in with **email** and password (saved in lowercase). No "forgot password" email yet: an Admin (Setup → Users) or someone with *Staff · manage* (on the staff page) sets a new password.
- Passwords are hashed with scrypt. Sessions are stored in the database (only a SHA-256 of the cookie token). The cookie is httpOnly and lasts 7 days.
- **Account lock:** 5 wrong passwords in a row lock the account; **Setup → Users → Unlock**, or a password reset, unlocks it. A correct sign-in clears the counter.

## Mock data for testing

The mock data (`src/lib/mock.ts`) uses dates relative to today:

- **Service:** this month in progress (reports with visit lists for the last 2 weeks, a training today, a quiz, checks done for part of this week), last month with the design's numbers (team average 76, Staff C at 60 with a review request), and 4 older signed months.
- **Technician:** 3 staff with their own points, job types, a pump quiz and last month's scores.
- **Special cases:** a late report (21:40), a report sent the next morning, a supervisor-entered count with a reason, a sick day, people who haven't sent today, a late and an overdue quiz.

**Test logins** (mock data only — change them before any real use):

| Account | Email | Password | Roles |
|---|---|---|---|
| Admin | `admin@evaluate.test` | `admin123` | Admin · all departments |
| Supervisor | `supervisor@evaluate.test` | `supervisor123` | Supervisor · Service |
| Manager | `manager@evaluate.test` | `manager123` | Manager (view only) · all departments |
| Staff A–J | `staff.a@evaluate.test` … `staff.j@evaluate.test` | `staff123` | Staff · Service |
| Tech A, Tech B | `tech.a@evaluate.test`, `tech.b@evaluate.test` | `staff123` | Staff · Technician |
| Tech Lead | `tech.lead@evaluate.test` | `staff123` | Supervisor · Technician **and** Staff · Technician |

While mock data is on, the sign-in page has one-click **Test accounts** buttons, and **Test data** in the sidebar lists things to test with links, plus a **Switch account** row. Press **Reset mock data** there (or run `npm run db:seed`) to start again. The page and reset are off in production unless `ALLOW_MOCK_DATA=1` is set (it is set in the local `.env` for testing; remove it before real use).

## Notes

- **Database file:** the app uses `prisma/evaluate.db`. The old `prisma/dev.db` (from before the department redesign, old table layout) was kept untouched as a backup and is no longer used; delete it when you no longer need it.
- **Windows ARM64:** `prisma/schema.prisma` sets `engineType = "binary"` because Prisma has no ARM64 Windows library engine. Remove that line on x64 machines.
- **Production database:** set `provider = "postgresql"` in `prisma/schema.prisma` and point `DATABASE_URL` at Postgres (the proposal's plan).
- **Not built yet:** photo upload, the phone screens, password reset by e-mail, and a "Job orders" module for Technicians (add it in `src/lib/modules.ts` + its screens, then switch it on for the department).
