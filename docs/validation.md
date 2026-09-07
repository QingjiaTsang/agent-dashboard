# Local validation evidence

These checks use deterministic substitutes and do not certify real PackyAPI, E2B, or VNC behavior. Vitest injects fake credentials. The Next.js build and browser-test server may load local environment files, but live services are explicitly disabled. No owner credentials are used for model or E2B requests.

## M1 event flow

Reviewed and committed as `d67cf8a`. Tests cover request/run ownership, lifecycle transitions, deduplication, late updates, server timing, pre-execution validation, parent/child operations, cursor coordinates, and shared screenshot resources.

## M2 dashboard

- Reviewed and committed as `6b39fcc`; its milestone checks passed 58 Vitest tests, including existing model/desktop failure and retry scenarios.
- Production build includes Next.js lint and TypeScript checks. The inherited metadataBase warning awaits the final deployment URL.
- Six Chromium scenarios cover safe startup, failed-tool recovery, shared event/card/detail records, and pointer/keyboard resizing at 1440×900, 1024×768, and 768×1024. Screenshot inspection confirms left chat/right desktop and no whole-page horizontal overflow.
- `tests/page.test.tsx` wraps the actual `DesktopViewer` in a test-only React Profiler. After the iframe's load state settles, it delivers three text updates, pending/completed tool events, an elapsed-time tick, image output, Debug expansion, capture selection, and run completion. **Additional viewer commits: 0.** The iframe DOM node also remains identical.
- Vitest uses normal React with automatic JSX, without React Compiler. The production app explicitly enables the compiler. No profiler instrumentation or global debug hook is shipped.
- The iframe and screenshots in these scenarios are substitutes. Actual remote pixels, input continuity, and account/stream behavior still require live G2/G3 validation.

## M3 sessions and recovery

Verified locally on 2026-09-07: **75 Vitest tests in eight files and 10 Chromium scenarios pass**, as do TypeScript, ESLint, and the production build/start. The M2 viewer Profiler scenario still measures **0 extra commits** after these changes. An explicit same-URL reconnect separately replaces the iframe, as intended.

- Session tests use actual SDK `Chat` runtimes with controlled transports. They cover separate desktop ownership and valid-lease reuse, background completion, visible/latest-result acknowledgement, draft retention, expiry, failed cleanup, deletion during preparation, late events, and prevention of successful completion after page-exit cancellation.
- Persistence tests cover a single canonical image copy, reference/owner validation, image reconstruction for subsequent model requests, restored interrupted tools, 500 ms batching, unsupported/corrupt data, quota failure, delayed-save deletion safety, and retry without resurrection.
- Production-browser checks cover A running while B remains editable, A's unseen result, different task desktops, restored histories and captures without automatic cloud work, refresh during a task, explicit corrupt-history replacement, and failed deletion persistence followed by successful retry/reload.
- Desktop/tablet screenshots were inspected at 1440×900, 1024×768, and 768×1024. Restored screenshot inspection and the session drawer were additionally inspected at 768×1024. Long historical captures scroll inside the inspector; opening it preserves the live iframe when one exists.
- The installed E2B Desktop 2.3.3 SDK is exercised against a loopback endpoint. A newly connected SDK object has no initialized stream URL; the reconnect helper uses its public host resolver and existing noVNC defaults. The API regression test prevents a redundant stream start. This verifies SDK-object behavior, not a live remote stream.
- Review checked standards and spec independently. Spec findings about the fresh E2B stream object and same-URL iframe reconnection were fixed and rechecked. A separate page-exit regression prevents an asynchronous abort callback from changing an interrupted task to completed. No unresolved local review findings remain.

Browser artifacts are generated under ignored `test-results/`. Substitute desktops and captures are labeled or supplied by test fixtures; the normal app does not fake model results. Browser tests exclude Next.js's route-announcement alert when checking the app's storage warning.

## Acceptance coverage at the M3 handoff

| Specification | Local evidence                                                                                                         | Remaining real acceptance                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| AT02–AT03     | Resizing, tool cards/status/duration, full details, and navigation in component/Chromium checks                        | Real result contents and VNC interaction                                              |
| AT04–AT05     | Typed event lifecycle, counters, parent/child identities, timings, duplicate/late rejection; measured viewer isolation | G3 actual operation coverage/manual VNC visibility; G2 remote continuity              |
| AT06–AT10     | Session ownership, single-task capacity, failure/stop/delete/expiry, reload, image persistence, corrupt/quota recovery | G2 actual resource/cancellation limits and G4 representative real screenshot capacity |
| AT12          | Type/lint/build and source review; no application-authored `any` or TypeScript error suppressions                      | Repeat after any live-integration fixes                                               |
| AT01, AT13    | Live weather flow and external delivery not performed                                                                  | Full real flow, private delivery and deployment                                       |
| AT11, AT14    | Optional two-task/phone modes not advertised                                                                           | Separate optional work after required acceptance                                      |

