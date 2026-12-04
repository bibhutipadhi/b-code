# B CODE

**Speak Human. Reply Coder. 😂**

A messaging-first AI translator. Human → Coder wraps your exact text in complete source code for the selected programming language. Coder → Human explains code in your selected reply language. Generated snippets are never executed.

## Features

- WhatsApp-inspired, responsive chat interface with light/dark mode and four chat themes
- Exact-text, code-only Human → Coder conversion for the selected language and AI-powered Coder → Human explanations
- Python, Java, JavaScript, TypeScript, C, C++, C#, PHP, Ruby, Go, Rust, Kotlin, Swift, Dart, R, SQL, HTML, CSS, Bash, PowerShell, and Assembly
- Normal, Roast, Friendship, College, Relationship, and Office modes
- English, Hinglish (Romanized Hindi + English), and Hindi replies
- Editable local profile with display name, status, avatar colors, and an uploaded profile photo
- Conversation context, message editing and regeneration, favorites, search, sharing, and text export
- Token-streamed Gemini replies with a live typing indicator
- Device-local chat history by default; optional Supabase cloud backup
- Gemini API key stays on the server; request validation and per-IP rate limits. Exact-text Human → Coder conversion works without an API key.

## Local development

Requirements: Node.js 18 or newer.

1. Install all dependencies:

   ```sh
   npm run install:all
   ```

2. Configure Gemini on the server:

   ```sh
   cp server/.env.example server/.env
   ```

   Set `GEMINI_API_KEY` in `server/.env`. The API returns a clear setup error until a valid key is configured; it does not return a mock response.

3. Optional Supabase cloud history:

   - Create a Supabase project and enable anonymous sign-ins in its Auth settings.
   - Run [`server/schema.sql`](./server/schema.sql) in the Supabase SQL editor.
   - Copy `client/.env.example` to `client/.env.local`, then fill in the project URL and **anon/public** key.
   - Never put a Supabase service-role key or Gemini key in the client environment.

   If Supabase is not configured, history and saved jokes remain in browser local storage.

4. Start the frontend and API:

   ```sh
   npm run dev
   ```

   Open http://localhost:5173.

## Configuration

Server environment (`server/.env`):

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=8787
CLIENT_ORIGIN=http://localhost:5173
```

Client environment (`client/.env.local`, optional):

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Production

```sh
npm run build
npm start
```

The Express server serves `client/dist`. Set `GEMINI_API_KEY` in the hosting provider's secret environment. [`render.yaml`](./render.yaml) provides a Render web-service configuration. Configure `CLIENT_ORIGIN` only when serving the API cross-origin; same-origin production deployments do not need it.

## Deploy with Netlify

The Netlify configuration builds the Vite frontend as a static site and routes `/api/*` requests through an Express serverless function.

1. Push the project to a Git provider and import the repository in Netlify. Netlify reads [`netlify.toml`](./netlify.toml) for the build, publish directory, function, and API rewrite.
2. In the Netlify site environment settings, add `GEMINI_API_KEY` as a secret. Optionally set `GEMINI_MODEL`; do not add either variable to the client environment.
3. Trigger a deploy. The site health endpoint is available at `/api/health`.

## API

- `GET /api/health` — readiness and AI configuration status
- `POST /api/translate` — accepts a 500-character message, programming and reply languages, mode, translation direction, and up to 12 context messages

The translation API enforces a 12-request-per-minute in-memory limit per IP. For multi-instance deployments, place a shared rate limiter at the hosting edge or use a shared store.
