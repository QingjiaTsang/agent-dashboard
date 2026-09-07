# Local validation evidence

These checks use deterministic substitutes and do not certify real PackyAPI, E2B, or VNC behavior. Live services are disabled for the production browser-test server. Tests never load the owner's credentials.

## M1 event flow

Reviewed and committed as `d67cf8a`. Tests cover request/run ownership, lifecycle transitions, deduplication, late updates, server timing, pre-execution validation, parent/child operations, cursor coordinates, and shared screenshot resources.

## M2 dashboard

- 58 Vitest tests pass, including existing model/desktop failure and retry scenarios.
- Production build includes Next.js lint and TypeScript checks. The inherited metadataBase warning awaits the final deployment URL.
- Six Chromium scenarios cover safe startup, failed-tool recovery, shared event/card/detail records, and pointer/keyboard resizing at 1440×900, 1024×768, and 768×1024. Screenshot inspection confirms left chat/right desktop and no whole-page horizontal overflow.
- `tests/page.test.tsx` wraps the actual `DesktopViewer` in a test-only React Profiler. After the iframe's load state settles, it delivers three text updates, pending/completed tool events, an elapsed-time tick, image output, Debug expansion, capture selection, and run completion. **Additional viewer commits: 0.** The iframe DOM node also remains identical.
- Vitest uses normal React with automatic JSX, without React Compiler. The production app explicitly enables the compiler. No profiler instrumentation or global debug hook is shipped.
- The iframe and screenshots in these scenarios are substitutes. Actual remote pixels, input continuity, and account/stream behavior still require live G2/G3 validation.

## Deferred acceptance

M3 adds session navigation, lifecycle isolation, canonical localStorage snapshots, reload interruption, and corruption/quota recovery. G1–G4 in the specification still require authorized real integration; optional G5 is deferred and the supported execution limit is one task. Author identity, private origin, PRs, deployment, invitations, and the narrated video remain separate delivery work.
