# Blog

The Blog app (`components/apps/blog/`) shows posts stored in MongoDB. Posts are
published over HTTP with a secret key, so nothing about a post lives in the repo.

## Environment

| Variable | Required | Notes |
|----------|----------|-------|
| `MONGODB_URI` | yes | Atlas connection string. Use a database user that can only read/write the blog database. |
| `MONGODB_DB` | no | Database name. Default `portfolio_blog`. Posts go in the `posts` collection. |
| `BLOG_API_KEY` | yes, to publish | Random string, at least 32 characters. Writes are disabled when it is missing or shorter. |

Without `MONGODB_URI` the site still builds and the Blog app shows an empty state.

On Atlas, allow connections from Vercel: Network Access → add `0.0.0.0/0`
(Vercel functions have no fixed IPs), and rely on the database user's
password and limited role for protection.

## API

### `GET /api/blog`
Public. Published posts (newest first) without bodies:
`{ posts: BlogPostSummary[], configured: boolean }`.

### `GET /api/blog/{slug}`
Public. One post including `content` (markdown). 404 if missing.

### `POST /api/blog`
Private. Header `Authorization: Bearer <BLOG_API_KEY>` (or `x-blog-api-key`).

```json
{
  "title": "React Server Components, explained",
  "content": "## Markdown body\n\nAt least 200 characters…",
  "category": "web-dev",
  "tags": ["react", "nextjs"],
  "emoji": "⚛️",
  "excerpt": "Optional; derived from the content when omitted.",
  "slug": "optional-explicit-slug",
  "publishedAt": "optional ISO date; future dates stay hidden until then"
}
```

- `category`: `ai` | `web-dev` | `tech-news` | `dsa` | `projects` (default `web-dev`).
- Slug is derived from the title when omitted; a clash gets `-2`, `-3`… appended.
  An explicit slug that already exists returns 409.
- Returns `201 { ok, slug, url, publishedAt }` and revalidates `/blog`,
  `/blog/{slug}` and the sitemap.
- Writes are rate-limited to 10 per minute per IP.

### `DELETE /api/blog/{slug}`
Private, same header. Removes a post.

## Example

```bash
curl -X POST https://utkarsh-human.vercel.app/api/blog \
  -H "Authorization: Bearer $BLOG_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title":"Hello","content":"…","category":"projects"}'
```

## Publishing via GitHub Actions

`.github/workflows/publish-blog-post.yml` publishes a post without storing it in
the repo. Send a `repository_dispatch` event with the post as `client_payload.post`:

```bash
gh api repos/iutkarsh077/utkarsh/dispatches \
  -f event_type=publish-blog-post \
  -F 'client_payload[post][title]=Hello' ...
```

The workflow reads the `BLOG_API_KEY` repository secret (Settings → Secrets and
variables → Actions) and POSTs to `/api/blog`. Set the optional `BLOG_SITE_URL`
repository variable to publish somewhere other than the production site.

## Rendering

- `/blog` and `/blog/{slug}` are ISR pages (5 min) with a server-rendered,
  visually hidden copy of the content for crawlers plus the interactive shell.
- Markdown is rendered with `react-markdown` + `remark-gfm`; raw HTML in posts
  is not rendered.
- Selected post is per-tab view state (`sessionStorage`, cleared on close);
  the post list is cached in `sessionStorage` for instant reopen.

## Search and AI discoverability (SEO / AEO)

- `robots.txt` explicitly allows AI crawlers and assistants (GPTBot, OAI-SearchBot,
  ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot,
  Google-Extended, …). Keep that list in `app/robots.ts` current.
- `/llms.txt` is a markdown map of the site and every post; `/llms-full.txt` holds
  the full text of recent posts. Both follow https://llmstxt.org.
- `/blog/{slug}.md` serves a post as clean markdown (rewritten to `/blog-md/{slug}`,
  `noindex`, canonical link header to the HTML page).
- `/rss.xml` is an RSS 2.0 feed linked from the blog pages.
- Post pages ship `BlogPosting`, `BreadcrumbList` and, when the post has a
  `## FAQ` section with `###` questions, `FAQPage` JSON-LD (`lib/blog/seo.ts`),
  plus a semantic server-rendered HTML copy of the article.
- Publishing or deleting a post revalidates all of the above.
