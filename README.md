Author: Qingjia Tsang

# AI Agent Dashboard

An extension of Vercel's Computer Use demo using Next.js, the AI SDK, Anthropic-compatible model access, and E2B Desktop. The approved product and requirement traceability are in [docs/spec.md](docs/spec.md).

**Implemented and deployed:** [Open the application](https://agent-dashboard-henna.vercel.app/). The resizable dashboard includes typed tool events, screenshot/command inspection, session navigation, isolated tasks, and local history with recovery. The supported limit is **one running task per open application tab**, with multiple saved sessions. M0 is `8eb2bfd`, M1 is `d67cf8a`, M2 is `6b39fcc`, and M3 is `cfcd57d`. The hosted Agent completed the exact Dubai weather prompt through Firefox and produced an answer grounded in the captured page. Hosted screenshot/Bash execution, background completion, independent drafts, cleanup, and refresh restoration passed. See [live validation](docs/live-validation.md) for evidence, costs, and limits. Owner-managed collaborator invitations and the narrated video remain delivery tasks.

## Run locally without service credit

Prerequisites: Node **24.19.0 or later in the 24.x line** and pnpm **9.15.1**. The local `.nvmrc` pins 24.20.0. With nvm installed:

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
| `ANTHROPIC_MODEL`     | `claude-sonnet-4-6`, with a standard `computer` function tool and native `bash_20250124`. The computer action schema comes from the pinned SDK's `computer_20251124`; its native wire tag is not sent. Other combinations require validation. |
| `E2B_API_KEY`         | Authorizes E2B desktop creation and operations.                                                                                                            |

The server constructs `createAnthropic` with the configured key and base URL. Merely changing a key does not change the provider destination. Configuration is validated before a task prepares its desktop or starts the model request. Keys and desktop capability tokens are excluded from event/debug records; desktop connection state is currently kept only in memory.

`SANDBOX_SNAPSHOT_ID` belongs to the later upstream Vercel Sandbox migration. This E2B implementation does not consume it and does not require Vercel Sandbox credits. Existing local values may remain untouched.

The `claude-officially` group passed native computer/image probes and a complete weather run. A temporary HTTP 400 rejection of the native tool version was also observed despite the required beta header. Later controls succeeded on the original endpoint as well as alternative official endpoints; the internal cause remains unknown. The successful full run used the console-listed SLB endpoint with process-only configuration:

```bash
AI_SERVICES_ENABLED=true ANTHROPIC_MODEL=claude-sonnet-4-6 ANTHROPIC_BASE_URL=https://slb-v1.api.fan/v1 pnpm dev --hostname 127.0.0.1
```

This command uses service keys from the owner's ignored `.env` without editing it. It enables real paid operations. See [live validation](docs/live-validation.md) for the tested flows and the distinction between live service results and offline coverage.

Hosted testing reproduced PackyAPI's rejection of the native computer tool tag. The current adapter sends `computer` as a standard function tool, with an explicit desktop description and the same typed action schema, E2B execution, and image results. Bash retains its native definition. A bounded streamed image round trip passed while both tools remained available on the follow-up request. This intentionally replaces the native computer declaration; it does not claim that the forwarding service supports that declaration reliably. Hosted acceptance of this adapter is recorded separately in [live validation](docs/live-validation.md).

## Architecture and compatibility choices

- **Frontend:** React 19 and the AI SDK `useChat` consume typed UI message parts. Text streams progressively; tool results show success or failure. Errors recover to editable input. Unknown tool outcomes end the affected desktop before the next run. Time and step limits produce explicit errors; a retry is an explicit user action.
- **Backend:** Next.js route handlers validate configuration and messages, then run the AI SDK's server-side model/tool loop. The model can request a computer action; E2B executes it and returns an image or text for the next model step.
- **Desktop lifecycle:** `Start desktop` and task submission share one pending preparation. Stop aborts the local request and asks the server to terminate that desktop. Late preparation results cannot replace a newer attempt. The server verifies a signed, expiring desktop token bound to the owning session instead of trusting an arbitrary sandbox ID.
- **Limits:** Up to 30 model steps, 4,096 output tokens per model step, a 280-second request timeout, a five-minute desktop lease (reconnections use the remaining lease; signed cleanup stays available after expiry), and a 60-second Bash command limit. Browser preparation and cleanup requests time out after 90 and 15 seconds respectively. Tool failure stops the loop; a response length cutoff preserves partial results and shows an explicit error. Ambiguous operations are not automatically replayed. Cleanup is best effort, and a stopped request does not undo remote actions. Live Stop cleanup and natural expiry passed the recorded scenarios; other cancellation races and hosting limits remain unverified.
- **React Compiler:** Explicitly enabled through Next.js 15's experimental compiler configuration using the stable compiler package. The message renderer has no manual `React.memo` wrapper. Jotai atom identities are kept stable with `useMemo`. `ChatPanel` subscribes to the selected session's SDK runtime; `DesktopViewer` receives only its connection URL. The test-only React Profiler measures zero additional viewer commits during text/tool streaming, the elapsed-time tick, Debug expansion, and capture selection. Real VNC continuity was observed during the recorded weather run; this is separate from the local Profiler measurement.
- **State:** A stable workspace owns one SDK `Chat` runtime per session, independent of the currently mounted chat view. Jotai owns session metadata/drafts, normalized events, screenshot resources, selection, task capacity, and derived counters/status. SDK messages remain the single live message source; storage snapshots them. TanStack Query is not needed for these imperative start/stop requests.

The dependency migration replaces the historical AI SDK 4/client continuation APIs as a coherent set; screenshots become image tool results for the current provider. Next.js stays on its patched 15 line. This avoids retaining the retired Claude 3.7 default while mixing incompatible SDK generations.

| Component                                       | Resolved version         |
| ----------------------------------------------- | ------------------------ |
| Next.js                                         | 15.5.25                  |
| React / React DOM                               | 19.2.8                   |
| AI SDK / React integration / Anthropic provider | 7.0.93 / 4.0.96 / 4.0.49 |
| E2B Desktop                                     | 2.3.3                    |
| Zod                                             | 4.5.4                    |
| Jotai                                           | 2.20.3                   |
| React Compiler                                  | 1.0.0                    |

The lockfile is the installation contract. Relevant sources: [AI SDK 7 migration](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0), [Anthropic provider](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic), [Next.js support policy](https://nextjs.org/support-policy), and [E2B Desktop](https://github.com/e2b-dev/desktop). Installed types/source govern the exact adapter signatures.

## Event flow (M1)

Each request carries an owning `sessionId`, nullable `runId`, and unique `operationId`. The browser registers that context before sending it. The server assigns each event a stable ID and a two-part sequence `[requestOrdinal, eventOrdinal]`, emits initiation/execution before awaiting the operation, then updates the same event on completion or failure. `performance.now()` measures duration around the executing server operation; client delivery delay does not become execution time. Arguments rejected before execution have an unknown duration.

For example, the first screenshot tool attempt has a parent tool event and VM children for connecting, checking the desktop, and taking the capture. Later tools in the same request reuse that SDK connection while checking the signed lease before each action; each actual VM operation still has its own parent trace. A new request connects independently. Debug counts the tool attempt once and labels VM counts separately. One image resource is referenced from the tool event and capture event. Saved messages contain image references; the next model request reconstructs the required image content from the session's resource bank.

- Chat uses AI SDK transient `data-event`/`data-image` chunks alongside its normal message stream. Assistant metadata identifies the owning run, so repeated tool call IDs across runs cannot select older records.
- Desktop preparation and termination use newline-delimited JSON streams with event frames followed by a final result or an explicit error. An HTTP 200 alone does not mean the operation succeeded. Capability tokens appear only in the final connection response.
- The store validates incoming unions and ownership, upserts by event ID, rejects backward/duplicate transitions, and derives counts and `idle`/`thinking`/`executing`. Closing a request or run rejects late updates; unresolved actions become errors with unknown duration, while confirmed results remain intact. Cleanup uses its own standalone operation after a run closes.
- Tool cards, the collapsible Debug list, and selected JSON details read the same event records. Bash failure retains available stdout, stderr, and exit code. Failed SDK arguments are recorded as failed tool attempts without inventing VM actions.

The adapter records application-issued E2B operations; it does not infer manual mouse/keyboard activity from the iframe. As documented in spec §6.2, the appendix's “all agent activity” defines the scope: model tool attempts and application-issued VM operations, including lifecycle actions. Human input in the interactive cross-origin VNC iframe is not observable by this adapter and is excluded; this is not a complete operating-system audit. Real screenshot, click, type, Bash success/failure, and Stop were exercised; less-used mouse/key/scroll mappings have local coverage. Events, counters, and selected details are scoped to the currently viewed session; each session's history persists with its messages.

Relevant installed-version references: [AI SDK streaming data](https://ai-sdk.dev/docs/ai-sdk-ui/streaming-data), [Jotai store](https://jotai.org/docs/core/store), and [Jotai atom identity](https://jotai.org/docs/core/atom).

## Dashboard and rendering (M2)

The conversation is on the left and the desktop stays on the right at desktop/tablet widths. Drag the divider or focus it and use arrow keys. Tool cards select the inspector without executing another action. Historical screenshots include capture time and a full-resolution download; Bash exposes command, stdout, stderr, and exit code; other actions show their actual recorded arguments. Pending cards show explicitly estimated elapsed time; final durations remain server measurements. Long results scroll inside their region.

On phones, use **Chat / Desktop / Details** to give each region the full screen width. Selecting a tool card or Debug event opens Details; closing it returns to Chat. The iframe stays mounted across these view changes and viewport rotation, preserving its connection. Tablets and desktops retain the resizable split. Tailwind's `compact` variant also selects this layout for short landscape phones. Touch Enter inserts a newline; tap Send to submit. The Sessions drawer supports touch, keyboard focus containment, Escape, and backdrop dismissal. Safe-area padding, 44px primary touch targets, 16px phone input, visual viewport sizing, and independently scrolling long content support smaller screens without disabling zoom.

The viewer, toolbar, and inspector are separate siblings. Chat/event updates and the local elapsed timer cannot render the viewer through their parent. This isolation works in the uncompiled React component test, independently of the production React Compiler. Connection changes may legitimately update it. See [validation evidence](docs/validation.md) for measurement scope and deferred live checks.

## Sessions and recovery (M3)

Open **Sessions** to create, select, or delete a conversation. Empty sessions and restored history do not create a desktop. A first task derives its session title from the prompt without an extra model call. While A runs, B remains readable and its draft editable; sending B waits for capacity. A's spinner becomes a blue dot if its completed result has not been viewed. Opening its latest result in a visible tab clears the dot. Results, errors, screenshots, and Stop remain attached to the originating session and run.

Each session prepares a distinct E2B desktop on demand and reuses its valid lease for follow-up tasks. **Reconnect desktop** retries the same desktop and reloads its viewer. E2B Desktop 2.3.3 creates a new stream object on `Sandbox.connect`, so its URL is reconstructed from the SDK's public `getHost(6080)` using the existing default noVNC settings; an already-running stream is not started again. A transient reconnect error retains the desktop identity. Expiry or confirmed termination requires a fresh desktop, and the next task explains that earlier browser state is unavailable.

Deleting a running session first cancels its local task, then attempts remote cleanup. A tombstone rejects late events; saves read the current workspace instead of retaining stale copies. Cleanup failure stays visible even after the session is deleted. Unconfirmed cleanup blocks reuse of that affected desktop until explicit cleanup succeeds or its lease expires.

History uses one versioned localStorage key, `agent-workspace.history.v1`. The snapshot contains sessions, drafts, SDK-compatible saved messages, events, selection/unread state, and one copy of each screenshot. Image ownership and references are validated on restoration; model submission reconstructs image bytes only at the transport boundary. Connection tokens, live URLs, controllers, and running requests are not persisted.

Streaming changes coalesce into a write at most once per 500 ms, with immediate snapshots at task/selection/deletion boundaries and page exit. Refresh restores the latest successful snapshot and labels unfinished tasks **interrupted**; it never automatically resumes a task or recreates a desktop. Abrupt closure may lose the newest unsaved fragment, and page-exit cleanup is best effort.

If storage is full or unavailable, **Changes are not saved** remains visible while the current in-memory workspace and previous snapshot survive. Retry saving or explicitly delete selected history; no automatic screenshot truncation or unrelated history eviction occurs. A failed deletion save warns that the deleted session may return on reload. Corrupt or unsupported data remains untouched until **Replace unreadable history** is explicitly confirmed. Browser-local history is not a cloud backup and has no cross-tab coordination. Live histories restored successfully; a separate Chromium capacity fixture restored 40 captures across four sessions (over 2.5 MiB of serialized data) and recovered from the browser's real storage quota. Image sizes and browser quotas vary; this is a tested sample, not a guaranteed capture limit.

## Verification

Local checks and their actual outcomes are recorded in [docs/validation.md](docs/validation.md). The forwarding compatibility update passed 81 Vitest tests, TypeScript, ESLint, and the Vercel production build. Automated tests use fake credentials with mocked model responses and a loopback E2B endpoint. Separate authorized real model/desktop results are recorded in [docs/live-validation.md](docs/live-validation.md), including weather completion, background results, Bash success/failure, same-desktop follow-ups, and recovery on a fresh desktop.

```bash
pnpm typecheck
pnpm lint
pnpm test
AI_SERVICES_ENABLED=false NEXT_TELEMETRY_DISABLED=1 pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

Browser tests start the production build on port 3100 with live services forced off; build before running them. The first build may download the upstream Google font assets. Tests use fake credentials, substitute model/desktop transports, and block unexpected external browser requests. They do not check account balances or consume model/E2B credits.

| Check                    | Evidence covered                                                                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration tests      | Missing/invalid settings, opt-in guard, actual provider URL/header/model serialization with a fake HTTP response                                                                        |
| Server integration tests | Actual SDK text stream, successful screenshot image passed into the next step, failed screenshot stops the loop, Bash success/failure, redacted provider errors                         |
| Desktop tests            | Failed startup cleanup and retry, token validation/expiry, missing model configuration before task VM creation, termination without creating another desktop                            |
| Component tests          | No cloud work on StrictMode mount, progressive UI, failed tool recovery, shared preparation, Stop and late-response isolation                                                           |
| Event tests              | Forward transitions, duplicate/late delivery, stop settlement, task ownership, parent/child counts, shared images, execution-side duration, and malformed desktop streams               |
| Chromium tests           | Production page input/submission, safe disabled-service errors, simulated streamed tool failure, usable retry controls, and matching card/count/debug records                           |
| Session/storage tests    | Background completion ownership, separate leases, unread/draft preservation, stop/delete/late updates, normalized image restoration, reload interruption, and quota/corruption recovery |

Offline checks establish application behavior under controlled inputs. The separate live evidence addresses the model/desktop gates in spec sections 9–11, including hosted browser interaction and persisted full-resolution captures. Less-used action mappings and adversarial cancellation/storage cases retain deterministic coverage rather than exhaustive live testing. Optional two-task execution is not advertised. Responsive layout verification and its browser/device limits are recorded separately below.

## Source lineage and delivery

The source starts from upstream E2B commit `a4eb920261b52986ab6acd2ac6bdc937a5b7d7bd`. The later upstream Vercel Sandbox migration remains available through `upstream/main`; this submission retains the E2B-based implementation. The initial spec-only commit is `9b62cd7`. M0 was reviewed, corrected, and committed as `8eb2bfd` before M1 implementation. M1 was reviewed and committed as `d67cf8a`, followed by M2 `6b39fcc` and the separate M3 session/recovery milestone.

The upstream demo was built by the [Vercel team and community contributors](https://github.com/vercel-labs/ai-sdk-computer-use). Their history and attribution are retained. The submission uses the independent [private repository](https://github.com/QingjiaTsang/agent-dashboard) as `origin`, with the original repository retained as `upstream`. Existing incremental commits retain their original identities and timestamps.

The default `main` branch contains the complete current submission. These draft PRs isolate the original milestone commits for review:

| Milestone | Review |
| --- | --- |
| M0: Runtime foundation | [PR #1](https://github.com/QingjiaTsang/agent-dashboard/pull/1) |
| M1: Typed event flow | [PR #2](https://github.com/QingjiaTsang/agent-dashboard/pull/2) |
| M2: Dashboard and viewer isolation | [PR #3](https://github.com/QingjiaTsang/agent-dashboard/pull/3) |
| M3: Sessions and local history | [PR #4](https://github.com/QingjiaTsang/agent-dashboard/pull/4) |
| M4: Live validation and delivery preparation | [PR #5](https://github.com/QingjiaTsang/agent-dashboard/pull/5) |

The PRs were opened after local development, when private repository delivery was authorized. Each compares the existing milestone snapshot with its predecessor; the commits and timestamps were not rewritten. They are review records for code already on `main`, not pending integrations into `main`, and draft status does not imply reviewer approval.

The Tailwind responsive extension is tracked separately in [PR #6](https://github.com/QingjiaTsang/agent-dashboard/pull/6), opened against `main` before integration. It preserves the responsive implementation commit and records automated verification plus the owner's successful mobile check.

Remaining delivery work is owner-managed collaborator invitations and the narrated demonstration. Local and hosted validation evidence above describes the completed engineering checks.

## Vercel deployment

The production URL is [agent-dashboard-henna.vercel.app](https://agent-dashboard-henna.vercel.app/). The owner connected the private GitHub repository to the existing personal project `qingjiatsangs-projects/agent-dashboard`; pushes to `main` deploy production. Next.js settings and the five service variables are configured for Preview and Production; both API keys use Vercel sensitive variables. Existing deployment protection settings are retained. An anonymous request to the production homepage returned HTTP 200. The standard-tool adapter passed hosted screenshot/Bash execution and the full visible-browser weather flow.

Applied project settings:

| Setting | Value |
| --- | --- |
| Framework | Next.js |
| Root directory | Repository root |
| Node.js | 24.x; the first build image supplied 24.19.0, which is within the supported repository range |
| Install command | `pnpm install --frozen-lockfile`; `ENABLE_EXPERIMENTAL_COREPACK=1` honors `packageManager: pnpm@9.15.1` |
| Build command | `pnpm build` |
| Output directory | Next.js framework default |
| Access | Retain the existing Vercel Authentication protection |
| Live service variables | `AI_SERVICES_ENABLED=true`, `ANTHROPIC_MODEL=claude-sonnet-4-6`, `ANTHROPIC_BASE_URL=https://slb-v1.api.fan/v1` |
| Secret variables | `ANTHROPIC_API_KEY` and `E2B_API_KEY` are configured as sensitive variables for Preview and Production |

The [Vercel Node.js documentation](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) lists 24.x as supported. The chat route declares a 300-second maximum, with a 280-second application timeout; check the deployed function's effective limit against the [duration documentation](https://vercel.com/docs/functions/configuring-functions/duration). Keep Fluid Compute enabled. No Vercel Sandbox snapshot or Vercel Sandbox API key is used.

The `.vercelignore` excludes local `.env` files while retaining `.env.example`; server credentials come from project environment variables. The first build exposed a stricter local Node patch requirement and Vercel's default pnpm patch selection. The supported Node 24 range now includes the build image, and [Vercel Corepack configuration](https://vercel.com/docs/builds/configure-a-build#corepack) preserves the exact package manager.

Hosted verification covered explicit desktop creation, the full weather task, viewer/tool details, background completion, independent drafts, refresh recovery, and cleanup. The weather run recorded nine tools and 25 total events after cleanup; five original 1024×768 screenshots remained available after reload. The tested project uses Fluid Compute in `iad1`; the successful task stayed within the application request and desktop lease limits. These results do not promise continuous provider availability or execution after the browser closes.
