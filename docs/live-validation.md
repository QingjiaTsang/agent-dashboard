# Live validation notes

Date: 2026-09-07. These chronological records distinguish local, provider-only, and hosted validation. Earlier failures and interim limits remain recorded under their original headings.

**Latest investigation:** a recurrent production HTTP 400 was reproduced as an output-limit mismatch: the installed provider defaults to 128,000 output tokens, while the tested forwarding route accepts at most 64,000. The chat route now explicitly limits each model step to 4,096 output tokens. The offline regression and bounded provider image round trip pass; production verification of this fix is recorded in the final section when completed.

## Environment and budget

- The owner's `.env` contained the two service keys and `ANTHROPIC_BASE_URL=https://cf.api.fan/v1`, but no model selection and no enabled live-services flag. The test process explicitly sets `ANTHROPIC_MODEL=claude-sonnet-4-6` and `AI_SERVICES_ENABLED=true`; the file is preserved unchanged.
- The public PackyAPI billing configuration and actual consumption logs agree on the `claude-officially` group with multiplier 7. The initial two model requests consumed **0.071736 platform credits**: 0.044562 and 0.027174. This is platform credit consumption, not a statement of cash exchange value.
- The first weather attempt added eight billed model requests totaling **0.816538 credits**. Those ten entries total **0.888274 credits**, leaving approximately **0.111726** from the initial 1-credit balance. Testing paused at that point. The owner subsequently reported topping up to **50.11 credits** and explicitly authorized continued testing. E2B's exact billed usage was not checked.
- No key, connection capability, or raw authenticated request is included in this document. Temporary probe files are outside the repository and use runtime credentials.

## Model protocol probe

The installed AI SDK 7.0.93 and Anthropic provider 4.0.49 sent two streamed requests to `/v1/messages`, without automatic retries. The first had a 192-token output limit and the second a 128-token limit.

1. `computer_20251124`, zoom disabled, produced exactly one structured `screenshot` tool call. The stream contained four tool-input argument deltas. Usage: 1,957 input tokens and 33 output tokens.
2. A PNG containing a randomly chosen visual marker was returned as the result of that same tool call. The marker was not included in the prompt. The model correctly read `ORBIT 550` and identified the light blue background. Usage: 1,144 input tokens and 30 output tokens.

This verifies the tested model/group/endpoint combination's streamed tool arguments and image round trip. It does not by itself verify every tool action or a complete agent task.

## E2B and viewer checks

- The initial application attempt created a desktop in 21.6 seconds, but the browser's 45-second preparation limit expired during stream setup. The request also included development-route compilation. The UI exposed the raw `BodyStreamBuffer was aborted` message. A subsequent direct SDK cleanup check confirmed that this first desktop was already absent.
- A regression test reproduces the premature cutoff with a delayed stream result. Preparation now permits 90 seconds and translates genuine timeout failures into an actionable explanation. Both new tests pass; all 77 Vitest tests, TypeScript, and ESLint pass after the fix.
- A second application attempt succeeded: creation took 23.1 seconds and stream setup 21.0 seconds. Real XFCE desktop pixels appeared in the embedded noVNC viewer after initialization.
- A manual click opened the remote Applications menu. Explicit reconnection kept the same desktop and preserved the open menu; it recorded connection and running-state checks without another creation or stream-start operation. End desktop completed in 5.7 seconds and removed the viewer.
- Manual VNC input works, but its click is not recorded by the current application-issued-operation event adapter. This observed gap remains an explicit G3 coverage decision; it is not marked complete.

## Visible weather attempt, Stop, and saved history

