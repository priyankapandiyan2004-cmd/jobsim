# JobSim: Job Simulation and Interview Training Portal

A four-round placement simulation: **Aptitude -> Coding -> Technical interview -> HR interview**.
Stack: HTML/CSS/vanilla JS, Node.js + Express, MongoDB Atlas + Mongoose, JWT + bcryptjs.
All front-end libraries (Lucide, Chart.js, CodeMirror, jsPDF) and fonts are bundled in `public/vendor` and `public/fonts`, so the app needs no CDN.

## 1. Install and run

```bash
cd jobsim-portal
npm install
cp .env.example .env        # Windows: copy .env.example .env
# edit .env (see section 2), then:
npm run seed                # loads questions + coding problems (safe to run again)
npm run seed:admin          # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm start                   # http://localhost:5000
```

## 2. MongoDB Atlas setup

1. Create a free cluster at https://cloud.mongodb.com.
2. **Database Access** -> add a database user (username + password).
3. **Network Access** -> add your IP address (or `0.0.0.0/0` for a demo only).
4. **Connect** -> Drivers -> copy the connection string and add a database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/jobsim?retryWrites=true&w=majority`
5. Put it in `.env` as `MONGO_URI`. If the password has special characters (`@`, `#`, `/`), URL-encode them.
6. Set `JWT_SECRET` to a long random string, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## 3. How it works

| Round | What the student does | How it is scored (server-side) |
|---|---|---|
| 1 Aptitude | 20 random questions from a bank of 26 (quant / logical / verbal), 20-minute timer, auto-submit | Correct answers / total. Timer is enforced by the server. |
| 2 Coding | 5 random problems from 10; Java, JavaScript or Python; Run (sample tests) and Submit (all tests) | Share of test cases passed per problem; round score = average of best score per problem. Student clicks **Finish round**. |
| 3 Technical interview | 17 written questions | Rubric: 70% key-concept coverage + 30% completeness. Optional AI evaluation. |
| 4 HR interview | 15 written questions | Rubric: relevance 30, completeness 30, communication 25, examples 15. Optional AI evaluation. |

* Pass mark defaults to **60%** and is editable by the admin (Admin -> Settings).
* Round *n+1* unlocks only when the **backend** has recorded a qualifying score for round *n*. Every round API re-checks this, so editing frontend values or calling the API directly does not bypass it.
* A failed round shows feedback and can be retaken; the next round stays locked. Every attempt is kept in history.
* After all four rounds are passed, `/results.html?final=1` shows the final report (overall = average of the four best scores) with **Download PDF** and **Print**.

## 4. Optional services (leave blank to use the built-in fallbacks)

### Judge0 (real code execution)
Set in `.env`, then restart:
```
JUDGE0_API_URL=https://judge0-ce.p.rapidapi.com   # or your self-hosted URL
JUDGE0_API_KEY=your_key
JUDGE0_API_HOST=judge0-ce.p.rapidapi.com          # RapidAPI only. Use "self-hosted" for a self-hosted server that needs no RapidAPI headers
```
Code is sent to Judge0 from the server only (CPU limit 5 s, memory 128 MB). Keys never reach the browser.
**Without these settings the app runs in DEMO mode**: code is *not executed*; every page says so; a basic static check (code reads input and prints something) decides a provisional score. The round and final report record that demo mode was used.

### AI evaluation (interviews)
Set `AI_API_KEY` (Anthropic API) and optionally `AI_MODEL`. Without it, the transparent rubric is used. Each result states which method was used. If the AI call fails, the rubric is used automatically and the result says so.

## 5. Admin

Admins cannot be created from the public sign-up. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, run `npm run seed:admin`, then sign in at `/admin.html`.
Admin can view students and round scores, manage aptitude / technical / HR questions and coding problems, and change the passing percentage, aptitude timer and question counts.
Technical/HR questions need at least 2 **rubric keywords**: the terms a good answer should mention.

## 6. Testing

```bash
npm start                 # in one terminal
npm test                  # in another: ~80 API checks (needs seeded DB + admin)
```
`npm test` registers a fresh user and walks all four rounds, including failed attempts, locked-round attacks, cross-user access and admin restrictions. It writes test users to your database; use a development database.
`tests/judge0Mock.js` + `tests/judge0-check.js` verify the Judge0 integration with a local stand-in (see comments in those files).

Manual checklist: register -> dashboard shows R1 unlocked, R2-R4 locked -> fail R1 (answer wrong) -> R2 still locked -> retake and pass -> coding -> technical -> HR -> final report PDF -> history shows every attempt -> log in as admin and see the student.

## 7. Security notes

* Passwords hashed with bcrypt; JWT (8 h) required on all private routes; role is read from the database, never from the request.
* Correct answers and hidden test cases are never sent before submission. Scores are computed only on the server; client-sent scores are ignored.
* Helmet with a same-origin Content-Security-Policy, rate limits on login/register and code runs, input validation and size limits.
* **Token storage limitation:** the JWT is kept in `localStorage`, so any XSS bug could steal it. The app escapes all user text and uses a strict CSP to reduce that risk. A production system would use `HttpOnly` secure cookies with CSRF protection.
* Never commit `.env`.

## 8. Common errors

| Problem | Fix |
|---|---|
| `MongoDB connection failed ... ENOTFOUND / ECONNREFUSED` | Check `MONGO_URI`; internet access; Atlas **Network Access** allows your IP. |
| `bad auth` / `Authentication failed` | Wrong DB user/password in `MONGO_URI` (URL-encode special characters). |
| `JWT_SECRET is missing` | Create `.env` from `.env.example` and set `JWT_SECRET` (16+ chars). |
| Round says "No questions are available" | Run `npm run seed`. |
| Admin login fails | Run `npm run seed:admin` after setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ chars). |
| Coding page shows DEMO banner | Judge0 is not configured (section 4). Expected behaviour. |
| `Too many attempts` | Rate limit; wait a few minutes (tune `AUTH_RATE_LIMIT`, `CODE_RATE_LIMIT`). |
| Port in use | Change `PORT` in `.env`. |
| "Session expired" | Token lasted 8 h; log in again. |

## 9. Folder structure

```
config/ models/ controllers/ routes/ middleware/ services/ seed/ tests/
public/  (html pages, css/style.css, js/, vendor/, fonts/)
server.js  package.json  .env.example  .gitignore
```
`services/scoringService.js` holds all pass/fail and unlocking rules; `services/evaluationService.js` the interview rubric/AI; `services/codeExecutionService.js` the Judge0 client.
