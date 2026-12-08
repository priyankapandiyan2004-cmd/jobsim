# JobSim: Job Simulation and Interview Training Portal

A four-round placement simulation: **Aptitude -> Programming -> Technical interview -> Maya HR interview**. Each round can be opened, scored and repeated independently.
Stack: HTML/CSS/vanilla JS, Node.js + Express, JWT + bcryptjs. Data uses an in-memory store by default.
All front-end libraries (Lucide, Chart.js, CodeMirror, jsPDF) and fonts are bundled in `public/vendor` and `public/fonts`, so the app needs no CDN.
The interface uses a responsive navy-and-cyan visual system with lightweight CSS motion and one shared assistant, Maya. She reuses the supplied transparent illustration on the dashboard, coach widget and voice interview; the browser adds subtle movement and facial overlays, not a rigged 3D character. Her expressions reflect saved scores (80%+ celebration, 60-79% encouragement, 40-59% reflection, below 40% supportive guidance); animations respect reduced-motion settings.

## 1. Install and run

```bash
cd jobsim-portal
npm install
npm start                   # http://localhost:5000
```

In VS Code, open this folder, install dependencies once with `npm install` in the integrated terminal, then press **F5** and choose **Run JobSim**. VS Code starts the server and opens the app in your browser.

The built-in questions, coding problems and default settings load automatically. Student accounts, answers, progress and results exist only in server memory and are cleared whenever the server restarts. No database or `.env` file is required for the default mode.

To enable an admin account, create a local `.env` file and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 8 characters), then start the server. The server generates a temporary JWT secret automatically in memory mode.

## 2. Optional MongoDB setup

MongoDB is optional. To use it instead of the default in-memory store:

1. Create a free cluster at https://cloud.mongodb.com.
2. **Database Access** -> add a database user (username + password).
3. **Network Access** -> add your IP address (or `0.0.0.0/0` for a demo only).
4. **Connect** -> Drivers -> copy the connection string and add a database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/jobsim?retryWrites=true&w=majority`
5. In `.env`, set `STORAGE_MODE=mongodb` and put the connection string in `MONGO_URI`. If the password has special characters (`@`, `#`, `/`), URL-encode them.
6. Set `JWT_SECRET` to a long random string, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## 3. How it works

| Round | What the student does | How it is scored (server-side) |
|---|---|---|
| 1 Aptitude | 20 random questions from a bank of 26 (quant / logical / verbal), 20-minute timer, auto-submit | Correct answers / total. Timer is enforced by the server. |
| 2 Programming | 5 random problems from 10; Java, JavaScript or Python; Run (sample tests) and Submit (all tests) | Share of test cases passed per problem; round score = average of best score per problem. Student clicks **Finish round**. |
| 3 Technical interview | 17 written questions | Rubric: 70% key-concept coverage + 30% completeness. Optional AI evaluation. |
| 4 Maya HR interview | Voice/video call or text interview with Maya; 15 role-based HR questions | Answer-specific evaluation out of 10 across relevance, completeness, clarity, confidence expressed in the answer, and examples. Maya gives feedback and asks a follow-up when useful; optional AI responses are labelled separately from rubric responses. |

* Pass mark defaults to **60%** and is editable by the admin (Admin -> Settings).
* All four rounds are available immediately and in any order. The server still enforces authentication, active attempts, scoring and saved histories; passing a round never unlocks or blocks another.
* A failed or passed round can be attempted again. Scores and attempt histories remain independent for each round.
* The final placement report is available after all four rounds have been passed; round entry and practice never depend on that report gate.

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
To enable AI-generated interview evaluation and responses, create a local `.env` from `.env.example`, set `AI_API_KEY` to an Anthropic API key, and optionally set `AI_MODEL`. The key is read only by the backend and must never be added to frontend code. No API key is bundled with JobSim. Without the key or when the AI service fails, Maya uses the transparent answer rubric to provide personalized feedback and relevant rule-based follow-ups; the interface labels that response as rubric-generated rather than pretending it came from AI.

