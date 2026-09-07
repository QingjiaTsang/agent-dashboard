Author: [Your Full Name]

# AI Agent Dashboard

An extension of Vercel's Computer Use demo using Next.js, the AI SDK, Anthropic-compatible model access, and E2B Desktop. The approved product and requirement traceability are in [docs/spec.md](docs/spec.md).

**Completed milestone: M0, local foundation.** Provider configuration, the updated SDK stream/tool path, desktop lifecycle controls, and offline tests are implemented. The event store, final dashboard layout, multi-session history, and delivery remain later milestones. Real PackyAPI, E2B, VNC, and weather-task acceptance have not been verified. Replace the author placeholder with the owner's supplied full name before submission.

## Run locally without service credit

Prerequisites: Node **24.20.0** and pnpm **9.15.1**. With nvm installed:

```bash
nvm install
nvm use
pnpm install --frozen-lockfile
AI_SERVICES_ENABLED=false pnpm dev --hostname 127.0.0.1
```

Open [localhost:3000](http://localhost:3000). No API key is required to open the app or run offline tests. Opening the page does not create a desktop or call the model. Until services are enabled, `Start desktop` and task submission show a configuration message; a failed preparation keeps the draft editable. Simulated task responses are test fixtures, not fabricated results shown by the normal application.

On a fresh checkout, copy `.env.example` to an ignored `.env` if environment configuration is needed. Preserve an existing `.env`. The explicit command above overrides any live-service setting during local development.

## Server environment

| Variable              | Purpose                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_SERVICES_ENABLED` | Real service operations require the exact value `true`; missing or `false` disables them. Keep disabled until live validation is authorized.               |
| `ANTHROPIC_API_KEY`   | Token for the selected forwarding-service group. Never place it in browser configuration.                                                                  |
| `ANTHROPIC_BASE_URL`  | Explicit provider base URL. Expected PackyAPI value: `https://cf.api.fan/v1`; the SDK appends `/messages`. Do not provide the full messages endpoint.      |
| `ANTHROPIC_MODEL`     | Current candidate: `claude-sonnet-4-6`, paired with `computer_20251124` (zoom disabled) and `bash_20250124`. Other model/tool combinations require review. |
| `E2B_API_KEY`         | Authorizes E2B desktop creation and operations.                                                                                                            |

The server constructs `createAnthropic` with the configured key and base URL. Merely changing a key does not change the provider destination. Configuration is validated before a task prepares its desktop or starts the model request. Keys and the desktop capability token remain outside persisted history and client debug data.

`SANDBOX_SNAPSHOT_ID` belongs to the later upstream Vercel Sandbox migration. This E2B implementation does not consume it and does not require Vercel Sandbox credits. Existing local values may remain untouched.

The provider URL, actual token group, streaming Computer Use protocol, image round trip, E2B account access, and service limits still require bounded real probes. An ordinary text response alone will not establish Computer Use compatibility. See spec sections 9.1–9.2.

## Architecture and compatibility choices

- **Frontend:** React 19 and the AI SDK `useChat` consume typed UI message parts. Text streams progressively; tool results show success or failure. Errors recover to editable input. Unknown tool outcomes end the affected desktop before the next run. Time and step limits produce explicit errors; a retry is an explicit user action.
- **Backend:** Next.js route handlers validate configuration and messages, then run the AI SDK's server-side model/tool loop. The model can request a computer action; E2B executes it and returns an image or text for the next model step.
- **Desktop lifecycle:** `Start desktop` and task submission share one pending preparation. Stop aborts the local request and asks the server to terminate that desktop. Late preparation results cannot replace a newer attempt. The server verifies a signed, expiring desktop token instead of trusting an arbitrary sandbox ID.
- **Limits:** Up to 30 model steps, a 280-second request timeout, a five-minute desktop lease (reconnections use the remaining lease; signed cleanup stays available after expiry), and a 60-second Bash command limit. Tool failure stops the loop; ambiguous operations are not automatically replayed. Cleanup is best effort, and a stopped request does not undo remote actions. Real cancellation and hosting limits remain unverified.
- **React Compiler:** Explicitly enabled through Next.js 15's experimental compiler configuration using the stable compiler package. The message renderer no longer adds manual memoization. The required VNC rendering boundary and measurement are still M2 work.
- **State:** M0 keeps the SDK's live chat state and one desktop in memory. Jotai event/session stores and localStorage history are planned next. TanStack Query is not needed for the current imperative start/stop requests.

The dependency migration replaces the historical AI SDK 4/client continuation APIs as a coherent set; screenshots become image tool results for the current provider. Next.js stays on its patched 15 line. This avoids retaining the retired Claude 3.7 default while mixing incompatible SDK generations.

| Component                                       | Resolved version         |
| ----------------------------------------------- | ------------------------ |
| Next.js                                         | 15.5.25                  |
| React / React DOM                               | 19.2.8                   |
| AI SDK / React integration / Anthropic provider | 7.0.93 / 4.0.96 / 4.0.49 |
| E2B Desktop                                     | 2.3.3                    |
| Zod                                             | 4.5.4                    |
| React Compiler                                  | 1.0.0                    |

The lockfile is the installation contract. Relevant sources: [AI SDK 7 migration](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0), [Anthropic provider](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic), [Next.js support policy](https://nextjs.org/support-policy), and [E2B Desktop](https://github.com/e2b-dev/desktop). Installed types/source govern the exact adapter signatures.

## Verification

Verified locally on 2026-09-07: type checking, lint, production build/start, 35 Vitest tests, and 2 Chromium tests passed. The build retains an upstream `metadataBase` fallback warning; choose the final deployment URL during delivery. Tests use fake credentials with mocked model responses and a loopback E2B endpoint; no real desktop or model integration has been validated.

```bash
pnpm typecheck
pnpm lint
pnpm test
AI_SERVICES_ENABLED=false NEXT_TELEMETRY_DISABLED=1 pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

Browser tests start the production build on port 3100 with live services forced off; build before running them. The first build may download the upstream Google font assets. Tests use fake credentials, substitute model/desktop transports, and block unexpected external browser requests. They do not check account balances or consume model/E2B credits.

| Check                    | Evidence covered                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration tests      | Missing/invalid settings, opt-in guard, actual provider URL/header/model serialization with a fake HTTP response                                                |
| Server integration tests | Actual SDK text stream, successful screenshot image passed into the next step, failed screenshot stops the loop, Bash success/failure, redacted provider errors |
| Desktop tests            | Failed startup cleanup and retry, token validation/expiry, missing model configuration before task VM creation, termination without creating another desktop    |
| Component tests          | No cloud work on StrictMode mount, progressive UI, failed tool recovery, shared preparation, Stop and late-response isolation                                   |
| Chromium tests           | Production page input/submission, safe disabled-service errors, simulated streamed tool failure, and usable retry controls                                      |

Offline checks establish application behavior under controlled inputs. They do not satisfy the spec's real model/desktop gates or final acceptance. Current missing features and live checks are listed in spec sections 9–11; the current page is the foundation, not the final dashboard.

## Source lineage and delivery

The source starts from upstream E2B commit `a4eb920261b52986ab6acd2ac6bdc937a5b7d7bd`. Local `main` retains the later Vercel Sandbox migration for reference; development uses `feat/agent-dashboard`. The initial spec-only commit is `4bc3bf9`. M0 is reviewed and committed as one coherent local foundation milestone before M1 begins.

The upstream demo was built by the [Vercel team and community contributors](https://github.com/vercel-labs/ai-sdk-computer-use). Their history and attribution are retained. The future submission uses an independent private repository as `origin`, with the original repository retained as `upstream`.

Remaining delivery work includes the actual author line, event/dashboard/session milestones, real integration and rendering measurements, authorized incremental commits and milestone PRs, private repository access, a working deployment, and the narrated demonstration. No remote repository, push, deployment, or collaborator invitation is performed by these setup commands.