After live validation is authorized:

1. **G1:** Confirm the token group and endpoint; perform the bounded streaming tool-call/image round-trip probe for the selected model/tool versions. Record the tested configuration without keys.
2. **G2:** Create one real E2B desktop; verify iframe pixels/manual input, reconnect on the same lease, follow-up reuse, Stop, cleanup, expiry, account quota, and deployment time/stream limits.
3. **AT01/G3:** Run `What's the weather in Dubai?`; reconcile actual model calls and underlying VM operations with recorded events and counters. Resolve manual-input observability against the assignment wording.
4. **G4:** Save the real flow plus additional screenshot history, refresh, inspect full captures, and record size/capacity. Fix or explicitly resolve any measured limit; do not silently discard screenshots.

G1–G4 remain open; optional G5 is deferred and the supported execution limit is one task per open application tab. Author identity, private origin, PRs, deployment, invitations, and the narrated video remain separate delivery work. Passing these offline checks completes the local implementation goal, not the final assignment submission.


## M4 production and history-capacity regression

On 2026-09-07, after runtime milestone `605832a` and the known-failure cleanup wording correction, the production build, TypeScript, ESLint, and **11 Chromium scenarios** passed. The inherited metadataBase warning remains tied to the eventual deployment URL. Application source still contains no authored `any` types or TypeScript error suppressions; two targeted Next.js image-rule exceptions render runtime base64 captures directly.

The new capacity test restores **40 image resources across four sessions**, with ten screenshot cards in the selected session, all 40 image/event/message references retained, and more than **2.5 MiB** of serialized history. Each resource uses the existing 53,901-byte, 2400×1256 demo PNG as a payload fixture. Full-resolution display, session switching, draft persistence, and reload all pass. Repeating a fixture establishes behavior at that payload size; it is not 40 distinct live model captures and does not establish a universal screenshot-count limit.

The same isolated Chromium context fills its native localStorage until genuine `QuotaExceededError` responses occur, without replacing `Storage.setItem`. Editing the draft then shows `Changes are not saved` while retaining the exact preceding snapshot. Removing only the test padding and selecting `Retry saving` persists the draft; reload recovers it and the images. No model/desktop API request or iframe is created. Existing browser cases separately retain corrupt-history and failed-deletion recovery coverage.

The initial new-test invocation exposed an ES-module fixture path in the CommonJS Playwright runner; replacing that test-only path with the project-relative fixture path resolved loading. All 11 browser cases then passed in 22.2 seconds. No application module configuration was changed.


Final Vitest verification passed **79 tests in nine files** with `pnpm exec vitest run --maxWorkers=1 --testTimeout=30000` (29.0 seconds). Earlier default-timeout runs during high host CPU load exceeded the five-second harness limit in changing test cases: the step-limit/Profiler cases, then a desktop-retry case. They did not produce assertion mismatches. The final invocation changed only test-runner concurrency/time allowance; product limits, repository defaults, and assertions were unchanged. The complete suite, including the viewer Profiler's zero-extra-commit assertion, passed. TypeScript and ESLint also passed after the final code/test changes.


## Hosted compatibility release verification

The standard computer-tool adapter passed all 81 Vitest tests, TypeScript, and ESLint. After clarifying the tool description to match explicit screenshot execution, the 33 provider/route tests passed again. Vercel built and deployed the final runtime commit `8ea0da7` successfully. Real hosted screenshot/Bash, visible-browser weather, background completion, 25 structured events, cleanup, and five-image restoration are recorded in [live-validation.md](live-validation.md).

A later local production rebuild was stopped after prolonged build time; compilation had succeeded in 3.4 minutes, but the full build did not finish. This canceled attempt is not recorded as a successful build, and the eleven production Chromium scenarios were not rerun against it. Their preceding recorded result remains the browser regression evidence; current production-build evidence comes from Vercel. The local server was restarted in development mode with process-only live settings and the owner's `.env` unchanged. Its first homepage compilation took 233 seconds on this host. No paid model or desktop request was made by that homepage check.
