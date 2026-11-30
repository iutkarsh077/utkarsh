# AI Daily

The AI Daily app (`components/apps/ai-daily/`) shows one edition per day: AI &
tech news and IT job openings. Anyone can see the list of editions, but the
content unlocks only for email subscribers. A scheduled Claude task researches
each edition and publishes it through a key-protected API; nothing about an
edition is committed to the repo.

## Environment (Vercel → Settings → Environment Variables)

| Variable | Required | Notes |
|----------|----------|-------|
| `MONGODB_URI` | yes | Same database as the blog. Collections: `ai_daily_digests`, `ai_daily_subscribers`. |
| `MONGODB_DB` | no | Default `portfolio_blog`. |
| `SMTP_USER` | yes, for subscriptions | Your Gmail address. |
| `SMTP_PASS` | yes, for subscriptions | A Gmail **app password** (Google Account → Security → 2-Step Verification → App passwords). Not your normal password. |
| `SMTP_HOST` / `SMTP_PORT` | no | Default `smtp.gmail.com` / `465`. |
| `MAIL_FROM` | no | Default `"Utkarsh's AI Daily" <SMTP_USER>`. |
| `AI_DAILY_API_KEY` | no | Key for publishing. Falls back to `BLOG_API_KEY`, so one secret can cover both. At least 32 characters. |
| `AI_DAILY_SITE_URL` | no | Base URL used in email links. Default: `siteConfig.url`. |

Without SMTP the app still lists editions, but subscribing returns
"Subscriptions aren't open yet", so the gate can't be passed.

Gmail sends up to about 500 emails a day from a normal account. Past that, move
`SMTP_*` to a provider such as Resend, Brevo or Amazon SES; no code changes are needed.

## How the gate works

1. A visitor enters their email → `POST /api/ai-daily/subscribe` stores a
   pending subscriber and emails a confirmation link (valid 3 days).
2. The link (`GET /api/ai-daily/confirm?token=…`) activates the subscriber,
   sets an `httpOnly` cookie `ai_daily_access` (400 days) and redirects to
   `/ai-daily?subscription=confirmed`.
3. `GET /api/ai-daily/{date}` returns the edition only when that cookie belongs
   to an active subscriber; otherwise 401 and the app shows the subscribe card.
   The blurred rows behind the card are placeholders, not real content.

A returning subscriber on a new device enters the same email and gets a fresh
link. Each device keeps its own token (the newest 10 are kept). Tokens are
stored as SHA-256 hashes. The confirmation link can be opened more than once
before it expires, because mail scanners often open links before the reader does.

## API

### `GET /api/ai-daily`
Public. `{ digests: AiDailyDigestSummary[], subscribed, configured, mailConfigured }`.
Summaries have the date, headline and counts, no content.

### `GET /api/ai-daily/{YYYY-MM-DD}`
Subscribers only. `{ digest }`, or 401.

### `POST /api/ai-daily`
Private. `Authorization: Bearer <AI_DAILY_API_KEY or BLOG_API_KEY>`. Inserts or
replaces the edition for `date`. **Subscribers are not emailed by default**; set
`"notify": true` to email active subscribers (once per date).

```json
{
  "date": "2026-11-30",
  "headline": "Qwen4 Max lands; India tech openings hit a record",
  "summary": "One or two sentences on the day.",
  "news": [
    {
      "title": "Alibaba releases Qwen4 Max",
      "summary": "One or two sentences in our own words.",
      "url": "https://source.example/article",
      "source": "Source name",
      "category": "models"
    }
  ],
  "jobs": [
    {
      "title": "AI Engineer",
      "company": "Acme",
      "location": "Bengaluru",
      "url": "https://acme.example/careers/123",
      "experience": "3–5 yrs",
      "salary": "₹18–25 LPA",
      "remote": false
    }
  ],
  "notify": false,
  "resendEmail": false
}
```

- `date` defaults to today in IST. `category`: `models` | `tools` | `research` | `business` | `tech`.
- Up to 40 news items and 60 jobs. Items without a title or an http(s) URL
  (or jobs without a company) are skipped and listed in `skippedItems`.
- `notify` defaults to `false` (no email). `notify: true` emails active subscribers
  once per date; add `resendEmail: true` to email a date again.
- Returns `201` (new) or `200` (replaced) with `{ ok, date, news, jobs, skippedItems, email }`.

### `DELETE /api/ai-daily/{YYYY-MM-DD}`
Private, same header.

### `GET|POST /api/ai-daily/unsubscribe?token=…`
GET shows a confirm button (so link scanners can't unsubscribe anyone); POST
unsubscribes. Emails also carry `List-Unsubscribe` one-click headers.

## Publishing via GitHub Actions

`.github/workflows/publish-ai-daily.yml` takes a `repository_dispatch` event of
type `publish-ai-daily` with the edition as `client_payload.digest`, and POSTs it
to `/api/ai-daily` with the `AI_DAILY_API_KEY` (or `BLOG_API_KEY`) repository secret:

```bash
jq -n --slurpfile d digest.json '{event_type:"publish-ai-daily", client_payload:{digest:$d[0]}}' \
  | gh api repos/iutkarsh077/utkarsh/dispatches --input -
```

`client_payload` may have at most 10 top-level properties, so the whole edition goes under one `digest` key. Keep editions compact (short summaries, the caps above).

## The scheduled task

A scheduled Claude task runs every 3 days at about 3:35 AM IST (on the 3rd, 6th,
9th … 30th of each month). It searches the web for the AI and tech news since the
last edition and for new IT job openings in India and remote,
writes short summaries in its own words with links to the sources, and sends
the dispatch above. To change what it covers, edit the scheduled task's prompt
in Claude, not this repo.
