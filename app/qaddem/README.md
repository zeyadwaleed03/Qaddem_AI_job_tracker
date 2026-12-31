# Qaddem local workspace

Qaddem runs a Next.js frontend, NestJS core, PostgreSQL 17 and Prisma 7 in a local Compose project separate from the Express VM. The private workspace supports password and configured Google sign-in, the application board and list, versioned CV PDFs with English and Arabic text previews, and opt-in offline AI coaching with a keyword comparison fallback. Keep data synthetic through the recovery and privacy release checks.

See the [roadmap review](../../docs/ROADMAP.md#open-qaddem-pull-requests) for offline CV matching and public-account rehearsal on their respective PR branches.

## Start and verify

From the repository root, with Docker Engine and Compose installed, run

```sh
docker compose -f app/qaddem/docker-compose.dev.yaml up --build --wait
```

Open [Qaddem](http://localhost:3000). The home route sends signed-out users to `/login` and signed-in users to `/applications`. The **More** menu opens the dashboard and feature pages. AI Coach supports offline and keyword comparisons, while Discovery and Notifications remain previews. Only the web container publishes a port, bound to IPv4 loopback. The web server routes [core health](http://localhost:3000/api/healthz) to core:3001 over the project network. [Web health](http://localhost:3000/healthz) is independent.

Run the integration tests with Node.js 22 from the workspace directory, then stop the stack when finished.

```sh
cd app/qaddem
node --test checks/smoke.mjs
node --test checks/persistence.mjs
docker compose -f docker-compose.dev.yaml down
```

The build installs from the locked workspace, generates Prisma Client, type-checks and compiles both apps. It uses a shared local development image definition with separate non-root processes. Rerun the start command after source edits. Startup needs no credentials, cloud services or VM configuration. The private workspace requires a provisioned owner.

## Password sign-in

Provision the single owner from a terminal in app/qaddem/ after startup. The command prompts for email and password, hides password entry and passes the values over standard input. Use at least 12 characters. Self-service signup is disabled by default.

```sh
python3 -c 'import getpass,json; print(json.dumps({"email":getpass.getpass("Owner email: "), "password":getpass.getpass("Password: ")}))' | docker compose -f docker-compose.dev.yaml exec -T core node apps/core/dist/auth/provision.js
```

Sign in at http://localhost:3000. This is the default expected origin. If you previously set PUBLIC_ORIGIN to another address, unset it or update it to http://localhost:3000 before starting Compose. The protected workspace provides real Applications, Documents and AI Coach workflows; discovery and notifications remain planned previews. Sessions expire after eight hours and logout revokes the current session. Login allows five attempts per minute across the single local core process. This limiter resets on restart. For a hosted deployment, configure PUBLIC_ORIGIN to the HTTPS origin and enforce an appropriate shared or edge rate limit before public exposure.

The sign-in form displays the API's authentication errors, including the expected application address when an origin is rejected (403), incorrect credentials (401) and rate limits (429). Use the exact address shown in the origin error. Unexpected server and network failures appear with safe messages. Credentials and owner records are excluded from login logs.

The persistence suite also provisions a synthetic owner in an isolated test project and verifies login, logout, expiry, rate limiting, origin checks, anonymous rejection and duplicate provisioning. Google OAuth is available when configured. The test suite uses a fake Google provider and synthetic owner. Live verification requires your own Google OAuth client.

## Google sign-in (Task 1.5)

The owner confirmed private Google sign-in on the local origin. Verify the callback for each origin you configure.

Create an OAuth web client using the [Google Auth Platform](https://support.google.com/cloud/answer/15544987). Use a project with no billing account and only the `openid` and `email` scopes. In Google Cloud Console, open Google Auth Platform, configure the app name and audience, then choose Clients → Create client → Web application. For an external app in testing mode, add your owner Google account as a test user. Personal mode is also suitable if available for your account. Register `http://localhost:3000` as the authorized JavaScript origin and `http://localhost:3000/api/auth/google/callback` as the authorized redirect URI. Copy the Client ID and Client secret when Google displays them. Keep the integration disabled if the account requires billing or is ineligible.

From the repository root, copy the empty template once and edit the ignored file locally with your own values. Avoid pasting credentials into chat, logs or tracked files.

```sh
umask 077
cp -n app/qaddem/.env.example app/qaddem/.env
chmod 600 app/qaddem/.env
nano app/qaddem/.env
unset GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET PUBLIC_ORIGIN
docker compose --env-file app/qaddem/.env -f app/qaddem/docker-compose.dev.yaml up --build --wait
```

Check [Google status](http://localhost:3000/api/auth/google/status) for `{"enabled":true}`. Sign in, open `/settings`, and select **Link Google account** with the matching Gmail or verified Google Workspace identity. Sign out, then use Continue with Google on `/login`. The server verifies the Google ID token signature, audience, expiry, issuer, nonce and verified email. PKCE, a short-lived browser-bound state and a one-use database record protect the callback. Account linking uses the existing session and its expiry, so concurrent logout cannot restore access. The linked Google subject identifies the owner on subsequent logins. Both sign-in methods create a PostgreSQL session for the same owner. No Google access or refresh token is retained. Missing client settings show a disabled Google button with a setup message. Compose injects the credentials only into core, and shell overrides take precedence over the file. Password sign-in remains available.

For public hosting, set the exact HTTPS PUBLIC_ORIGIN and register its matching callback. Public signup and recovery are available for local PB1 rehearsal. The live Google smoke test requires your configured client.

## Local public beta rehearsal (PB1)

Use synthetic accounts. From the repository root, start the loopback signup stack with Mailpit.

```sh
make app-beta
```

Select **Sign up** next to **New to Qaddem?** at the bottom of the [sign-in page](http://localhost:3000/login), enter matching passwords, and copy the verification code from [Mailpit](http://localhost:8025). Choose **Continue with Google** below the signup fields to start Google signup directly. **Forgot password?** is below the password field on sign-in. Mailpit captures email-and-password signup and recovery codes. The Google callback creates or links an account directly for a matching eligible Gmail or verified Google Workspace identity. Use email and password for addresses hosted elsewhere. Mailpit stores the messages locally. Use the persistence suite for both Google branches with a fake provider. The optional live Google callback uses the Google settings above. Returning Google users sign in with their linked Google identity.

With Chrome installed, run `node checks/signup-browser.mjs` while the local beta stack and Mailpit are running. The check uses a fresh synthetic mailbox to exercise password guidance, confirmation, and email verification.

Run `make app-beta` from the intended checkout after switching branches or editing source. It rebuilds from that checkout, enables signup, and starts Mailpit. Plain Compose startup defaults to private access even with `--build`. The enrollment switch only works on an HTTP loopback origin. Turn it off by recreating core with `QADDEM_LOCAL_BETA=0`. Previously enrolled accounts can still sign in. Before any self-service accounts exist, the [rehearsed rollback](apps/core/prisma/rollbacks/202612290001_public_identity.sql) can restore private enrollment in a stopped, backed-up rehearsal database. The rollback refuses databases with self-service accounts. Use the enrollment switch to pause further account creation after rehearsal.

## PostgreSQL and migrations

Compose starts PostgreSQL without a network interface or TCP listener. The database uses a named data volume. Normal `docker compose -f docker-compose.dev.yaml down` keeps it. Removing the data volume destroys local records.

The [initialization SQL](database/init.sql) runs when the database volume is empty. A separate one-shot service runs `prisma migrate deploy` before core starts. An exited migrate container with status 0 is expected. Add new migrations under [apps/core/prisma/migrations](apps/core/prisma/migrations/) and grant runtime access explicitly on new tables. Never edit an applied migration.

Only core and migrate mount the PostgreSQL socket as clients. PostgreSQL authenticates Linux user IDs through peer authentication. The [database image](database/Dockerfile) maps UID 1000 to qaddem_core and UID 1001 to qaddem_migrator. Keep the Compose and image user IDs aligned. The runtime role can read and write applications. Only the migration role can create application tables. The bootstrap administrator stays inside the database container.

Core checks the application table on its private /readyz endpoint. The public /api/healthz path is a liveness check and stays available during database outages.

The database health check runs `SELECT 1` as the `qaddem_core` Linux and PostgreSQL user after the final PostgreSQL process starts. To open a local SQL prompt using peer authentication, run `docker compose -f docker-compose.dev.yaml exec --user postgres db psql -U postgres -d qaddem` from this workspace.

The [persistence test](checks/persistence.mjs) starts a separate temporary Compose project. It runs a [synthetic Wishlist fixture](checks/wishlist.cjs) through the compiled Prisma client, verifies denied schema changes, stops PostgreSQL, tests readiness and recreates the containers with the same volume. It checks the original ID, owner, role, company and stage, then removes its own volumes. No test endpoint is exposed.

## Client server state

TanStack Query handles session and workspace reads, login/logout mutations, loading and error states, and cache cleanup. Native fetch provides same-origin HTTP transport. Run the client-state tests from the workspace with `corepack pnpm --filter @qaddem/web test`. Docker builds run these tests before compiling.

## Frontend design foundation (FE-01)

The web app uses Tailwind CSS 4 with PostCSS. Semantic design tokens live in
[app/tokens.css](apps/web/app/tokens.css), and the existing preview uses
Tailwind utilities through [app/styles.css](apps/web/app/styles.css).
Use utilities such as `bg-background`, `text-ink`, `bg-primary`,
`text-on-primary` and `rounded-control` for future components.

The theme token pairs provide Ink & Olive and Dark Olive. Typography uses
locally bundled fonts with system fallbacks.
The client tests compile the stylesheet and verify both palettes.

## Localization (FE-02)

English is the default. Use the language switch in the header to change the
whole interface immediately. The browser stores only the language code in
the `qaddem-locale` cookie. Server rendering reads it before rendering the
page, including document language, text direction and title. The preference
survives reload and sign-out on that browser.

The next-intl catalogs in [app/messages](apps/web/app/messages/) contain all
current workspace copy. Keep message keys aligned and use interpolation and
logical CSS properties for new features. Known API errors are translated in
the web client without changing backend authentication behavior.

Fontsource packages bundle IBM Plex Sans, Source Serif 4, IBM Plex Sans
Arabic and Noto Naskh Arabic under the SIL Open Font License 1.1. Font files
are served by Next.js locally. No browser request to a font CDN is needed.

## Appearance (FE-03)

The first visit follows the operating-system appearance automatically using CSS.
The header sun/moon toggle and account settings let the user select Light or
Dark Olive. An explicit choice overrides the system and persists.
A preference cookie (`qaddem-theme`) persists the selection across navigation,
reloads and sign-out on the same browser. Server-rendered markup carries the
validated preference before hydration. No account data or model calls are
involved. Both languages share the theme provider and semantic color tokens.
Run the optional browser regression check with Chrome installed using
`node checks/theme-browser.mjs` from this workspace against the local stack.
Set `QADDEM_SMOKE_ORIGIN` for an alternate loopback port.

## Shared UI components (FE-04)

Use [shadcn/ui](https://ui.shadcn.com/docs) components from
[app/components/ui](apps/web/app/components/ui/) and the
[`cn` class helper](apps/web/app/lib/utils.ts). The
[components.json](apps/web/components.json) configuration maps the registry
to this workspace. The source is adapted from the shadcn New York v4 registry
under its [MIT license](apps/web/app/components/ui/LICENSE.md).

The component set includes buttons, labels, inputs, textareas, native selects,
checkboxes, alerts, badges, skeletons, separators, tables, tabs, dropdown
menus, dialogs, confirmation dialogs, sheets and tooltips. The existing
login and workspace controls consume the shared primitives. Radix supplies
keyboard interaction and focus management for complex widgets. The locale
provider sets Radix direction for Arabic and English.

Use Qaddem’s semantic color and radius tokens. Keep interface text in the
locale catalogs, and give each icon-only button an accessible name. The
native select preserves browser keyboard support for the theme preference.
Add feature-specific tests when using new dialogs, tabs or menus.

## Workspace shell and authentication (FE-05–FE-06)

The sticky header uses primary navigation links, a mobile menu, account actions
and compact appearance and language controls. Applications is the signed-in
landing page. Dashboard and feature previews remain accessible from More.
The bilingual wordmark uses olive and ink. Bronze is reserved for small
active navigation details. Login uses a continuous neutral surface, a local
[Google brand mark](https://developers.google.com/identity/branding-guidelines)
and consistent Lucide icons for meaningful actions. The existing private sign-in uses labeled fields, a password
visibility control and localized errors. The browser appearance check also
verifies the sticky header and password control on the login screen.

## Getting started (FE-07)

After sign-in, the setup guide appears above Applications until the owner
finishes or skips it. It helps choose English or Arabic, opens Documents to
upload a PDF, and opens Applications to track a first job. All steps are
optional, and the existing workspace stays accessible. Open **Settings →
Getting started → Open setup guide** to revisit it.

Completion is saved against the owner by core and survives sign-out, reload
and different browsers. The migration grants the runtime role UPDATE only
on the onboarding completion column. Run
`node checks/onboarding-browser.mjs` against an isolated local stack with
a fresh synthetic owner and its password supplied through
`QADDEM_SYNTHETIC_PASSWORD`.

## Local TypeScript checks

With Node.js 22 and Corepack, run these commands from app/qaddem/. The workspace pins pnpm in package.json.

```sh
corepack pnpm install --frozen-lockfile --ignore-scripts
corepack pnpm --filter @qaddem/core exec prisma generate
corepack pnpm typecheck
```

Keep shared types in packages/contracts. Run workspace commands here, where pnpm-workspace.yaml and pnpm-lock.yaml live.

## Applications API and theme verification

Task 1.6 exposes owner-scoped GET/POST /api/applications, GET/PATCH/DELETE /api/applications/:id and POST /api/applications/:id/notes. The session determines ownership. Posting revisions and stage history are append-only, and concurrent updates are serialized per application. The isolated persistence suite checks invalid moves, validation, foreign record access and cascading deletion. Task 1.7 connects these endpoints to the browser board and list.

FE-03 adds light, dark and system preference controls. Run `node checks/theme-browser.mjs` against a running local stack with Chrome installed. Set `QADDEM_SMOKE_ORIGIN` for a different loopback review port. The browser check verifies theme switching, reload persistence and changing system color preferences.

## Typed API conventions

Shared Zod schemas and inferred TypeScript types live in feature folders under packages/contracts/ and are exported through the package root barrel. NestJS uses decorated DTO classes under each feature's dto/ directory for request validation. The global ValidationPipe rejects extra fields and invalid payloads. Keep Prisma models internal and map HTTP response data to the shared wire types. Treat unknown JSON, caught errors and provider parameters as untrusted inputs and narrow them at the boundary.

The applications page provides list and board views, search and stage filtering, manual capture, editing, stage moves, notes and posting/stage history. Compact cards use clear role/company typography, capitalize company and role display, open details in an accessible modal, and place a destructive delete action beside each card's stage selector; delete has its own confirmation dialog and stage moves also ask for confirmation. The details modal scrolls inside an inset container with a styled scrollbar so its border stays intact, and it omits the duplicated company/role heading because those values appear in the fields. Saving, creating, note and CV updates and deletion show pending labels and localized toast feedback. The shared Zod contracts validate fields inline with `aria-invalid` and `aria-describedby` messages, and clearing saved posting text blocks saving without deleting or replacing its revision. Its API client parses shared response schemas and TanStack Query refreshes list/detail caches after writes. Sign-out clears private application data.

## Private CV storage

The CV library reserves a document version, then uploads PDF bytes through a signed owner-bound URL. Each reservation specifies a filename and exact byte size up to 5 MiB. Core verifies request content type, size, PDF header and EOF marker before storing it on the document-objects volume. Links expire after five minutes and restart invalidates them. Stored versions cannot be overwritten. The application detail view can attach any stored version belonging to the current owner. New CV versions leave earlier application references intact. Deleting a version removes its matches and detaches it from applications. Surviving revision numbers stay fixed and new uploads never reuse a deleted revision number within that CV.

The local adapter stores objects on a private filesystem volume. S3-compatible storage is a later exercise. The background document job extracts PDF text locally. In **Documents**, use the file picker to upload the first CV and then add versions to its history. Confirm **Delete** on a version to remove its PDF and clear any application attachment to that version. Surviving versions keep their revision numbers, and new uploads do not reuse a deleted number. Deleting the last version removes the CV entry. Full account export, deletion and recovery are release tasks. Keep personal CVs out of Git and use synthetic files in fixtures.

## Durable document jobs (Task 1.9)

After each successful PDF upload, the same PostgreSQL transaction records one
job for the stored version. The migration also queues existing stored versions
owned by the registered account. The NestJS core polls PostgreSQL once per
second and processes one claim at a time. Claims are atomic using
`FOR UPDATE SKIP LOCKED` and expire after 30 seconds. Failed work retries after
two and four seconds, with three attempts per processing cycle. A lease token
fences stale results, and an expired final claim becomes a failed job for review.
The document processor checks the stored byte count and PDF markers and saves
one SHA-256 checksum on the job. Task 1.10 extends the same job to extract text.

To try it, open Documents, upload a synthetic text-based PDF, and wait for **Text ready**
on the version row. Upload a second version and check that both versions have
independent processing statuses. A failed version shows its attempt count and
a **Retry processing** button, which starts a fresh bounded retry cycle.
The authenticated jobs API exposes owner-scoped statuses without file contents,
checksums or internal errors. The existing PDF download and attachment flows
remain available.

Run `node --test checks/persistence.mjs` for the isolated queue checks,
including concurrent claims, retry delays, expired leases, stale results,
manual retry, duplicate enqueue, database grants and persistence across
container recreation. The worker, storage and queue all use existing local
resources with no provider calls.

## English and Arabic PDF text (Task 1.10)

The core image includes the free Poppler `pdftotext` utility. The document
processor sends PDF bytes through standard input to a local subprocess with a
10-second timeout, a 1 MiB output limit and a 250,000-character text limit.
No model, OCR service or network call is involved. Extracted Unicode text
and its status are written atomically with the lease-fenced job result.
The migration requeues earlier integrity-only successful and running jobs.

In Documents, upload a text-based PDF and wait for **Text ready**. Select
**Preview extracted text** beside the exact version to see its text, including
Arabic lines in right-to-left reading order. Each version keeps its own
result. Image-only PDFs display a no-readable-text message. An unreadable or
password-protected PDF displays guidance to upload a new version. The
original private file can still be downloaded.

The owner-scoped text endpoint loads the selected version only, and its
TanStack Query cache clears on sign-out. Use the synthetic PDFs in
`checks/fixtures/` for local tests. The first two contain different English
and Arabic text, and the scan contains a raster image with no text layer.
Run the persistence suite and `node checks/applications-browser.mjs` on an
isolated Compose stack. The latter requires a fresh synthetic owner.

## Offline AI Coach (Task 1.12)

Open **Compare CV** in an application’s details or open **AI Coach** from the
workspace navigation. The shortcut selects the application and its attached CV
when extracted text is ready. Choose the exact CV version and posting revision.
A new offline match saves its English or Arabic explanation in the interface
language selected at submission. Evidence excerpts retain their original text.
If offline AI is unavailable or a match fails, **Compare keywords** is a
separate action. History labels offline AI, keyword comparisons and older
simulations.

### Enable local inference

Ordinary Compose startup supports keyword comparisons. To opt into offline
AI, download the pinned [Qwen3 1.7B Q4_K_M model file][qwen-gguf] to a local
path outside Git and verify the SHA-256 digest below.

```text
d2387ca2dbfee2ffabce7120d3770dadca0b293052bc2f0e138fdc940d9bc7b5
```

Point the offline Compose override at that absolute path.

```bash
export QADDEM_OFFLINE_MODEL_FILE=/absolute/path/to/Qwen3-1.7B-Q4_K_M.gguf
docker compose -f docker-compose.dev.yaml -f docker-compose.offline.yaml up --build --wait
```

The pinned llama.cpp container uses CPU inference and accepts connections only
on a private Compose network shared with Core. It mounts the model read-only,
publishes no port, and makes no hosted inference requests. It has a single
inference slot, a 4,096-token context window and a 1,900 MiB memory limit. Core
uses up to the first 3,200 characters of each input and bounds each inference
attempt to 75 seconds. The model selects concrete requirements from the
posting. Core removes terms absent from the source, checks for whole-phrase
evidence in the CV excerpts, and builds the score and localized explanation
from that comparison. It does not infer skills from synonyms or related
experience. Keep the origin, model file and stack on the local machine.

[qwen-gguf]: https://huggingface.co/ggml-org/Qwen3-1.7B-GGUF/blob/daeb8e2d528a760970442092f6bf1e55c3b659eb/Qwen3-1.7B-Q4_K_M.gguf

### API and verification

`GET /api/ai-coach/availability` reports local model readiness. To start a
match, post the exact `applicationId`, `cvVersionId`, `postingRevisionId`,
`mode` (`OFFLINE` or `KEYWORDS`) and `language` (`en` or `ar`) to
`/api/ai-coach/matches`. Legacy requests without mode or language still use
simulation and may omit the posting revision to select the latest. Record access
is owner-scoped. The application lock and unique input fingerprint keep
duplicate submissions on one job. Completed results are reused only for the
same inputs, mode, model, prompt version and language.

Match history uses the existing list and read endpoints. The retry endpoint
requeues retriable failures. Match jobs and document extraction run in separate
worker slots so a long match does not hold up an upload. The job lease fences
late writes and Core keeps raw input and output text out of logs.

Run the isolated database checks with `node --test checks/persistence.mjs`.
Against a fresh isolated stack with a synthetic owner, pass
`QADDEM_SYNTHETIC_PASSWORD` and run `node checks/ai-coach-browser.mjs` for the
keyword path. With the offline override and model ready, also set
`QADDEM_EXPECT_OFFLINE=1` to check real English and Arabic matches. Set
`QADDEM_SMOKE_ORIGIN` and the stack’s `PUBLIC_ORIGIN` to the same loopback
origin when the isolated web port differs from 3000.

Run the synthetic English, Arabic and mixed-language benchmark after the model
is ready.

```bash
docker compose -f docker-compose.dev.yaml -f docker-compose.offline.yaml \
  exec -T core node - < checks/offline-coach-benchmark.cjs
```
