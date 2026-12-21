# Qaddem local workspace

The local workspace includes a Next.js landing page, NestJS core, PostgreSQL 17 and Prisma 7. This local Compose project is separate from the Express VM. Use synthetic data only until authentication, deletion and recovery are implemented.

## Start and verify

From the repository root, with Docker Engine and Compose installed, run

```sh
docker compose -f app/qaddem/docker-compose.dev.yaml up --build --wait
```

Open [Qaddem](http://localhost:3000). The home route directs you to `/login` or `/dashboard` according to your session. The private workspace includes `/applications`, `/documents`, `/ai-coach`, `/discovery`, `/notifications` and `/settings`. Only the web container publishes a port, bound to IPv4 loopback. The web server routes [core health](http://localhost:3000/api/healthz) to core:3001 over the project network. [Web health](http://localhost:3000/healthz) is independent. Each probe returns its service name and an ok status.

Run the integration tests with Node.js 22 from the workspace directory, then stop the stack when finished.

```sh
cd app/qaddem
node --test checks/smoke.mjs
node --test checks/persistence.mjs
docker compose -f docker-compose.dev.yaml down
```

The build installs from the locked workspace, generates Prisma Client, type-checks and compiles both apps. It uses a shared local development image definition with separate non-root processes. Rerun the start command after source edits. Startup needs no credentials, cloud services or VM configuration. The preview dashboard requires a provisioned owner.

## Password sign-in

Provision the single owner from a terminal in app/qaddem/ after startup. The command prompts for email and password, hides password entry and passes the values over standard input. Use at least 12 characters. No public registration endpoint exists.

```sh
python3 -c 'import getpass,json; print(json.dumps({"email":getpass.getpass("Owner email: "), "password":getpass.getpass("Password: ")}))' | docker compose -f docker-compose.dev.yaml exec -T core node apps/core/dist/auth/provision.js
```

Sign in at http://localhost:3000. This is the default expected origin. If you previously set PUBLIC_ORIGIN to another address, unset it or update it to http://localhost:3000 before starting Compose. The protected dashboard has preview cards for applications, documents, AI, discovery and notifications. These endpoints return planned status only. Sessions expire after eight hours and logout revokes the current session. Login allows five attempts per minute across the single local core process. This limiter resets on restart. For a hosted deployment, configure PUBLIC_ORIGIN to the HTTPS origin and enforce an appropriate shared or edge rate limit before public exposure.

The sign-in form displays the API's authentication errors, including the expected application address when an origin is rejected (403), incorrect credentials (401) and rate limits (429). Use the exact address shown in the origin error. Unexpected server and network failures appear with safe messages. Credentials and owner records are excluded from login logs.

The persistence suite also provisions a synthetic owner in an isolated test project and verifies login, logout, expiry, rate limiting, origin checks, anonymous rejection and duplicate provisioning. Google OAuth is available when configured. The test suite uses a fake Google provider and synthetic owner. Live verification requires your own Google OAuth client.

## Google sign-in (Task 1.5)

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

Check [Google status](http://localhost:3000/api/auth/google/status) for `{"enabled":true}`. Sign in with your existing password, open `/settings`, confirm your password and link the matching Google account. Sign out, then use Continue with Google on `/login`. The server verifies the Google ID token signature, audience, expiry, issuer, nonce and verified email. PKCE, a short-lived browser-bound state and a one-use database record protect the callback. Account linking uses the existing session and its expiry, so concurrent logout cannot restore access. The linked Google subject identifies the owner on subsequent logins. Both sign-in methods create a PostgreSQL session for the same owner. No Google access or refresh token is retained. Missing client settings show a disabled Google button with a setup message. Compose injects the credentials only into core, and shell overrides take precedence over the file. Password sign-in remains available.

For public hosting, set the exact HTTPS PUBLIC_ORIGIN and register its matching callback. Public signup and recovery are later public beta tasks. The live Google smoke test remains pending until credentials are configured.

## PostgreSQL and migrations

Compose starts PostgreSQL without a network interface or TCP listener. The database uses a named data volume. Normal `docker compose -f docker-compose.dev.yaml down` keeps it. Removing the data volume destroys local records.

The [initialization SQL](database/init.sql) runs when the database volume is empty. A separate one-shot service runs `prisma migrate deploy` before core starts. An exited migrate container with status 0 is expected. Add new migrations under [apps/core/prisma/migrations](apps/core/prisma/migrations/) and grant runtime access explicitly on new tables. Never edit an applied migration.

Only core and migrate mount the PostgreSQL socket as clients. PostgreSQL authenticates Linux user IDs through peer authentication. The [database image](database/Dockerfile) maps UID 1000 to qaddem_core and UID 1001 to qaddem_migrator. Keep the Compose and image user IDs aligned. The runtime role can read and write applications. Only the migration role can create application tables. The bootstrap administrator stays inside the database container.

Core checks the application table on its private /readyz endpoint. The public /api/healthz path is a liveness check and stays available during database outages.

The database health check runs `SELECT 1` as the `qaddem_core` Linux and PostgreSQL user after the final PostgreSQL process starts. To open a local SQL prompt using peer authentication, run `docker compose -f docker-compose.dev.yaml exec --user postgres db psql -U postgres -d qaddem` from this workspace.

The [persistence test](checks/persistence.mjs) starts a separate temporary Compose project. It runs a [synthetic Wishlist fixture](checks/wishlist.cjs) through the compiled Prisma client, verifies denied schema changes, stops PostgreSQL, tests readiness and recreates the containers with the same volume. It checks the original ID, owner, role, company and stage, then removes its own volumes. No test endpoint is exposed.

## Client server state

TanStack Query handles session and preview reads, login/logout mutations, loading and error states, and cache cleanup. Native fetch provides same-origin HTTP transport. Run the client-state tests from the workspace with `corepack pnpm --filter @qaddem/web test`. Docker builds run these tests before compiling.

## Frontend design foundation (FE-01)

The web app uses Tailwind CSS 4 with PostCSS. Semantic design tokens live in
[app/tokens.css](apps/web/app/tokens.css), and the existing preview uses
Tailwind utilities through [app/styles.css](apps/web/app/styles.css).
Use utilities such as `bg-background`, `text-ink`, `bg-primary`,
`text-on-primary` and `rounded-control` for future components.

Ink & Olive is the default palette. Dark Olive tokens activate when the root
element has `data-theme="dark"`. FE-03 will add theme selection and
persistence. Typography uses locally bundled fonts with system fallbacks.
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

## Local TypeScript checks

With Node.js 22 and Corepack, run these commands from app/qaddem/. The workspace pins pnpm in package.json.

```sh
corepack pnpm install --frozen-lockfile --ignore-scripts
corepack pnpm --filter @qaddem/core exec prisma generate
corepack pnpm typecheck
```

Keep shared types in packages/contracts. Run workspace commands here, where pnpm-workspace.yaml and pnpm-lock.yaml live.
