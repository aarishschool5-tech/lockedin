# LockedIn

Mobile-first fitness competition app: React + TypeScript + Vite + Tailwind v4, Supabase backend, hosted on GitHub Pages.

## First-time setup (do this before running the app)
1. `npm install`
2. If `.env.local` doesn't exist, copy `.env.production` to `.env.local` (it holds the public Supabase URL/key and VAPID public key; without it the app only runs in demo mode).

## Running it in the side panel
Start the dev server with the preview tool using the `lockedin` entry in `.claude/launch.json` (port 5179). Vite hot-reloads, so edits show up in the side panel right away. Tap "Try the demo" on the welcome screen to look around without an account.

## Working together
- Two people edit this repo. Always `git pull` before starting work.
- Every push to `main` deploys to the live site (GitHub Actions → GitHub Pages) within about a minute, so run `npm run build` first and only push working code.
- Supabase (database, `send-push` edge function, secrets) is managed in the Supabase dashboard, not from this repo. SQL in `supabase/` is run by hand in the SQL Editor.
- Never commit secrets (service_role key, VAPID private key, CRON_SECRET).