- A new session prepared a different desktop (24.0-second creation, 23.0-second stream setup). The real agent took four screenshots, clicked twice, and typed the weather URL into Firefox. The screenshots were returned to the model and appeared in both the conversation and inspector. Seven completed tool attempts had corresponding VM child events.
- The task requested no more than five tool calls in natural language, but the model exceeded that limit. This prompt was not an enforced execution budget. The operator stopped the single attempt after seven completed actions, while the next action was being streamed; no second weather attempt was submitted. Future budgeted probes must enforce their step/request cap in code.
- **AT01 did not pass.** The last screenshot shows `https://wttr.in/Dubai` in the address bar with its suggestion still open. The agent had not yet pressed Enter, and no weather result or final grounded answer was obtained. This does not establish that the website or provider blocked access.
- Each completed tool took 18.3–24.9 seconds. Per-action connection and running-state checks alone took roughly 12–14 seconds combined. This measured overhead consumes much of the five-minute desktop lease and should be investigated before another paid weather run; its network/service cause is not established.
- Stop returned the agent to idle, preserved completed actions, marked the incomplete next action interrupted, and terminated the desktop in 5.7 seconds. All three desktops created during this test session were confirmed absent or terminated. This verifies this cancellation path, not all remote-operation cancellation races or automatic lease expiry.
- After a full page reload, the four 1024×768 screenshots and all 33 events remained available. Every restored screenshot loaded at full natural resolution; selecting the last capture showed its full-size historical image. No iframe or fresh desktop appeared. This is a small real history sample, not the representative capacity limit required by G4.
- Reload exposed misleading fallback text attributing a previously stopped partial tool to the reload itself. The fallback now says the tool was interrupted before history restoration, without guessing the cause. Existing saved error strings remain preserved.

## Interim verification scope before provider recovery

The initial native computer/image exchanges passed, but the later provider rejection below blocks accepting that combination as reliable. G1–G4 remain open: resolve provider compatibility, complete the weather task, inspect remaining action types and lifecycle/counter coverage, resolve manual-input observability against the assignment, test representative saved-history capacity, and verify expiry/deployment limits. Optional parallel execution remains disabled. No final assignment acceptance is claimed.

The preparation fix is covered by two regression tests and the real retry. A subsequent request-scoped connection change removes repeated connection/health requests from later tools in the same run. Regression tests first reproduced the redundant connection, then verified sharing across computer/Bash, isolation across requests, and rejection after lease expiry. All 79 Vitest tests, TypeScript, and ESLint pass. The prior M3 production build and ten Chromium scenarios are recorded separately in [validation.md](validation.md); they were not rerun for these live-validation changes. These fixes form the next reviewed local runtime milestone, authorized by the owner after reviewing the successful weather run. No push or deployment was performed.

## Continued test after top-up: provider compatibility blocker

The owner reported a balance of 50.11 credits and authorized continued tests. A new visible session submitted the exact assignment prompt, `What's the weather in Dubai?`, under the application's existing hard limits of 30 model steps and 280 seconds.

