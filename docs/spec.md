# AI Agent Dashboard Specification

Version: 0.14 · Status: owner-approved product specification; core deployed; Tailwind responsive extension locally verified and owner-accepted on mobile

This document defines the approved product and its acceptance criteria. The owner authorized a continuous local implementation goal covering M1 review, M2 dashboard, M3 sessions/recovery, offline verification, and reviewed local incremental commits. M0–M3 are implemented; local evidence is recorded in [validation.md](validation.md). The owner subsequently authorized bounded PackyAPI/E2B tests, visible browser testing, and changing models if needed. A complete real weather run passed with the existing Sonnet 4.6 model; results, costs, and remaining limits are recorded in [live-validation.md](live-validation.md). All acceptance requirements remain mandatory for delivery. The owner authorized reviewed incremental local commits after each independently verifiable stage, including these live-validation fixes. The owner subsequently authorized private repository creation/pushes, Vercel deployment, and transfer of the required local service keys into server environment settings. Collaborator invitations remain owner-managed.

## 1. Goal and sources

Extend the existing Computer Use demo into a dashboard where a user can give an agent a task, watch its remote desktop, inspect its actions, and manage separate conversation histories. The required demonstration task is **“What's the weather in Dubai?”**; the product is a general Computer Use dashboard, not a dedicated weather app.

The two supplied assignment documents are the source of assignment requirements. They remain outside the code repository. The section identifiers below allow a reviewer with the originals to trace requirements without depending on paths outside this repository.

| Source ID | Original document and section                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1–T6     | `take-home-assignment.md`, “2026.1 CambioML Frontend Eng Coding Challenge: AI Agent Dashboard”, Requirement items 1–6                                   |
| TD        | Same document, Deliverables                                                                                                                             |
| TB        | Same document, Bonus                                                                                                                                    |
| A1–A7     | `take-home-assigenment-appendix.md`, “2026.1 Appendix: Senior Frontend Engineer AI Agent Dashboard”, numbered sections 1–7; filename spelling preserved |
| AC        | Appendix, Concurrency & Robustness                                                                                                                      |
| AN        | Appendix, Notes, including permission to make and document reasonable decisions for ambiguity                                                           |

**Authority:** assignment requirements take priority over implementation defaults in this specification. Owner decisions refine ambiguous behavior. Technical assumptions remain subject to the explicit validation gates in section 9. Generic engineering Skills are references, not additional product requirements.

## 2. Scope and repository baseline

### 2.1 Required scope and agreed priorities

- Preserve real streaming chat, tool execution, and remote desktop functionality while adding the required dashboard features.
- Support desktop, tablet, and phone use. The owner promoted the assignment's optional phone bonus to required fully responsive delivery after the core implementation. Implement responsive layout with Tailwind CSS utilities and variants.
- Keep each session's messages, events, desktop, and running task isolated.
- Allow browsing and switching sessions while work is running. Show a spinner for running sessions and a blue indicator for an unseen completed result.
- Deliver a reliable single-running-task mode first. Evaluate two concurrently running sessions after the core flow works; retain single-task mode if two-task mode cannot be validated within available resources and time. Multiple stored sessions remain mandatory in either mode.
- Do not promise task continuation after a browser refresh, tab closure, or browser restart. Recover saved history, not a durable background job.
- Use English for the specification, authored application code and comments, UI labels, README, commit messages, and PR descriptions.

The single-task fallback is an agreed scope decision, not permission to weaken session isolation or other assignment requirements. The final README must state the actual execution limit. [T1–T6, TB, A1–A7, AC; owner decisions]

### 2.2 Selected baseline and original checkout

| Item                         | Recorded state                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upstream repository          | <https://github.com/vercel-labs/ai-sdk-computer-use>                                                                                                                                                                                                                                                                       |
| Original cloned checkout     | `ed103da5ebe75112850fbba39872206dd3c439de`, the Vercel Sandbox migration; retained on local `upstream-main`                                                                                                                                                                                                                         |
| Selected E2B starting commit | `a4eb920261b52986ab6acd2ac6bdc937a5b7d7bd`, the migration's first parent                                                                                                                                                                                                                                                   |
| Implementation branch        | `feat/agent-dashboard`, created from the E2B starting commit before the first new documentation commit                                                                                                                                                                                                                     |
| Local remote                 | `upstream` points to the Vercel repository; `origin` points to the independent private `QingjiaTsang/agent-dashboard` repository                                                                                                                                                                                                                          |
| Default push destination     | Local `remote.pushDefault` is `origin`; that destination must be configured to the owner's private repository before any future push                                                                                                                                                                                       |
| Development history          | Initial local commit `9b62cd7` contains only the approved specification. Reviewed M0 foundation is committed as `8eb2bfd`; M1 event changes are committed as `d67cf8a`; M2 dashboard is committed as `6b39fcc`; M3 follows as a separate session/recovery milestone. The source lineage remains the selected E2B baseline. |

The assignment describes E2B, while current upstream `main` uses Vercel Sandbox. The implementation branch therefore starts from the last E2B mainline commit, retaining the original checkout on `upstream-main` as a reference. This selects the source lineage; it does not certify the historical model, dependencies, or live integration. Those remain subject to G1/G2. Preserve the actual development history when making compatibility changes.

