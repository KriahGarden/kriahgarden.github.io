# Kriah Garden

Kriah Garden is a family-centered Hebrew reading practice app. A parent account can manage multiple child profiles; children use a shared device and do not need email accounts.

## Local development

1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Apply `supabase/migrations/20261227000000_initial_schema.sql` to your Supabase project.
4. In Supabase Auth settings, set the site URL to `https://kriahgarden.github.io` and allow that URL plus `http://localhost:5173` as redirect URLs.
5. Run `npm ci`, then `npm run dev`.

The browser app uses only the Supabase publishable/anon key. Never put the Supabase service-role key or database password in `.env`, GitHub variables, or browser code.

## Supabase and GitHub Pages

The migration creates child profiles, item reviews, and practice sessions with Row Level Security. Every record belongs to the authenticated parent; policies prevent one family from reading or editing another family's records.

For the Pages workflow, add these **repository variables** under Settings → Secrets and variables → Actions → Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Push to `main` or run the `Deploy Kriah Garden` workflow manually. The app can build without Supabase values, but displays a setup notice and does not create local-only accounts or pretend that progress is saved.

## Hebrew audio

The app uses a Hebrew voice supplied by the device/browser and will not substitute an unrelated language. If there is no Hebrew voice, children can still practice by tapping answers. Parent voice setup includes Android, iOS/iPadOS, macOS, and Windows guidance. A hosted generated voice pack can be added later if exportable source assets or an approved TTS provider are available.

## Learning stages

The app includes Aleph Beis, nekudos, syllables, words, phrases, and dikduk practice. Sessions mix listening, building, silly-pot, copycat, memory, read-aloud, and picture-meaning activities where appropriate. Each reviewed item counts toward the 25-review mastery threshold for automatic stage advancement.
