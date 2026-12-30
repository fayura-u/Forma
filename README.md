# Forma

Forma is an architecture journal with two entrances. The cover opens the latest featured building. The issue index and project search let a reader find older work directly. The site and its read-only API run together in one Node process.

## Run it on Windows

Use Node.js 24.12 or newer. From the Forma directory in PowerShell, run the following on a fresh checkout. Skip the first two commands if dependencies and `.env` are already in place.

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

Open [the cover](http://127.0.0.1:3100/), [the project index](http://127.0.0.1:3100/projects) or [past issues](http://127.0.0.1:3100/issues). Press Ctrl+C to stop. Restart after editing `.env`. If port 3100 is busy, change `PORT` and use the new port in each link.

With a blank `DATABASE_URL`, the server starts a temporary PGlite database with two issues and four fictional projects. Every restart resets the demo. The site uses local fonts and photos, so no external requests or paid API calls are required. The demo engine is a development dependency. Production mode requires PostgreSQL.

## Reading the journal

- Swipe across the cover, press the left and right arrows or use the paging links to move between issues. Select a title to read its project. Open the corner control for the full uncropped photograph.
- Press `/` or use the search icon to look up buildings. Escape closes the current dialog. Index filters persist in the URL. The article's related projects section offers a side-by-side comparison with a shareable URL.
- Local preview photography comes from the three supplied Pexels JPEGs in the root. [Photo mappings and credits](src/demo-photos.ts) associate 26812642 with House Among Pines, 18950082 with Rain Court and 14686150 with Canopy Room. These photographs illustrate fictional entries. The captions do not identify the actual buildings. Narrow Atrium uses a text-only layout.
- The live database and the JSON API only use cleared records in `forma.media`. When you set `DATABASE_URL`, the local photos are disabled, even if you seed the sample stories. Check usage rights and attribution before publishing. Add optimized web-size photos as cleared database records for production.

## Design references

The [Refero style reference](https://styles.refero.design/style/16be276a-d8ce-484e-8f7a-cbbb09f717f7) informed the indigo and bone palette and the contrast between display and technical type. [Divisare's atlas](https://divisare.com/) informed the thematic issues. [ArchDaily's project listings](https://www.archdaily.com/projects) informed the compact project facts. [Made by ON's Dezeen case study](https://madebyon.com/case-studies/dezeen/) informed the connection between archive search and related reading.

## Motion

The journal serves GSAP and Anime.js from local dependencies. [Motion](web/motion.js) controls the indigo cover panels, word reveals, issue numbers, photo framing and staggered archive entries. [Journal interactions](web/journal.js) keep the masthead in place during cover changes and restore the selected cover on browser Back or Forward. On desktop, move across the cover to see the reading guide, or hover a project row to see its photograph.

With reduced motion enabled, the site skips the animation libraries and uses regular links. Changing the preference during a transition clears the temporary layers. Neither mode intercepts scrolling. The photo viewer and search also work without animation.

## Credentials

The project root contains an ignored `.env` for local secrets. A fresh checkout includes only the blank template. Environment variables already set in your terminal take precedence. This folder may sync through OneDrive. If you want secrets to stay off synced storage, leave the file blank and supply the variables through your local secret manager or shell. Keep secrets out of screenshots, chat, Git, browser code and public environment variables.

| Name | Needed for | Where to get it |
| --- | --- | --- |
| `DATABASE_URL` | Persistent issues, project data and saved recommendations | [Neon Console](https://console.neon.tech/) → project → Connect |
| `OPENAI_API_KEY` | Optional offline semantic indexing only | [OpenAI API keys](https://platform.openai.com/api-keys) → Create new secret key |
| `PORT` | Local HTTP port, defaults to 3100 | Set locally |

### 1. Make the journal persistent

1. Create a PostgreSQL project called **Forma** in [Neon](https://console.neon.tech/). Choose a region close to where the backend will run. Use a separate development branch or empty database for experiments.
2. Click **Connect**. Select the branch, database and owner role. Leave connection pooling enabled. Copy the entire PostgreSQL connection string, including its query parameters. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
3. In `.env`, replace the existing blank value with `DATABASE_URL="paste-the-whole-postgresql-URL-here"`. You do not need a Neon management API key.
4. Stop the demo server. Run the migration once per database and after pulling new migrations. This creates the Forma schema and enables [pgvector](https://neon.com/docs/extensions/pgvector). It requires a role with permission to create the schema and extension.

```powershell
npm.cmd run db:migrate
```

5. For an **empty development journal only**, optionally run `npm.cmd run db:demo`. This inserts the fictional entries into the selected database. Skip this for real content. The script refuses an existing journal. Changing databases does not transfer the temporary demo.
6. Run `npm.cmd run dev` and check [health](http://127.0.0.1:3100/health). Expect `{"ok":true}`. An empty journal returns `{"data":null}` at the cover API endpoint.

Any compatible PostgreSQL installation with pgvector is also usable. There is no dependency on a Neon-specific data API.

### 2. Optionally add semantic recommendations

The default related-project ranking uses shared materials, themes, building type and architect. Search itself uses PostgreSQL full-text search. Both work without an AI key.

1. Set up a dedicated project in the OpenAI API platform. [Check billing and available credits](https://platform.openai.com/settings/organization/billing/overview). API usage has its own billing. [Quickstart](https://developers.openai.com/api/docs/quickstart)
2. [Create a secret key](https://platform.openai.com/api-keys) for that project with permission to call embeddings. Save it immediately to `OPENAI_API_KEY` in the local environment. Only the indexing job needs it.
3. With a persistent journal configured, preview the next batch. This reads PostgreSQL only.

```powershell
npm.cmd run ai:index
```

4. If the listed projects are approved for external processing, run the following **billable** command. It calls [OpenAI embeddings](https://developers.openai.com/api/docs/guides/embeddings) once per nonempty batch.

```powershell
npm.cmd run ai:index -- --apply
```

Each run processes up to 25 published projects. It sends up to 1,800 characters per project from the title, architect, city, country, typology, materials, themes and summary. Photos, full story text, coordinates, reader searches and drafts stay out of the request. The job saves 512-dimensional vectors from `text-embedding-3-small` and skips unchanged inputs. Repeat the preview to check for remaining work. Changes to indexed fields automatically switch affected matches back to metadata ranking until the next run.

Reader requests never call OpenAI. There is no scheduled job, automatic credit purchase or background indexing in the application.

## Read API

All routes accept GET. Lists return `data` and `next_offset`. Pass that offset to retrieve the next page. A null offset marks the end. The default page size is 20 and the maximum is 50.

| Route | Result |
| --- | --- |
| `/health` | Checks the archive view |
| `/api/v1/cover` | Latest published issue with a published feature, or null |
| `/api/v1/issues` | One cover per published issue with a visible feature, newest first |
| `/api/v1/projects?issue=thresholds` | Entries from a past issue |
| `/api/v1/projects?q=courtyard&country=Japan` | Search combined with exact filters |
| `/api/v1/projects/house-among-pines` | Project, full story, source and cleared media |
| `/api/v1/projects/house-among-pines/related` | Up to four other projects, each with a match method |

Project filters include `q`, `country`, `year` (completion), `type`, `material`, `theme`, `issue`, `limit` and `offset`. Combine them with `&`. All words in a keyword query must match. This is lexical search without translation or natural-language interpretation. Lists exclude the full story. Cover images may be null.

## Architecture and editorial workflow

- Node runs TypeScript directly. `src/server.ts` routes the JSON API and the website. `src/website.ts` loads the archive data for the HTML templates in `src/journal.ts`. CSS and browser enhancements live in `web/`. Browsing the index, comparing projects and reading articles work without client-side JavaScript.
- PostgreSQL handles the archive, keyword index and related projects through `pg`. The site serves Inter, IBM Plex Mono, GSAP and Anime.js locally. The in-memory test database uses the same SQL migrations.
- The initial schema lives in [db/migrations/001_archive.sql](db/migrations/001_archive.sql). Add new numbered SQL files for changes. The migration runner records applied filenames.
- Editors currently use SQL. See [db/demo.sql](db/demo.sql) for example inserts. Create an issue, insert its projects, mark one as featured, and set publication timestamps. Leave a timestamp null to keep an entry in draft. The archive requires both timestamps to be due. An issue without a published feature does not appear in the issue index, although its published projects are searchable.
- Use lowercase material and theme tags. Only enter coordinates approved for publication. Store media files separately and enter their HTTPS URLs, credits, alt text and rights records in `forma.media`. Keep `cleared` false until publishing rights are confirmed. The first cleared photo by position supplies the cover image.
- The HTTP API has no write endpoints. Before public deployment use separate database credentials for migrations, indexing and read-only serving. Set `NODE_ENV=production` and configure the server host for the deployment environment. The default bind address is loopback. The project has no authentication, CMS, upload service or hosting configuration yet.
- A photo CDN, maps, member accounts and a CMS can follow actual content and editorial needs. None require credentials for this version.

## Verify

Run `npm.cmd run check` for type checking and database-backed tests. Tests use a separate temporary database and mocked embedding responses. They never contact your configured database or an AI provider.

With the local demo running, run `npm.cmd run test:browser` in a second terminal. This uses Playwright with installed Chrome. Override `FORMA_URL` or `BROWSER_CHANNEL` for a different host or browser channel. The checks use the fictional demo entries.