- Desktop creation and stream setup succeeded in 20.9 and 21.4 seconds. The first real screenshot completed in 22.6 seconds and reached the UI.
- The following model request failed with HTTP 400, `packy_invalid_request_error`. The service rejected the `computer_20251124` tool type and listed `computer_toolset_20260801` among its accepted types. This is not a weather-site access failure or a demonstrated balance shortage.
- The application preserved the screenshot and seven events, returned to idle, and automatically terminated the affected desktop in 5.4 seconds. All four desktops created during the visible tests were confirmed absent or terminated. The conversation shows the current generic provider failure message.
- The successful first request was billed at **0.056070 credits**. The failed follow-up and four diagnostic failures had no corresponding consumption entries at final refresh. Together with the initial tests, the observed billed total was **0.944344 credits**; the console rounded this to **0.94**. The post-top-up tests added **0.056070** to the observed total.
- Three further minimal requests, with no E2B actions and a 64-token output cap, all reproduced HTTP 400. Each outgoing request contained `anthropic-beta: computer-use-2025-11-24` and the expected native tool type. A fourth controlled request added `?beta=true`, matching the official SDK's beta endpoint convention, and failed the same way. There were no automatic retries. This rules out the missing-header and missing-query-marker hypotheses for these probes; the provider's internal cause remains unknown.
- The [official Computer Use compatibility table](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#compatibility), read on 2026-09-07, still specifies `computer_20251124` plus its beta header for Sonnet 4.6. Its new `computer_toolset_20260801` protocol requires other supported model generations and changes tool names/input handling. The [official TypeScript beta client](https://github.com/anthropics/anthropic-sdk-typescript/blob/main/src/resources/beta/messages/messages.ts) uses `/v1/messages?beta=true`. Neither source establishes that PackyAPI correctly forwards the old protocol.

**Next decision:** establish a provider route that honors the documented Sonnet 4.6 native beta protocol, or explicitly choose and validate a supported model/tool migration. Do not silently replace the native tool with a custom tool, change the model, or label the successful initial requests as proof of continued compatibility. The connection reuse change passed local regression checks, but its real latency improvement remains unmeasured because the next model request failed before a second action.

The browser remains on the real test history with no active desktop. No further full weather retries were made after the reproducible protocol rejection.

## Endpoint comparison and successful weather acceptance

After the owner asked to continue, the logged-in PackyAPI Dashboard listed `https://www.packyapi.ai`, `https://cf.api.fan`, and `https://slb-v1.api.fan` as its endpoints. Each candidate used the same existing token and native model/tool configuration; no token group or account setting was changed.

1. One 64-token, single-call screenshot probe succeeded on the SLB endpoint, and one succeeded on the main-site endpoint.
2. An identical control on the original CF endpoint also succeeded. The evidence therefore indicates time-varying service behavior, not a confirmed endpoint-specific fix.
3. The SLB endpoint passed the bounded two-request protocol/image probe. It requested one screenshot, then correctly read a fresh `ORBIT 549` marker and light blue background from the returned PNG. The two requests used 1,957/33 and 1,144/29 input/output tokens, respectively.
4. The local server was restarted with process-only `ANTHROPIC_BASE_URL=https://slb-v1.api.fan/v1`, `ANTHROPIC_MODEL=claude-sonnet-4-6`, and `AI_SERVICES_ENABLED=true`. The owner's `.env` stayed unchanged.

The visible application submitted the exact assignment prompt, `What's the weather in Dubai?`, in a new session. Desktop creation took 21.1 seconds and stream setup 20.4 seconds. The agent opened Firefox, searched Google, captured the weather result, and completed its answer. The final text matched the displayed result: 101°F (approximately 38°C), sunny, 0% precipitation, 41% humidity, and 14 mph wind, with the page's Monday 11:00 AM observation label. These are observations from that test, not a current weather forecast published by this document. **AT01 passed for this run.**

### Event, viewer, and session evidence

- Nine completed tool attempts (five screenshots, three clicks, one type) produced 25 total events: nine tool events and sixteen VM events. Every event's structured JSON was inspected through the UI: 25 unique IDs, one owning session, chronological timestamps, completed states, nonnegative durations, valid start/end ordering, and correct parent tool/operation/run relationships.
- Connection reuse recorded only one connect and one health check for the nine tool attempts. The first click took 10.7 seconds versus approximately 24 seconds in the earlier run; later clicks took 6.5 and 6.3 seconds. Later screenshots took approximately 10.7, 10.5, 1.5, and 10.8 seconds. Variable network/service latency remains, so these observations are not a universal speed guarantee.
- Selecting a historical screenshot while the model continued showed the older desktop capture in the inspector while the live viewer displayed Firefox. Opening details did not replace the visible live desktop with the capture. Existing Profiler tests separately establish rendering isolation.
- While A ran, B's old history was readable, B's draft remained editable, and B's Send button was disabled with the explanatory capacity message. Returning to A showed additional completed actions from the time spent viewing B. No A results appeared in B. After reload, B retained its draft and old history without A's weather answer.
- Completion produced the blue unread-result indicator while the latest answer was not in view; viewing the latest answer cleared it. This run did not test completion while a different session remained selected, so that exact AT07 condition still has only the existing local test evidence.
- The desktop reached its five-minute lease while the completed history was being inspected. The UI removed the viewer, showed `Desktop expired`, and explained that the next task would use a fresh desktop. A read-only E2B `Sandbox.getInfo` check returned `SandboxNotFoundError`, confirming actual expiry. All five desktops created across these live-validation sessions are now absent or were confirmed terminated.
- After a full reload, the final answer, all 25 events, and five original 1024×768 screenshots remained available and loaded successfully. Selecting the last capture displayed the weather page at full resolution. No live iframe, model call, or new desktop was created by restoring or selecting history.

### Actual costs and remaining scope

The console recorded **1.364092 additional platform credits** across fifteen model requests in this continuation: **0.204182** for the five diagnostic requests and **1.159910** for the ten-request successful weather loop. Including earlier attempts, the observed total is **2.308436 credits**, with a displayed remaining balance of **48.69**. E2B's exact billed cost was not inspected. No additional paid tasks were submitted after this successful run.

The owner can continue reviewing the successful result in the visible browser. No new application code or dependency change was needed in this continuation; the earlier uncommitted fixes retain their 79-test/type/lint evidence. No commit, push, or deployment was made.

Remaining items include live Bash/other action coverage, a follow-up task that reuses a still-valid desktop lease, the exact background-completion/unread scenario, manual VNC event scope, representative history capacity, and deployed request/resource behavior. Small real histories and local quota/corruption tests do not establish an unlimited storage guarantee. The observed provider interruption remains a reliability limitation even though the complete task now passes.


## Incremental milestone and session/Bash acceptance

The owner authorized a local commit before continuing and ongoing incremental commits after each independently verifiable stage. Commit `605832a` records the desktop preparation/connection fixes and the preceding live evidence; its pre-commit checks passed all 79 Vitest tests, TypeScript, and ESLint. No history was rewritten and no push or deployment occurred.

The next visible run used the same process-only provider configuration and created session `154429b2-0142-4c5b-a620-a2c369f2cd52`:

- A Bash command wrote `ORBIT-731` into an explicitly requested temporary file and read it back with exit code 0. A completed while B remained selected throughout preparation and execution. B's weather history and edited draft stayed intact; Send was disabled while A ran, then enabled. A's spinner became a visible blue `New result` indicator without navigation. Selecting A presented its answer and cleared the indicator. This verifies the exact AT07 scenario with real services.
- A follow-up read the same file, without recreating it, and returned the original marker. Both tool records contained the same actual desktop ID, distinct run/request identities, and only one creation/stream-start pair. The two Bash tool durations were 15.7 and 16.4 seconds. A new request connected independently to the existing VM. This verifies valid-lease reuse for AT06.
- A deliberately failing harmless command produced `EXPECTED_STDOUT`, `EXPECTED_STDERR`, and exit code 7. Both tool and VM command events became failed with measured durations; the inspector retained the complete output and exit code. The loop ended without automatic replay, preserved prior success, released capacity, and terminated the affected desktop in 5.4 seconds. A read-only E2B lookup confirmed its absence.
- This known failure exposed imprecise cleanup wording claiming an uncertain outcome. The notice now describes a tool failure or interruption; explicit error/output evidence stays visible. The existing conservative cleanup behavior is preserved.
- Using `Edit and retry`, a new task inspected a fresh desktop and verified that the old temporary file was absent, returning `FRESH-DESKTOP-OK`. The screenshot and Bash shared one request connection even though their executions overlapped. The actual desktop ID differed from the original. Explicit End desktop completed in 5.5 seconds, and a read-only E2B lookup confirmed this desktop was also absent.
- Reload restored the final recovery answer, the failed command output, all 24 events, and the new 1024×768 screenshot without creating an iframe or cloud task. The five tool attempts comprise four Bash commands and one screenshot; only the intentional command failure is an error. All seven desktops created across the live-validation sessions are now absent or were confirmed terminated.

The console listed seven new billed model requests totaling **0.483920 platform credits** (0.055712, 0.058820, 0.059366, 0.063966, 0.066212, 0.076608, and 0.103236). The cumulative observed total is **2.792356 credits**, and the refreshed balance displays **48.21**. E2B's exact cost was not inspected. No model/group/key changes or further paid tasks were needed.

The manual-input scope is resolved explicitly in spec §6.2: the appendix frames the event pipeline as recording all Agent activity, so model tools and application-issued E2B operations are recorded; human input in the retained noVNC iframe is outside that adapter. The existing interactive viewer is preserved. This documented interpretation does not claim that manual clicks are captured or that every operating-system action is audited.


### Capacity and remaining delivery boundaries

The separate production-browser capacity check passed with 40 image resources across four sessions and over 2.5 MiB of serialized history. Its 53,901-byte demo PNG fixture is distinct from the real service captures; the actual browser storage quota and recovery were exercised without a mocked storage exception. See [local validation](validation.md) for the exact coverage. This complements the saved live histories without claiming unlimited storage or identical quotas across browsers.

Real weather, Bash output/failure, valid-lease follow-up, exact background completion, fresh-desktop recovery, and the recorded lifecycle paths now have live evidence. Less-used mouse/key/scroll mappings and adversarial deletion/late-event cases retain deterministic coverage rather than exhaustive live proof. The temporary provider rejection remains a known reliability limitation. Deployment streaming/resource limits, owner-managed collaborator access, and the narrated video remain separate delivery work. Author identity, private origin, and milestone review PRs were completed in the subsequent repository-delivery step documented in the README. Optional two-task and phone modes are not advertised.

The final local regression passed 79 Vitest tests (using the explicitly documented host-load allowance), 11 production Chromium scenarios, TypeScript, ESLint, and the production build. The localhost:3000 browser now serves that production build with the same process-only live settings; loading/restoring history itself sends no model or desktop request. The owner's `.env` hash remained unchanged.


## Authorized Vercel deployment preparation

On 2026-09-07, the owner authorized deployment to `qingjiatsangs-projects/agent-dashboard` and transfer of the necessary local keys. Preview and Production have the two API keys as sensitive variables, plus `AI_SERVICES_ENABLED=true`, `ANTHROPIC_MODEL=claude-sonnet-4-6`, and the previously validated SLB base URL. Existing Vercel Authentication protection is retained. No collaborator invitation was sent.

The first build failed before dependency installation because Vercel supplied Node 24.19.0 and pnpm 9.15.9, while the repository required at least Node 24.20.0 and exactly pnpm 9.15.1. The Node range now includes 24.19.0 while retaining the local 24.20.0 pin. Vercel's documented `ENABLE_EXPERIMENTAL_COREPACK=1` selects pnpm 9.15.1; the next build installed the frozen lockfile successfully. No application dependency was upgraded or downgraded.

The deployment file inventory also showed that Vercel CLI uploaded the ignored local `.env` as source. `.vercelignore` now explicitly excludes credential files, retaining only the example. The two initial deployments were removed successfully before hosted acceptance; the replacement must pass a fresh upload inventory and build. Project environment configuration remains the intended server credential source; the owner's local file is unchanged. A successful hosted build and the live task path are still required.

## Hosted provider rejection and standard-tool adaptation

The replacement upload inventory contained `.env.example` and no credential files. Subsequent CLI builds stalled during compilation; their internal cause was not established. After the owner connected GitHub, the same `ed62a23` source passed compilation, type validation, page generation, and deployment. All diagnostic CLI builds were canceled and temporary instrumentation was removed. Production is [agent-dashboard-henna.vercel.app](https://agent-dashboard-henna.vercel.app/), with GitHub `main` connected. A request without account cookies returned HTTP 200 and the expected app title; existing project protection settings were not changed.

The owner reported a model failure after deployment. Vercel logs identified HTTP 400 `packy_invalid_request_error`: the service rejected the native `computer_20251124` tag. Two visible, single-screenshot attempts reproduced the generic model failure before a tool ran. Both E2B desktops were prepared successfully and explicitly ended; no complete hosted weather retry was attempted at this stage.

Bounded probes used the existing token, no desktop, one request each, and 64–192 output-token caps. Some identical native requests failed and later succeeded. Removing the older Bash beta header did not resolve rejection. Adding the official SDK's `?beta=true` marker produced successful individual calls, but a subsequent image probe still failed at its first request. CF also rejected the full native configuration. A listed alternative model, Sonnet 5, returned the same rejection. These results do not establish a reliable native route or the forwarding service's internal cause. The temporary beta-address change was not retained.

The adopted compatibility boundary sends `computer` as a standard client function tool. Its public input schema still comes from the pinned Anthropic provider, but its native tag and native computer beta header are not sent. An explicit description provides screen dimensions and action semantics; the E2B operations, validation, event ownership, result shapes, screenshot feedback, and native Bash tool remain in place. This is a disclosed protocol change rather than a claim that the earlier native declaration became reliable. The official [earlier Computer Use versions](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#earlier-tool-versions) continue to document native support, while the [beta SDK implementation](https://github.com/anthropics/anthropic-sdk-typescript/blob/main/src/resources/beta/messages/messages.ts) explains the investigated address convention.

Two bounded standard-tool image probes passed. The first read `ORBIT 353` and a light-blue background. The second kept both computer and Bash available on both requests, called screenshot once, then correctly read a fresh `ORBIT 526` marker and its blue background without another action. The second pair used 1,500/33 and 2,519/58 input/output tokens. These are synthetic images for protocol validation, not real E2B captures. Hosted desktop actions remain a separate check.

The serializer regression first failed against the native request and now passes with the application's standard tool declaration. The reported provider rejection also has a route-level regression: the UI identifies rejected tool configuration, and server logs contain only error name/status instead of response bodies or headers. All 81 Vitest tests, TypeScript, and ESLint passed. The deployment build and real hosted task must still verify this change. The owner's `.env` remains untouched; no model/group setting was changed.

### First hosted acceptance of the adapter

Commit `7dbf5e3` deployed successfully through GitHub. The Vercel production build completed in 54 seconds, including type/lint checks; the compiler portion took 21.5 seconds. On the production URL, the visible test took one real desktop screenshot in 661 ms, executed `echo ONLINE-731` in 315 ms, and returned an accurate desktop description and marker. The inspector showed stdout and exit code 0. Eight events were present before explicit desktop termination, which added the ninth event.

The next new session submitted the exact assignment weather prompt. It completed one screenshot and two Bash calls, returning a weather answer supported by `wttr.in` command output. This confirms a successful hosted multi-step exchange, but it does not verify browser mouse/keyboard interaction: the desktop remained on its initial screen. The Agent instructions now direct web research to the visible browser and reserve Bash for command-line/filesystem tasks. Both completed test desktops were explicitly ended. A further visible-browser weather run is required to verify the intended demonstration path.

### Hosted visible-browser weather and persistence acceptance

Commit `ce00cd4` deployed successfully. A fresh production session submitted exactly `What's the weather in Dubai?`. The Agent opened Firefox, entered `https://wttr.in/Dubai`, pressed Return, captured the weather page, and returned an answer matching the displayed current conditions: sunny, 96°F (109°F feels like), 14 mph wind, six-mile visibility, and no precipitation. These are observations from this test, not a continuing weather report. The final historical capture and live viewer both showed the weather page. **The hosted visible-browser AT01 flow passed.**

- Nine completed tools comprised five screenshots, two clicks, one type, and one key. There were 24 events before cleanup and 25 afterward: nine tool records and sixteen VM records. All 25 structured event records were read through the UI and verified for unique IDs, one owning session, chronological timestamps, completed states, nonnegative durations, valid start/end ordering, and existing parent references.
- Creation took 2,097 ms and stream startup 915 ms. Tool durations ranged from 96 to 943 ms. Only one connection and one health check were recorded for the whole run. The five-minute lease and 280-second application limit were not reached. The project API confirms Node 24.x, Fluid Compute, and `iad1`; this is a successful bounded request, not an exhaustive timeout-boundary test.
- A remained active while the operator stayed in B's previous screenshot/Bash history and edited its draft. A displayed its running indicator, then a blue `New result` indicator; B's Send control became available after A finished. B retained its own marker and draft without A's weather answer. Selecting A showed the complete result.
- End desktop completed in 139 ms. Reload then restored the answer, all 25 events, and five complete 1024×768 screenshots, with no live iframe. B's independent draft and old result survived reload; selecting its history also created no live viewer.
- All five desktops created during this hosted investigation were explicitly ended. No further paid task was submitted after the successful browser flow. The PackyAPI console displayed **45.95** remaining credits and **5.05** cumulative consumption. Its previously observed balance was 48.21, a rounded decrease of 2.26 across the owner's initial attempt, diagnosis, and hosted checks. E2B's exact billed cost was not inspected.

Reviewing the real event trace also corrected the standard tool description: mouse/keyboard/scroll/wait return completion text, and a separate screenshot observes their visual result. Execution code and result shapes were already correct. This clarification does not claim automatic captures that the event store did not record. No dependencies, token group, model setting, or owner credential file changed.

Engineering delivery is now supported by the recorded local and hosted evidence. The original native forwarding declaration remains unreliable; the standard-tool adapter is the verified path. Less-used actions and adversarial races retain deterministic coverage, concurrent task execution remains disabled, and closing the browser does not promise durable execution. Collaborator invitations and the narrated video remain owner-managed submission work.


## Recurrent HTTP 400: explicit per-step output limit

After responsive delivery, the owner reported the generic model error again and confirmed sufficient credit. Production logs on `eb268bd` showed repeated `AI_APICallError` responses with status 400 while desktop preparation succeeded. Logs contain error name/status only; they do not establish the response body of each historical request.

A bounded comparison on the same configured SLB endpoint, model, key, and standard-computer/native-Bash definitions established a concrete cause:

- A single forced screenshot request with a 192-token output cap succeeded (1,500 input / 33 output tokens), without executing a desktop action.
- Removing only that cap sent `max_tokens: 128000` and failed. The returned Bedrock validation error stated `max_tokens: 128000 > 64000`, the maximum allowed for the selected Sonnet 4.6 route. This was a request-parameter rejection, not evidence of insufficient credit.
- Installed `@ai-sdk/anthropic` 4.0.49 selects a 128,000-token default for Sonnet 4.6. The application previously inherited it. [AI SDK streamText documentation](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text) defines `maxOutputTokens` and applies the top-level setting to subsequent steps unless overridden.
- A two-request provider check with 4,096 tokens per step passed: the model requested a screenshot, then correctly identified a generated PNG's undisclosed `ORBIT 304` label and blue background. The calls used 1,500/33 and 2,519/43 input/output tokens. This probe used a generated image, not a real E2B desktop.

The route now sets `maxOutputTokens: 4096` for every model step. A response ending because of that limit preserves partial output and emits an explicit recoverable error. Model, tools, service endpoint, keys, retries, and existing task/desktop time limits are unchanged.

The new route regression runs the actual Anthropic request serializer against an HTTP fixture that rejects output limits above 64,000. Before the fix it reproduced the owner's exact generic error; afterward both the first request and the screenshot-result request send 4,096 and complete. A separate regression verifies that truncated output is not marked as successful. All 35 chat/provider tests, TypeScript, and ESLint pass. Provider probes made four requests total, three successful and one rejected; actual billing was not inspected. No E2B desktop was created for those probes.
