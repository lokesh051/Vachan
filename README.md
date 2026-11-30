# Vachan

An English-first, responsive React workspace based on the supplied product PDF. No sample agreements are seeded. The interface uses the palette, typography, empty-state hierarchy and accessible modal direction from the OpenDesign reference (`voice-agreement-workspace-refresh-ac72`, `index.html`), adapted to the working React app. Hindi remains available from the language switch.

## Run

Requires Node.js 22.12+ (tested with Node 24).

```sh
npm install
npm run dev
npm test
npm run build
```

## Storage and privacy

- **Without login:** agreements, conversation notes and audio stay in this origin's IndexedDB (`vachan-guest-v1`). Guest agreement content is never sent to an API. Recording uses MediaRecorder, not browser speech recognition (which may send audio to an external provider).
- **With login:** Supabase Auth manages credentials; each user's documents are stored in Postgres with row-level security. Audio uses a private bucket with owner-only policies. Account documents are kept in memory, not cached in the guest database. Supabase persists authentication tokens in browser storage; it does not store the user's password there.
- Guest drafts never automatically migrate on registration/login. Signing out restores the separate guest workspace. Switching accounts remounts the workspace and discards the prior account's in-memory records.
- Guest storage is not an identity boundary: anyone using the same browser profile can see it. Clearing site data, using private browsing, changing origin or losing the device can remove access. Export important records. No claim of at-rest encryption is made.
- No analytics, external fonts or remote images are used. Guest interaction has no agreement-content network traffic. When configured, Supabase can still receive authentication/session requests.

## Enable real accounts

1. Create a Supabase project under your own account.
2. Run [the database migration](supabase/migrations/001_private_workspaces.sql) once in its SQL editor. It creates the private documents table, owner policies and private audio bucket. Do **not** turn off RLS or make the bucket public.
3. In Supabase Auth, enable email/password registration and email confirmation. Set production SMTP for reliable mail and adjust rate limits as needed.
4. Copy [.env.example](.env.example) to `.env.local` and set the project URL and **publishable** (or legacy anon) key. Never use a service-role key in a `VITE_` variable.
5. In Supabase Auth URL Configuration, set your production Site URL. Allow exact callback URLs for `http://localhost:5173/`, `http://127.0.0.1:5173/` (as needed) and your production origin. Only allow preview deployment URLs you trust.
6. Restart Vite after changing environment variables.

Registration, confirmation email, login, password reset and per-device logout use Supabase directly. Missing configuration displays an explicit setup notice; it never creates fake local accounts. Cloud storage errors are shown and never silently fall back to guest storage.

## Deploy on Vercel

1. Put this project in a repository and import it into Vercel. It is a static Vite app; no persistent Node server or filesystem storage is needed.
2. Use build command `npm run build`, output directory `dist` (also configured in [vercel.json](vercel.json)).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel's project environment settings. These are public browser credentials; database/bucket access is enforced by RLS, not key secrecy.
4. Apply the SQL migration and configure Supabase Auth redirect URLs before enabling production accounts. Redeploy after changing build-time environment variables.
5. Use HTTPS for microphone access. Audio uploads go directly to private Supabase Storage, not through Vercel function payloads. Limit: 15 minutes, 50 MB per recording.

Deployment and a live Supabase project are not automatically provisioned by this repository. Browser-local data from localhost does not follow users to a different domain.

## What works / what is not connected

- Real empty workspace, one mode selection, named participants, two-person recording-consent controls, actual local recording, typed notes, one agreed point per line, editable checklists, progress, search/filter, persistent save/delete, guest-data clearing, JSON and audio downloads.
- Recording stops at 15 minutes and tracks are released on stop, dialog close and account change. Permission failures do not produce a checklist. Recordings are not automatically checked for speech or background-noise quality.
- A personal review is labelled **Reviewed by you**, never “Confirmed by both.” Editing terms resets the review. Recorded consent is a self-reported in-person acknowledgement, not verified identity.
- **Not connected:** Sarvam/Claude transcription and extraction, voice prompts/read-back, invitations, independent second-party review/disputes, OTP signing and certified evidence packs. V-Agree is explicitly a formal **draft**, not a signed agreement. There are no fake “sent,” “signed” or “copied” actions.
- Guest browser-only privacy takes precedence over uploading audio to AI providers. Future AI functionality needs explicit upload consent and authenticated server-side endpoints; never expose provider secrets in frontend code.

## Validation

`npm test` checks real IndexedDB operations with `fake-indexeddb`, recording persistence, no guest network use, no seeded items, deletion, review invalidation, owner-scoped cloud requests and explicit errors. It does not validate a live Supabase service.

`npm run test:e2e` runs Playwright tests against a separate local Vite server. Install its browser with `npx playwright install chromium` first, or run `PLAYWRIGHT_CHROME=1 npm run test:e2e` to use an installed Google Chrome. Tests use isolated browser profiles, mocked Supabase endpoints and synthetic audio, never real credentials or microphone conversations. They cover registration, account switching, guest/cloud separation, mobile/Hindi layout, microphone denial, the 15-minute limit and persistence across refresh. The test server is stopped by the runner.

Before production, verify with two separate accounts and an anonymous session that table reads/updates/deletes and audio downloads cannot access another user's IDs or object paths. Test confirmation and password-reset emails on your actual domain. Review legal/privacy requirements before enabling real two-party signing.
