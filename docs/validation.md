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

## Acceptance coverage and deferred checks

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