Earlier, a separate temporary checkout of the E2B candidate passed dependency installation, build/type/lint checks, and an HTTP homepage check. Those results did not exercise a browser, a real model, or E2B. Its historical Claude 3.7 model has been retired on the official API; it is not a usable default merely because the source builds. See [migration history](https://github.com/vercel-labs/ai-sdk-computer-use/commit/ed103da5ebe75112850fbba39872206dd3c439de) and [model lifecycle documentation](https://platform.claude.com/docs/en/about-claude/model-deprecations).

### 2.3 Out of scope

Durable background execution, cross-tab task coordination, multi-user/cloud-synced history, a new account system, a database, queues, RAG, agent-to-agent collaboration, and a custom remote desktop protocol are not required. Manual browser interaction within the existing desktop viewer must not be silently removed; its observable event coverage is a gate, as specified in section 6.

## 3. Assignment coverage

| ID  | Required outcome                                                                                                                         | Source             | Acceptance       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------- |
| R01 | Extend the specified demo and retain working chat, tools, desktop, and applicable lifecycle controls                                     | T1, A6, AN         | AT01, AT08       |
| R02 | Left chat with inline tool cards and collapsible debug panel; right desktop and selected tool details                                    | T2, A1             | AT02, AT03       |
| R03 | Horizontally resizable panels usable on desktop and tablet                                                                               | T2, A1             | AT02             |
| R04 | Tool cards expose type, status, duration, and selection                                                                                  | A2                 | AT03, AT04       |
| R05 | Screenshot thumbnail/full image; Bash command/output; browser action/available target information                                        | A2                 | AT03             |
| R06 | Typed event pipeline records every tool call and application-issued VM action, with required fields; resolve manual-input coverage at G3 | T3, A3             | AT04             |
| R07 | Chronological events, per-action counts, agent status, and inspectable debug store                                                       | T3, A3             | AT04             |
| R08 | Chat updates do not cause the VNC component to re-render                                                                                 | T6, A4             | AT05             |
| R09 | TypeScript without application-authored `any`, discriminated unions, and typed boundary data                                             | T5, A5             | AT12             |
| R10 | Real streaming, correct SDK message/tool handling, lifecycle reporting, and API failure handling                                         | A6                 | AT01, AT04, AT08 |
| R11 | Create, switch, delete, and list sessions; persist distinct message/event histories to localStorage; new sessions use separate VMs       | T4, A7             | AT06–AT10        |
| R12 | Correct behavior under overlapping interactions and late responses                                                                       | AC                 | AT07–AT10        |
| R13 | Private repository, English README, real incremental commits and milestone PRs, deployed app, narrated demonstration                     | TD, AN             | AT13             |
| R14 | Phone usability and touch controls (owner-required)                                                                                                         | TB, Appendix Bonus | AT14   |

## 4. Interface and user journey

### 4.1 Page regions

```text
Session navigation | Chat and inline tool cards | Live desktop
                   | Collapsible debug panel   | Selected tool details
                            < draggable divider >
```

The session navigation may collapse to preserve space. The main split is left chat/right desktop. The right side keeps the live desktop mounted while showing selected details below it or in an overlay that preserves the viewer. Only the selected session's desktop needs to be visible; other tasks operate independently of viewer visibility. [T2, A1–A4]

| Region             | Behavior                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session navigation | New session, session selection, deletion, running spinner, unseen-result dot, and error indicator                                                          |
| Chat               | Task input, streamed responses, inline tool cards, and run-specific stop/error controls                                                                    |
| Tool card          | Actual action, lifecycle status, elapsed/final duration, and type-specific result preview; click selects details and never re-executes an action           |
| Debug              | Collapsible chronological event list, counts, agent status, and expandable structured payloads; scoped to the selected session                             |
| Live desktop       | Connection/loading/expired/error states and the current session's live view; `Start desktop` when no desktop is available                                  |
| Tool details       | Full screenshot with capture time, command and output, or actual coordinates/text/key data; clearly distinguish a historical screenshot from the live view |
| Splitter           | Pointer and keyboard resizing with sensible minimum widths; collapsing navigation preserves access to controls                                             |

Target verification viewports are 1440×900, 1024×768, and 768×1024. They are test examples, not the only supported sizes. Avoid whole-page horizontal overflow; long command output may scroll within its own region. Controls require accessible names, keyboard focus, and status text in addition to color. Announce major task state changes without announcing every streamed token.

### 4.2 Responsive behavior (owner extension)

- Use Tailwind CSS utilities for layout, spacing, overflow, touch targets, and breakpoint behavior. The `compact` custom Tailwind variant covers widths below 768px and landscape widths below 1024px when height is below 500px; `touch` covers coarse pointers or devices without hover. No separate responsive stylesheet or CSS layout rules are needed.
- In compact layouts, expose **Chat**, **Desktop**, and **Details** view buttons. Each view uses the available width. A tool card or Debug event opens Details without executing the action again; closing Details returns to Chat. Focus follows explicit view changes.
- Keep one component tree. Switching views only changes Tailwind display utilities; the existing desktop iframe, chat runtime, draft, and selected event remain mounted. Returning to tablet/desktop width restores the horizontal splitter and its current split. View changes do not create a VM or restart a task.
- On tablets and desktops, retain simultaneous chat/desktop/inspector access and pointer/keyboard resizing. Short landscape phone layouts use compact views rather than squeezing two panels into an unusable height.
- Sessions opens a modal drawer with native focus containment, Escape/backdrop dismissal, and focus return. Creating or selecting a session returns compact navigation to Chat. Keep create, select, and delete controls reachable in a scrolling list.
- Use at least 44px touch targets for primary controls, 16px compact textarea text, safe-area padding, and available viewport height. Touch Enter inserts a newline; the visible Send button submits. Fine-pointer keyboards retain Enter-to-send and Shift+Enter-for-newline. Preserve browser zoom. Listen to the visual viewport for keyboard-driven height changes without replacing components.
- Confine long commands, structured data, messages, screenshots, and expanded Debug content to their own scroll regions. Keep the composer and desktop lifecycle controls accessible in compact and short viewports.
- A remote desktop is still a scaled view of its remote screen, not a mobile-native operating system. This change preserves the existing viewer and its input controls; it does not add a new VNC client or alter remote action coordinates.

[TB, Appendix Bonus; owner request for fully responsive Tailwind CSS implementation]

### 4.3 Example flow

1. The user opens session A and sends “What's the weather in Dubai?”.
2. A's desktop is prepared once. A displays a running spinner, and the model/tool loop starts.
3. Text and tool cards arrive progressively; the right panel shows A's desktop.
4. The user selects B. B's history and desktop state are shown, while A's run continues within the same open application tab.
5. If two-task mode has passed validation, B can start a separate task on its own desktop. Otherwise, B remains browsable and its draft editable while sending is temporarily unavailable.
6. A completes while B is selected: A's spinner becomes a blue unseen-result indicator. The application does not force navigation to A.
7. Selecting A presents its latest result and clears the indicator.

## 5. Session, task, and desktop behavior

A **session** is a persistent conversation. A **run** is one submitted task and its model/tool loop. A **desktop** is a temporary E2B resource. Their identifiers are separate; selecting a session never changes another run's identity or destination.

### 5.1 Session creation and desktop preparation

- `New session` creates an empty local session with an independent ID. Use an English default title; derive a title from the first user message without an extra model request.
- Creating an empty session, selecting history, and inspecting a tool result do not start a VM.
- Sending a task and clicking `Start desktop` are two entry points into the **same** per-session preparation operation. The first also starts a run after preparation succeeds; the second only prepares the desktop.
- If a usable desktop exists, reuse it. If preparation is in progress, join it. If none exists, create one. If it is confirmed ended, explain that a new desktop has no previous browser state before starting again.
- A temporary connection failure is not proof that the desktop ended; check/reconnect rather than creating duplicates blindly. The installed E2B Desktop 2.3.3 connection creates a fresh stream object without its prior URL; the server reconstructs the existing default noVNC URL using the public `getHost(6080)`. Successful explicit reconnection advances a viewer revision, reloading the iframe even when the address is unchanged. Actual process/stream behavior remains G2.
- Simultaneous clicks, React development remounts, and slow responses must not attach two desktops to one preparation attempt. Attempt cleanup after cancellation or deletion; if creation succeeds remotely but its result is lost, the validated finite sandbox timeout bounds the resource lifetime. Do not promise instantaneous cleanup after an abrupt disconnect.
- Preparation failures end loading, retain the user's draft, and provide explicit retry. Never send a model request with an unavailable desktop.
- Follow-up tasks reuse the session's valid desktop. Task completion does not immediately destroy it; show expiry accurately and release resources through deletion, explicit lifecycle actions, or timeout. Record the validated timeout policy at G2.
- Running-task capacity and live-desktop quota are different limits. If retained desktops exhaust the quota, explain the failed preparation and let the user end an idle desktop or wait for expiry before retrying. Never silently terminate another session's running desktop to make room.

This is a deliberate timing interpretation of the assignment's “a new VM starts each session”; sessions never share a desktop. [A7, AC; owner decision]

### 5.2 Execution capacity and navigation

- Each session may run at most one task at a time. During its run, retain an editable draft, disable additional sends for that session, and expose Stop.
- One-task mode is the required fallback. While A is running, B remains selectable, readable, and editable; its disabled send control explains that another session is running and provides navigation to that session.
- Two-task mode is conditional on G5. A and B have separate requests, event streams, cancellation controls, and desktops. A third run receives an explicit capacity message; no implicit queue is required.
- Reserve capacity before asynchronous preparation, prevent duplicate submission, and release it after completion/failure/confirmed stop handling. If remote cancellation remains uncertain, do not report the desktop as safe for a conflicting new run.
- Selecting another session changes the visible content, not the lifetime of an active run controller. All callbacks carry their original session/run association.
- Choose and document the supported limit after validation. Do not start two tasks and silently discard one when a service limit is reached. Handle the failed request explicitly.

### 5.3 Sidebar indicators

- Show a spinner through desktop preparation, model processing, and tool execution; it represents the whole run, not an individual tool call.
- When a run completes while its result is not being viewed, replace the spinner with a blue indicator and an accessible `New result` label.
- Clear the indicator when that session is selected and its latest result is presented in a visible application tab. A result already being viewed needs no unseen-result dot.
- Failure uses an error indicator with an explanation; stopped/interrupted runs are not presented as successful completions.
- Store the unseen-result state with session metadata so successfully saved unread results remain discoverable after refresh.

### 5.4 Stop, delete, and retry

| Action or condition                            | Required behavior                                                                                                                                                                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stop A                                         | Enter `stopping`; prevent new model steps and cancel supported requests/operations. Preserve completed events and partial output. Cancellation does not undo clicks or commands already executed.                                   |
| In-flight remote operation has unknown outcome | Report uncertainty, terminate the affected desktop if needed to prevent conflicting work, and require a new usable desktop before another run; do not mark the operation successful or leave it permanently pending.                |
| Delete idle/history session                    | Confirm the deletion, remove its history and unreferenced screenshot resources, save the change, and select another session or the empty state. A failed save must say the deletion is not persisted and may reappear after reload. |
| Delete running session                         | Explain `Stop and delete`; stop its continuation, remove the session, and attempt resource cleanup. Ignore late callbacks so they cannot recreate deleted state. Cleanup failure must remain visible outside the removed session.   |
| API or tool failure                            | Preserve useful output, identify the failing stage, and provide explicit retry or a new task. An SDK result containing an error is not a successful action.                                                                         |
| Retry                                          | Create a new run/attempt identity. Keep previous evidence. Do not automatically replay side-effecting clicks, typing, or Bash commands after uncertain failures.                                                                    |

Stopping or deleting A must not stop, clear, or reassign B. Controls operate on the identified run, not whichever session happens to be selected when a response arrives. [A2, A6, A7, AC; implementation defaults]

### 5.5 Refresh and reopening

Restore the last successfully saved histories and indicators. Previously nonterminal runs become `interrupted`, with an explanation that this application does not resume tasks after reload. Pending events without a known result become terminal errors with an interruption reason and unknown duration where necessary; preserve actual completed results.

Persisted sandbox IDs or URLs do not prove that a desktop remains alive. Treat the previous live connection as unavailable until checked; never auto-resume old tool steps or present old screenshots as a restored live desktop. Starting again uses an explicitly prepared desktop and informs the model that previous screenshots/browser state describe an earlier environment when applicable.

Page-exit cleanup is best effort. E2B timeouts bound abandoned resources; closing the tab does not guarantee instant cancellation of every in-flight remote action. [A6, A7; owner decision]

## 6. Event contract and derived state

### 6.1 Event identity and fields

Use a TypeScript discriminated union for action-specific payloads, including screenshot, click, type, key, scroll, Bash, and desktop lifecycle operations supported by the selected integration. Validate external data before it enters the store; do not conceal unknown input with `any` or unchecked type assertions. [T3, T5, A3, A5]

| Field                              | Meaning                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `id`                               | Stable unique event identity; lifecycle updates retain it                                                                      |
| `sessionId`, `runId`               | Owning session and task; `runId` may be null for standalone desktop preparation or cleanup outside an active task              |
| `operationId`                      | Owning API request; distinguishes preparation, chat execution, and cleanup within or outside a task                            |
| `sandboxId`                        | Actual desktop identity when available; null before creation succeeds                                                          |
| `toolCallId`, `parentEventId`      | Correlation to the SDK tool call and, for internal operations, the parent event                                                |
| `source`, `type`                   | Tool invocation or VM operation, and the discriminant identifying its action-specific payload                                  |
| `timestamp`, `sequence`            | Event creation time as Unix milliseconds plus a stable ordering value; order within a session, not by arrival of React updates |
| `payload`                          | Typed arguments and available results; include screenshot references, command/output, or actual action targets as appropriate  |
| `status`                           | Assignment-facing `pending`, `complete`, or `error`                                                                            |
| `phase`                            | `initiated`, `executing`, `completed`, or `failed`; both early phases map to `pending`                                         |
| `startedAt`, `endedAt`, `duration` | Actual execution timing when known; duration is milliseconds and null until measured, or if the outcome/timing is unknown      |
| `error`                            | Structured failure reason when relevant, including API/tool failure, cancellation, or interruption                             |

Measure execution duration around the operation on the executing side. A separate live elapsed label may use an estimated clock while pending; it is not the final duration. Do not infer execution time from the client's stream reception delay. For failed starts with no execution, display an unavailable duration rather than a fabricated zero.

The M1 implementation uses `[requestOrdinal, eventOrdinal]` as its stable sequence. The browser allocates the request ordinal before dispatch; each server recorder increments its local event ordinal. Updates retain both values. Chat carries transient typed data alongside SDK messages; desktop endpoints carry newline-delimited JSON events and a final connection/cleanup result. Assistant metadata carries session/run identity, and desktop capability tokens are bound to the session. These are implementation choices supporting the contract, not additional assignment requirements.

### 6.2 Coverage and counting

Record every tool invocation and every application-issued VM operation, including relevant creation, connection/stream setup, termination, screenshots, mouse/keyboard actions, and commands. A tool may produce several internal operations: link child operations to the tool event instead of confusing them with additional model requests. The G3 coverage check must identify missing instrumentation rather than silently exclude unobservable actions.

The primary action counters count distinct top-level tool attempts by action, including failed attempts. Updating a pending event to complete does not increment its counter. Debug additionally exposes VM operation counts and parent/child relationships. For example, a click tool followed internally by a screenshot is one click tool attempt, with a click operation and screenshot operation beneath it; the counters are labeled so the automatic screenshot is not presented as an extra model-requested screenshot.

G3 scope decision: “every VM action” is interpreted within the appendix's enclosing requirement to capture “all agent activity.” Record every model tool attempt and every application-issued E2B operation, including standalone lifecycle operations. The existing cross-origin noVNC iframe remains interactive, but exposes no manual-input callback to this application; manual human mouse/keyboard input is therefore outside the Agent event store. This is an explicit interpretation, not an assertion that human input is observed. Replacing the viewer or adding a remote input recorder would expand the integration beyond the chosen scope. The appendix permits reasonable documented decisions for ambiguity. Do not manufacture events from screen changes or claim an audit of all operating-system activity. Show coordinates, text, keys, or selectors only when actually supplied by the execution path. [A2, A3, AN]

### 6.3 Lifecycle and consistency

- Emit initiation and execution updates before waiting for the result; a completed result alone cannot provide a truthful live timeline.
- Upsert by event identity and accept only forward lifecycle transitions. Duplicate delivery cannot create extra cards/counts; late pending updates cannot overwrite terminal results.
- Terminal tool failures remain errors even when transported in a successful HTTP response. Stop/interruption settles unresolved events with an explicit reason; preserve already completed events.
- Route updates to the recorded session/run. Deleted sessions reject late updates, including delayed persistence writes. Once deletion is successfully saved, stale callbacks cannot restore it in memory or storage. Handle failed deletion saves as specified in section 8.
- Cards, details, counts, and debug read the same normalized event records. Counts and agent status are derived rather than independently incremented in several components.

Agent status is `executing` while a tool operation runs, `thinking` while an active task waits for model processing without a running tool, and `idle` after completion, stop, or failure. Desktop preparation has its own visible state. `Thinking` is a processing indicator, not a claim to expose the model's private reasoning. Run success/error/interruption is displayed separately from this three-state agent indicator. [A3, A6]

## 7. Architecture and technology choices

### 7.1 Request and display paths

```mermaid
flowchart LR
  UI[React dashboard] -->|Task and session context| API[Next.js server endpoint]
  API -->|Messages and tool definitions| Proxy[Anthropic-compatible forwarding service]
  Proxy --> Model[Claude model]
  Model -->|Text or requested tool action| Proxy
  Proxy --> API
  API -->|Execute tool| E2B[E2B desktop]
  E2B -->|Screenshot or action result| API
  API -->|Streaming text and events| UI
  E2B -->|Independent desktop stream| VNC[VNC viewer in the page]
  UI -->|Saved histories| Storage[Browser localStorage]
```

The Next.js server is the backend: it calls the model provider, executes tools using E2B, and streams results to the page. A separate backend service or database is unnecessary for this scope. The live desktop stream is independent of React chat updates; a model response does not itself operate the browser until the server executes the requested tool.

Server endpoints validate request shape and the association between the session, run, and desktop. Do not trust an arbitrary submitted sandbox ID as authority to operate or terminate it. Choose a minimal server-validated resource association suitable for the selected deployment; this does not require a new user account product. API keys stay in server environment configuration, never browser storage, client bundles, debug payloads, committed files, or screenshots in documentation. Viewer connection credentials are transient and excluded from persisted/debug exports.

Use finite model-step, request-time, and sandbox-lifetime limits. The implementation uses a 30-step model limit, a 4,096-output-token limit per model step, a 280-second request timeout, and a five-minute E2B desktop lease, with a 60-second Bash limit. Browser desktop preparation and cleanup requests have 90-second and 15-second timeouts respectively; timing out does not prove remote cancellation. A signed, expiring desktop token authorizes chat without exposing API keys. Reconnection uses only the remaining signed lease; cleanup still requires a valid signature but is permitted after lease expiry. Deployment and actual cancellation semantics remain subject to G1/G2; a duration limit ends with an explicit state and usable recovery controls. An explicit output limit avoids relying on SDK defaults that a forwarding route may reject. If the model reaches this limit, retain partial results and show a recoverable error instead of reporting successful completion. Preserve the upstream tool safety constraints when adapting the integration.

### 7.2 Stack responsibilities

| Layer                  | Proposed choice and purpose                                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application            | Next.js 15 App Router, React 19, and TypeScript; retain the upstream structure with compatible patched releases recorded in section 9.2                                            |
| Model and tool loop    | AI SDK 7 chat runtime and server-side tool loop, with its matching Anthropic provider and UI stream; section 9.2 records the installed versions                                    |
| Remote computer        | E2B Desktop SDK and the existing compatible VNC viewer, subject to G2                                                                                                              |
| UI state               | Jotai for session metadata, normalized events, selected tool/session, and derived state; use narrow subscriptions                                                                  |
| Chat state             | The SDK runtime owns live messages for each session; persistence snapshots it rather than maintaining a second independently edited message store                                  |
| Conventional API state | TanStack Query only if a concrete non-streaming query/mutation benefits from caching or request state; it does not replace the chat stream or create desktops on automatic refetch |
| Layout and styling     | Existing Tailwind CSS, shadcn/ui primitives, and resizable panels where compatible; no framework replacement for styling alone                                                     |
| Persistence            | A versioned localStorage snapshot and shared screenshot references, as defined in section 8                                                                                        |

Jotai follows the owner's preference and helps separate high-frequency event changes from the viewer. TanStack Query is optional, not a dependency to add merely because the app makes requests. Its automatic query behaviors must not accidentally repeat resource creation. See [Jotai subscriptions](https://jotai.org/docs/core/use-atom) and [TanStack Query defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults).

### 7.3 VNC rendering boundary

React 19 does not by itself enable React Compiler. Neither inspected upstream baseline configures it. M0 explicitly enables the stable compiler package through Next.js 15's `experimental.reactCompiler` configuration. The updated message renderer does not add manual `React.memo`. M2 created and measured the viewer boundary; enabling the compiler alone does not prove AT05. The uncompiled React component test records zero extra viewer commits during chat/tool updates, elapsed ticks, Debug, and capture selection; real remote continuity remains G2. The requirement is demonstrated rendering isolation, not the presence or absence of a particular API. See [React Compiler installation](https://react.dev/learn/react-compiler/installation) and [Next.js compiler configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/reactCompiler).

`DesktopViewer` receives stable connection props and does not subscribe to chat messages or the event store. Selecting a different desktop or changing its connection state may legitimately update it. After connection settles, streaming text, updating a tool card, opening debug, and selecting screenshot details must not trigger unrelated viewer renders or reconnect it. Showing a screenshot must preserve the live viewer's mounted connection. Verify with React Profiler or temporary render instrumentation, separating development mount checks from subsequent chat updates. [T6, A4]

## 8. Persistence and recovery

Persist a versioned snapshot containing sessions, messages, events, selected-session metadata, unseen-result state, and screenshot resources needed by saved history. Store each screenshot once and reference it from messages/events; adapt those references back into the selected SDK's message format only at the boundary that needs actual image content. Preserve the image quality required for inspecting the captured screen. Expiring image URLs alone do not preserve screenshot history. [T4, A2, A7; approved storage design]

The implementation coalesces stream-driven writes into one current snapshot per 500 ms so localStorage does not block the main thread for every token. Save promptly at meaningful boundaries such as tool completion, run completion, session changes, and deletion; use immediate snapshots for task boundaries, selection, deletion, and page exit; individual streamed events join the next 500 ms batch. Reload restores the latest successful save, which may omit the newest unsaved streaming fragment.

Use an atomic canonical snapshot write rather than replacing several independently updated history fragments. If serialization or storage fails, retain the previous valid saved snapshot and current in-memory state. Display a persistent `Changes are not saved` explanation with retry and an explicit way to delete selected history. Do not silently discard screenshots, truncate results, evict unrelated sessions, or claim persistence succeeded. Release unreferenced image resources after explicit deletion. Validate representative screenshot-heavy histories at G4; localStorage capacity is limited and must not be described as unlimited.

This failure rule also applies to deletion: if saving the deletion fails, the old snapshot may still contain that session. State that the deletion has not been saved and can reappear on reload; offer retry without presenting permanent removal as successful. Keep late task callbacks rejected in the current page regardless of the save outcome.

Hydrate storage on the client without an SSR mismatch. Validate the stored schema/version. Malformed or unsupported data produces a visible recovery choice without automatically overwriting the original stored value. Restore interrupted-run state according to section 5.5; do not restore abort controllers, live requests, secret connection URLs, or a false promise of a running desktop. No cross-tab consistency guarantee is required.

## 9. Technical validation gates

These gates remain required before delivery. Evidence for G1–G4 is recorded in [live-validation.md](live-validation.md) and [validation.md](validation.md), with live and simulated checks distinguished. The current standard-tool adapter completed the exact weather prompt on the deployed site through Firefox. Hosted screenshot/Bash execution, session isolation/unread results, event reconciliation, cleanup, and full-resolution history restoration passed. Earlier live checks cover reconnect, expiry, Stop, command failure, and desktop reuse; less-used action mappings retain deterministic coverage. Optional G5 is not accepted or advertised. The forwarding service's earlier native-protocol rejection remains documented rather than treated as a permanent service-level fix.

| Gate                               | Evidence required                                                                                                                                                                                                                                                                                                                 | Decision if unsuccessful                                                                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1: Baseline and provider protocol | The E2B source lineage is selected in section 2.2. Record a supported Node LTS/package manager and resolved Next.js/React/AI SDK/provider/E2B versions. Verify a supported model, the explicit forwarding configuration, headers, streaming tool arguments, and image tool results. Run relevant type/build checks after changes. | Make the smallest coherent compatibility update, including a supported SDK migration if necessary. Do not silently substitute Vercel Sandbox or claim a text-only API test proves Computer Use.                 |
| G2: Real desktop loop              | Create a desktop, connect its viewer, obtain a screenshot, perform a harmless action, return the result to the model, and clean up. Confirm separate session resources, live-desktop quota, expiry/reconnect behavior, cancellation behavior, and deployment/request limits.                                                      | Resolve the integration before final acceptance and delivery. Local implementation may proceed with mocks; report the unverified capability explicitly instead of treating mock success as live acceptance.     |
| G3: Event coverage                 | Compare real tool invocations and underlying VM actions with records, lifecycle timing, parent/child links, and counters. Investigate manual VNC input visibility.                                                                                                                                                                | Instrument missing application-issued operations. Resolve any remaining manual-input coverage ambiguity explicitly against A3/AN; a known gap cannot be relabeled complete without a documented scope decision. |
| G4: Saved screenshots              | Run the representative weather flow and additional history through save/refresh, inspect full screenshots, and deliberately simulate quota/corruption failures.                                                                                                                                                                   | Reduce duplicate representation first. If required histories still cannot fit, explain the measured limit and seek a specific storage decision; do not silently replace the required localStorage behavior.     |
| G5: Optional two-task capacity     | Run A and B with separate desktops, streams, events, and stop controls; verify provider/E2B limits, late results, and stopping/deleting A while B continues.                                                                                                                                                                      | Ship the explicitly supported single-task mode. Do not add queues or microservices merely to obtain this optional capacity.                                                                                     |

### 9.1 Forwarding service probe

The owner selected the assignment's Anthropic-compatible forwarding service. Public documentation and the logged-in console investigation indicate that current group names differ from the old assignment instructions: `cc` is restricted to Claude Code, while `claude-officially` is a candidate for third-party API use. This is an eligibility finding, not proof of Computer Use support. Confirm the actual selected token group and API base URL when credentials are prepared. References: [group documentation](https://docs.packyapi.ai/docs/token/2-group.html), [service FAQ](https://docs.packyapi.ai/docs/faq/CC.html), and [model listing](https://www.packyapi.ai/pricing).

**Explicit server-side provider configuration is required.** The historical `@ai-sdk/anthropic` 1.1.15 provider defaults to the official endpoint; changing the key alone does not select PackyAPI. M0 migrated to provider 4.0.49 and constructs a provider with `createAnthropic`, explicitly passing the server-side key and the validated `ANTHROPIC_BASE_URL`. The installed 4.0.49 provider also supports that environment variable as a fallback; the application still requires and validates it explicitly. Validate missing or malformed configuration before contacting the model; do not silently send a forwarding-service key to the official Anthropic endpoint. Keep this address in trusted server configuration rather than accepting a provider URL from a chat request. See [Anthropic provider configuration](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic) and the installed provider source/types.

The installed provider's request construction is tested with a fake HTTP response and bounded live probes. Production uses `ANTHROPIC_BASE_URL=https://slb-v1.api.fan/v1`, producing requests to `https://slb-v1.api.fan/v1/messages` with the tested `claude-officially` group. The example matches the tested SLB endpoint. The owner's local file retains its initial CF address unchanged; local live commands in the README override it explicitly. Do not supply the complete `/v1/messages` URL as `baseURL`, or copy a different client's host-only configuration. Recheck URL construction if the SDK/provider version changes. References: [PackyAPI service endpoint](https://docs.packyapi.ai/docs/register/) and [its separate Claude Code configuration](https://docs.packyapi.ai/docs/cli/2-claude.html).

The model remains `claude-sonnet-4-6`. M0 originally used native `computer_20251124` with zoom disabled and `bash_20250124`; native computer and Bash flows passed locally before the hosted compatibility change below. The server rejects other model IDs until their tool compatibility is reviewed. Match the model, tool schema, required headers, and provider implementation; do not mix examples from different SDK/tool generations. References: [Computer Use tool versions](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#earlier-tool-versions), [streamed tool arguments](https://platform.claude.com/docs/en/build-with-claude/streaming#input-json-delta), and [AI SDK Anthropic provider](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic).

M4 compatibility update: hosted requests reproduced intermittent rejection of the native `computer_20251124` tag. The current `computer` definition is a standard client function tool with explicit screen/action instructions, reusing the pinned SDK's public input schema. It preserves the tool name, typed results, E2B action implementation, event recording, screenshot-to-model loop, and existing history. `bash_20250124` remains native. This is an explicit protocol adaptation, not a claim that native Computer Use declarations work reliably through PackyAPI. A bounded two-request image probe passed with both tools available throughout. Hosted screenshot and Bash exchanges also passed. The Agent is instructed to use the visible browser for web research and website tasks, reserving Bash for command-line/filesystem work; the full visible weather flow passed on the deployed site, including mouse/keyboard actions, background completion, event reconciliation, cleanup, and saved screenshots. Unsupported tool declarations receive an actionable, sanitized UI error. Server logs retain only error name/status, not provider bodies or headers.

After credentials and paid validation are explicitly authorized, use a bounded two-request protocol probe before a full task: first request a harmless screenshot tool call and verify its streamed structured arguments; then return a controlled test image correlated to that call and verify that the model correctly identifies a known visual marker not disclosed in the prompt. Set a small output budget and prevent an uncontrolled loop. This establishes compatibility only for the tested token group, model, endpoint, tool version, and streamed exchange. A separate real E2B test is still required at G2. Do not wait for a supplier response when direct documentation and this minimal probe can establish the behavior.

### 9.2 Environment contract and preparation status

The implementation must document these server-side settings in `.env.example` and the README without real credentials. Local Next.js configuration may live in the ignored `.env`; deployment needs equivalent server environment settings. Vitest injects fake configuration and replaces model/desktop transports without loading the owner's credential file. The Next.js build and browser-test server may load local environment files, but explicitly force `AI_SERVICES_ENABLED=false`; no owner credentials are used for model or E2B requests. Any later live verification script must explicitly load its intended environment rather than assuming Next.js has initialized it. Preserve the owner's existing `.env` and avoid exposing values in logs or reports.

| Setting               | Role in the E2B implementation                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_SERVICES_ENABLED` | Explicit opt-in for real model and desktop operations; missing or `false` disables them, even when credentials are present. Keep disabled during local development and offline tests. |
| `E2B_API_KEY`         | Authorizes E2B desktop creation and operations; actual access and available quota require G2 validation                                                                               |
| `ANTHROPIC_API_KEY`   | Forwarding-service token from the selected group; actual model/tool access requires G1 validation                                                                                     |
| `ANTHROPIC_BASE_URL`  | Application-defined provider URL, explicitly consumed by the custom provider; use the expected address in section 9.1 for the initial PackyAPI probe                                  |
| `ANTHROPIC_MODEL`     | Application-defined model ID, explicitly read by the server; G1 establishes the compatible model/tool/provider combination before accepting it as the default                         |
| `SANDBOX_SNAPSHOT_ID` | Used by the Vercel Sandbox checkout, not by the selected E2B baseline; an existing value may remain locally but does not configure E2B                                                |

M0 preserves the owner's existing ignored, untracked `.env`. Adding examples does not update that file. Before later live validation, the owner must provide the base URL/model settings and explicitly enable services; having a key alone is insufficient. No credential validity, selected token permissions, or available credit is inferred from configuration presence.

The E2B working tree now uses Node 24.20.0 LTS (`.nvmrc`) and pnpm 9.15.1. The selected resolved versions are Next.js 15.5.25, React/React DOM 19.2.8, AI SDK 7.0.93, `@ai-sdk/react` 4.0.96, `@ai-sdk/anthropic` 4.0.49, E2B Desktop 2.3.3, Zod 4.5.4, and React Compiler 1.0.0. The lockfile is the reproducible dependency source. Keep Next.js on the patched 15 line; replace the unsupported historical AI SDK 4/model combination coherently instead of mixing old client continuation APIs with new tool schemas. See the [Node.js release schedule](https://github.com/nodejs/Release#release-schedule), [Next.js support policy](https://nextjs.org/support-policy), and [AI SDK 7 migration guide](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0).

The local foundation checks are type checking, lint, production build/start, configuration validation, actual SDK streaming with fake providers, tool success/failure handling, duplicate desktop preparation prevention, and stop/retry with late responses. Browser tests use a local server with live services disabled and separately intercept responses for simulated UI scenarios. Opening the app creates no desktop and sends no model request. A local test passing is not a live G1/G2 result.

These preparations enabled M0–M3 implementation and controlled local verification without service credit. They cannot guarantee that the selected token supports Computer Use or that real desktop/cancellation behavior matches the SDK contract. The owner supplied the name Qingjia Tsang and authorized the independent private repository `QingjiaTsang/agent-dashboard`. Deployment configuration, owner-managed collaborator invitations, and video remain delivery work. Vercel Sandbox funding and `SANDBOX_SNAPSHOT_ID` are not prerequisites for the selected E2B route.

## 10. Acceptance plan

Use deterministic checks for state transitions and real integration checks for provider, desktop, and viewer behavior. Mocked responses may test error handling but cannot satisfy live integration acceptance. Record the checks actually run and the supported execution limit. [T1–T6, A1–A7, AC, TD]

| ID   | Scenario and pass condition                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AT01 | Submit the Dubai weather task using real credentials and E2B. Observe streaming text, actual tool operations, the live desktop, and a final answer grounded in the obtained results; static cards or a mocked weather response do not pass.                                                                                          |
| AT02 | At the section 4 viewports, resize the main split using pointer and keyboard; use chat, session controls, desktop, selected details, and collapsible debug without page overflow or inaccessible controls.                                                                                                                           |
| AT03 | Inspect pending, completed, and failed cards with type/status/duration. Screenshot cards show a thumbnail and selectable full capture; Bash shows command/output; browser actions show true available targets. Selection never repeats the action or disconnects VNC.                                                                |
| AT04 | Reconcile the real execution with every required event field, forward lifecycle updates, timestamps/durations, chronological order, parent/child links, action counts, and agent status. Duplicate updates do not change counts; G3 coverage is resolved.                                                                            |
| AT05 | After the viewer settles, stream chat and tool updates, expand debug, and select a capture. Profiler/render evidence shows no chat-induced viewer renders or reconnects; the remote screen still updates. Session/connection changes are measured separately.                                                                        |
| AT06 | Create A and B; empty creation/history selection starts no VM. Send and `Start desktop` share preparation without duplicate desktops. Actual tasks have different session/desktop identities, and follow-ups reuse a valid desktop.                                                                                                  |
| AT07 | Start A, select B, browse its history and edit a draft. A continues and receives only its own updates. Completion creates A's unseen-result dot without navigation; selecting A clears it. In single-task mode B cannot submit until capacity is available.                                                                          |
| AT08 | Exercise model/API failure, tool failure, desktop startup/expiry, a time limit, and Stop. Preserve useful history, show the correct stage/outcome, prevent duplicate or uncertain replay, release safe execution capacity, and keep recovery controls usable.                                                                        |
| AT09 | Delete an idle session and a running A; deliver a late event and a delayed save callback. Neither memory nor reload resurrects a successfully saved deletion. A failed deletion save explicitly warns that the session may return after reload. Cleanup failure remains visible and B is unchanged.                                  |
| AT10 | Save and refresh completed history, screenshots, events, and unread indicators. Refresh during a task restores `interrupted`, not running. Quota failure keeps the prior snapshot and warns of unsaved changes; malformed storage offers recovery without silent overwrite.                                                          |
| AT11 | If advertising two-task mode, start A and B simultaneously, inspect each view, then stop/delete A. B continues on its own desktop with its own results. Reject a third run clearly. If this fails, document single-task mode and pass AT07 instead.                                                                                  |
| AT12 | Run the selected stack's type, lint, and production build checks. Review application source, including inherited code that remains in the submission, for `any`, untyped boundary data, and unjustified suppression/casts. Event payloads narrow through discriminants; third-party declaration files are outside this source audit. |
| AT13 | Complete the private repository and delivery checklist in section 11: author line, intended collaborators, genuine incremental commits and milestone PRs, reproducible English README, working deployment, and a five-minute video with sound demonstrating the required flow.                                                       |
| AT14 | Verify compact views at 320×568, 390×844, and 844×390; touch input, drawer keyboard focus, long content, short viewports, and iframe/draft continuity across views and breakpoints. Keep tablet/desktop resizing usable.                                                                                                                                                                                                         |

## 11. Implementation sequence and delivery

### 11.1 Milestones

The owner has approved local implementation and mock-based verification before funding real integration. Work follows the milestones below; all section 10 acceptance criteria are retained.

| Milestone                         | Completion criterion                                                                                                                                                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preparation                       | Completed: approved spec committed as `9b62cd7` on the E2B implementation branch.                                                                                                                                                                                                                                |
| M0: Local foundation              | Supported runtime and coherent dependencies; explicit provider configuration; no automatic cloud work on mount; local type/lint/build/start and simulated streaming, tools, failure, and retry checks pass. G1/G2 live checks remain pending.                                                                    |
| M1: Event flow                    | Committed as `d67cf8a`: typed lifecycle capture, normalized Jotai records, derived status/counters, and shared basic card/debug inspection. Session/run/request identity is carried end to end. Offline checks pass; real coverage remains G3.                                                                   |
| M2: Dashboard                     | Locally implemented: resizable desktop/tablet layout, useful tool displays, details, and debug. Test-only Profiler records zero extra viewer commits from chat/tool updates, elapsed ticks, Debug, and capture selection. Real viewer continuity remains a live check.                                           |
| M3: Sessions and recovery         | Locally implemented: create/switch/delete, isolated SDK runtimes, single-task capacity, canonical localStorage with shared images, interruption/error behavior, and simulated storage failures. Verify representative real screenshot history at G4 later.                                                       |
| M4: Live integration and delivery | After service access is ready and live calls are authorized, run bounded G1/G2 probes, then the real weather flow, G3/G4, and final acceptance. Fix discovered incompatibilities. Evaluate G5 only after reliable single-task behavior. Complete the README and authorized repository/PR/deployment/video steps. |

During authorized development, make small commits in real working order, each with one coherent purpose. Use English `type(scope): summary` titles, such as `feat(events): capture tool lifecycle` or `fix(sessions): ignore results after deletion`. Review the diff, stage only intended files, and run checks appropriate to that change. Organize PRs by reviewable milestones; do not fabricate incremental history at the end. The owner approved a continuous local goal: review and fix M1, complete M2 and M3, verify offline behavior and viewer rendering, and create reviewed local incremental commits. Paid calls, pushes, deployment, and collaborator invitations remain separate. Keep credentials and unrelated owner changes out of commits. [TD, AN; owner instruction]

### 11.2 Final submission

- Create an independent **private** GitHub repository for the submission, retain upstream history and attribution, and configure it as `origin`; `upstream` remains the source reference. The owner authorized this private repository setup and code delivery on 2026-09-07; `origin` is `QingjiaTsang/agent-dashboard` and `main` contains the submission. Draft PRs #1–#5 preserve the original milestone boundaries as retrospective review records, with unchanged commit identities/timestamps; the README links each scope.
- The English README begins with `Author: Qingjia Tsang`, using the owner's supplied full name. Include setup, environment variable names without values, baseline/resolved versions, architecture, product decisions, actual concurrency/refresh limits, verification evidence, and known limitations.
- Grant the assignment's requested collaborators access: `lingjiekong`, `ghamry03`, `goldmermaid`, and `EnergentAI`. The owner will send these invitations personally; the agent must not send them.
- Provide a deployed working app. The existing personal Vercel project `qingjiatsangs-projects/agent-dashboard` now deploys GitHub `main` to [agent-dashboard-henna.vercel.app](https://agent-dashboard-henna.vercel.app/). Next.js/Node 24 settings, sensitive API keys, the SLB route, and Corepack for the pinned pnpm version are configured for Preview and Production. Local credential files are excluded from deployment uploads. Existing protection settings are retained; an anonymous production homepage request passed. Hosted model/tool acceptance is recorded in live-validation.md, including the full browser weather task. A Ready deployment alone does not establish that the Agent works.
- Record a five-minute video **with sound** showing the split/resizing/debug features, `What's the weather in Dubai?`, session listing/switching/creation, and key code and decisions.
- Keep confidential original assignment documents and secrets out of public destinations. Retain the supplied originals in the parent workspace.

The assignment states a 24-hour deadline and an expected 2–4 hours of effort. The owner's actual start time and remaining time are not known; no schedule is inferred from this document's date. Prioritize required integration and architecture, then completeness and delivery, before optional concurrency. The owner subsequently added fully responsive phone support to the delivery scope. [TD, TB, assignment Timeframe and Evaluation Focus]

Repository-local Skills can document relevant, reviewed development guidance with provenance when that work is authorized. They are supporting material, not a substitute for working features, validation evidence, or a clear README. The current step does not install additional Skills or introduce commit automation.