The Maya HR interview offers a live camera/microphone call and a separate text-only start that needs no media permissions. Voice mode requests camera and microphone access when the call starts. The microphone control starts/stops listening, pauses do not stop the recording, and MediaRecorder captures audio while Chrome's Web Speech Recognition provides the live transcript. If browser recognition loses its network service, the recording can be sent to a configured server-side transcription provider. To enable that fallback, set `OPENAI_API_KEY` and optionally `STT_MODEL=gpt-4o-mini-transcribe` in the server `.env`; the key is never sent to the browser. Captured audio is uploaded only after browser recognition fails, only for an authenticated active HR attempt, and is limited to 8 MB. Without this key, a browser recognition failure is reported honestly and the candidate can retry or type; the app does not invent a transcript. The optional AI conversational response uses `AI_API_KEY`; rubric feedback and follow-ups remain clearly labelled and available without it. Maya's speech uses an English female voice identifiable by the browser; voice availability depends on the operating system and browser. Completing the last question submits the report automatically; **End interview** can submit a partial attempt. Both paths release camera and microphone tracks.

The original Maya illustration remains unchanged. The separate transparent sticker assets in `public/media/maya-stickers/` are used for the dashboard's four-round welcome and the HR room's current conversation state.

The homepage keeps the original muted intro video unchanged (the current MP4 runs about 10 seconds, despite the brief describing it as 5). Its optional five-second background loop is an original locally generated instrumental at `public/media/jobsim-corporate-loop.wav`; it loops seamlessly and stays synchronized with the video, starts only after the visitor enables it, remembers that choice for the current browser session, fades in/out, and pauses while Maya speaks.

## 5. Admin

Admins cannot be created from the public sign-up. In memory mode, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before starting the server; in MongoDB mode, run `npm run seed:admin`. Then sign in at `/admin.html`.
Admin can view students and round scores, manage aptitude / technical / HR questions and coding problems, and change the passing percentage, aptitude timer and question counts.
Technical/HR questions need at least 2 **rubric keywords**: the terms a good answer should mention.

## 6. Testing

```bash
npm start                 # in one terminal
npm test                  # in another: ~80 API checks
node tests/voice.js       # microphone capture lifecycle and audio-backup checks
```
For the in-memory mode, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before starting the server; the test process also needs those values. `npm test` registers a fresh user and exercises independent round starts, failed and repeated attempts, cross-user access and admin restrictions. In memory mode, test data disappears when the server stops.
`tests/judge0Mock.js` + `tests/judge0-check.js` verify the Judge0 integration with a local stand-in (see comments in those files).

Manual checklist: register -> open Round 4 directly -> open Aptitude, Technical and Programming in any order -> fail a round and verify the others remain accessible -> repeat a round and verify its independent attempt history -> pass all four -> final report PDF -> history shows every attempt -> log in as admin and see the student. For Maya HR, test text-only and voice answers, differentiated relevant/irrelevant answers, rubric feedback and follow-ups, AI response labeling when configured, camera/microphone permission handling, speech recognition, transcript retry, mute/camera controls, and media cleanup in Chrome. On the dashboard, verify Maya appears independently in both the welcome card and AI guide, and that her card peek remains responsive. On the homepage, enable/disable music, reload to check the session preference, and verify that it fades out when entering the portal and pauses during assistant speech.

## 7. Security notes

* Passwords hashed with bcrypt; JWT (8 h) required on all private routes; role is read from the stored user record, never from the request.
* Correct answers and hidden test cases are never sent before submission. Scores are computed only on the server; client-sent scores are ignored.
* Helmet with a same-origin Content-Security-Policy, rate limits on login/register and code runs, input validation and size limits.
* **Token storage limitation:** the JWT is kept in `localStorage`, so any XSS bug could steal it. The app escapes all user text and uses a strict CSP to reduce that risk. A production system would use `HttpOnly` secure cookies with CSRF protection.
* Never commit `.env`.

## 8. Common errors

| Problem | Fix |
|---|---|
| `MongoDB connection failed ... ENOTFOUND / ECONNREFUSED` | If using MongoDB, check `STORAGE_MODE=mongodb`, `MONGO_URI`, internet access and Atlas **Network Access**. |
| `bad auth` / `Authentication failed` | Wrong DB user/password in `MONGO_URI` (URL-encode special characters). |
| `JWT_SECRET is missing` | In MongoDB mode, set `JWT_SECRET` (16+ characters). Memory mode generates a temporary secret automatically. |
| Round says "No questions are available" | Built-in questions load automatically in memory mode. In MongoDB mode, run `npm run seed`. |
| Admin login fails | In memory mode, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before starting the server. In MongoDB mode, run `npm run seed:admin` after setting them. |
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
`services/scoringService.js` holds the round metadata, pass/fail and progress rules; `services/evaluationService.js` the interview rubric/AI; `services/codeExecutionService.js` the Judge0 client.
