# BIZMIND — Living AI Headquarters: Office Redesign, Character Art and Real-Time Workflow Synchronization

## 1. Role and objective

Act as a senior game environment designer, isometric pixel artist, Phaser.js engineer, Laravel developer, real-time systems architect and QA engineer. Work directly in the existing BIZMIND repository. Study the attached screenshot and the current implementation before editing. The updated full-viewport headquarters is the baseline; preserve its navigation, inspector, workforce bar and workspace dock. This upgrade focuses on the office world, agent appearance and truthful synchronization of the living workforce with business analysis. Do not merely propose changes: implement and test them.

## 2. Audit and protect the working project

- Inspect the actual tile map, coordinate projection, room boundaries, furniture assets, sprite sheets, animation definitions, collision maps, pathfinding, camera, renderer and asset licenses. Identify the real integration points instead of assuming filenames or library versions.
- Trace the full CSV upload, validation, preview, commit, analysis run, agent tasks, AI provider calls, review, report and strategic plan publication. Inspect persisted task timestamps, event transport, polling intervals, mock mode and cache behavior.
- Check Git status and preserve existing uncommitted user work. Establish a safe checkpoint without committing secrets or unrelated changes. Never use destructive reset, database reset or blanket rewrites.
- Record baseline screenshots and run existing tests when available. Implement in small verified phases.

## 3. Office master layout

Keep a coherent isometric pixel-art office, not a 3D replacement. Use a functional floor plan with five dedicated workstations along the back, operations and a central conference room in the middle, kitchen/dining to the side, and lounge, recreation and garden toward the front/perimeter. Adapt the layout to the actual tile grid, sightlines and walkable space; the arrangement is conceptual, not fixed coordinates.

    BACK / PROFESSIONAL WORK ZONE
    [Mira] [Jon] [Lina] [Amara] [Dev]
    =========== MAIN CORRIDOR ===========
    [Operations] [Conference] [Kitchen/Dining]
    =========== ACCESS CORRIDOR ===========
    [Garden/Quiet] [Lounge] [Recreation]
    FRONT / EMPLOYEE FACILITIES

Give each zone a coherent floor treatment, readable entrances, appropriate partitions, and purpose. Use cutaway walls so characters remain visible. Do not insert doors without walls, duplicate doors at the same entrance, block paths, or leave furniture outside the building. Ensure every enclosed room has a reachable entrance. Keep clear circulation between all workstations and facilities; don't sacrifice usability to fit decorative objects. Update collision, room detection, navigation graph, interaction points and camera room targets with the layout. Validate every room, seat and important object is reachable.

## 4. Furniture arrangement and detailed pixel assets

- Mira: dual monitors, data terminal, server/storage rack, organized documents and office chair.
- Jon: sales dashboards on screens, charts, calculator, filing cabinet and organized workstation.
- Lina: marketing research screens, campaign planning board, reference materials and laptop/desktop.
- Amara: review workstation, strategy boards, report binders and a reading/review area.
- Dev: executive desk, monitor, strategic planning documents, bookshelf and appropriate meeting seating.
- Operations: shared monitoring displays, task status boards and collaboration stations; displays must reflect actual application data if presented as live.
- Conference: central table, sufficient reachable chairs for five agents, presentation screen, whiteboard and document props.
- Kitchen/dining: aligned cabinets, sink, fridge, appliances, counter, dining table and accessible chairs.
- Lounge: coordinated sofas, coffee table, reading materials, bookshelf and appropriate entertainment furniture.
- Recreation: arcade machines, console seating, pool table and board games, with space for realistic interactions.
- Garden: organized planters, greenery, benches and clear walking paths.

All furniture must share a consistent isometric projection, tile scale, lighting direction, palette and pixel density. Give surfaces readable material texture, subtle shading and contact shadows, and add restrained small props such as keyboards, mugs, lamps, books, handles and cables. Do not clutter desks or fill every empty tile. Align desks with chairs and monitors, chairs with tables, appliances with counters, and objects with walls where appropriate. Prevent floating, overlapping, misplaced or clipped objects. Correct depth sorting and occlusion for moving agents, including behind furniture and walls. Ensure walls, doors and furniture are visually consistent in all existing wall modes. Use original or properly licensed assets; update attribution as required. Do not use emoji, flat UI icons or blurry raster images as replacement game sprites.

For interactive furniture define a stable object ID, room ID, footprint, collision state, approach tile, interaction anchor, facing direction, allowed activities and occupancy rules. Reserve seats/objects to prevent agents from occupying the same position; release reservations on interruption or completion. Decorative objects do not need interactions. Avoid unnecessary expansion of the canvas; preserve camera fit, zoom, follow, room navigation and responsive resizing.

## 5. Character redesign: recognizable professional pixel-art agents

Create five distinct human pixel-art characters with coherent anatomy, expressive but understated faces, clear hair silhouettes and unique professional office outfits. Keep the actual agent names, roles and identities; the following appearance choices are suggested art direction, not changes to personality or identity:

- Mira: navy blazer, light shirt, neat short hairstyle, optional glasses, calm focused expression.
- Jon: charcoal or muted olive business-casual outfit, distinct hairstyle and confident expression.
- Lina: refined plum or cream professional outfit, distinctive hair silhouette, lively expression.
- Amara: tailored brown or charcoal blazer, distinctive hairstyle, composed analytical expression.
- Dev: tailored dark executive suit, restrained gold or neutral accent, composed expression and unique silhouette.

Use a unified sprite art specification. Choose a suitable native frame size after inspecting the current renderer and office scale (e.g. 32x48 or 48x64 source pixels if compatible). Provide enough facial resolution for eyes, nose and mouth to read at normal office zoom, with coherent proportions, natural skin tones, clean shading and no distorted features. Avoid oversized heads, uncanny faces, identical recolors and random pixel noise. Use nearest-neighbor/pixel-art rendering and compatible scaling; do not enlarge characters until they dwarf furniture. Create dedicated matching higher-resolution pixel portraits for agent cards and inspector instead of stretching tiny map sprites. Use consistent palette and recognizable facial/hair features across portrait, directions and frames.

Support all directions needed by the existing isometric movement system. Keep foot anchors, frame dimensions, pivot and visual proportions consistent. Implement or improve idle, walk, seated typing, reading, reviewing, presenting, talking/listening, eating/drinking, relaxing and other existing leisure interactions. Align hands with desks, chairs with seated bodies and feet with ground tiles. Avoid sliding, teleporting, clipping, flicker, abrupt changes or animation resets. Add subtle blinking and natural idle variations if feasible. Preserve existing dialogue, audio, personality and simulated needs. Use procedural pixel assets or compatible licensed source assets if art-generation tooling is unavailable; report any art limitations honestly.

## 6. Investigate the one-second analysis before changing timing

The screenshot includes the label 'Mock analysis #15'. Treat this as evidence that the displayed run may be mocked, not proof of how all runs behave. Determine whether the reported approximately one-second completion comes from mock mode, cached results, reused tasks, short genuine processing, a background job whose progress is not exposed, timestamps with poor precision, or another verified cause. Inspect actual provider requests, responses, run identifiers, job execution, status transitions and measured durations without exposing API keys or sensitive business data.

Ensure actual production analyses use the configured real AI workflow. Keep mock/demo mode explicitly labeled and separate. Never silently switch to mock data when a real provider fails. Preserve legitimate caching with a truthful cached-result indicator. Do not add artificial API delays, increase token use for visual effect, or make users pay for unnecessary work. Do not remove existing safety, validation or error handling.

## 7. Real-time synchronization: actual work drives the simulation

The backend is the authoritative source of task status. The pixel office represents those statuses as an illustrative animation; characters are not themselves performing computation. Use the existing event transport if it is adequate; otherwise implement a compatible event feed or cursor-based polling with measured latency, suitable for the current Laravel/local deployment. Prefer push where supported, but do not add an unnecessary infrastructure dependency. Maintain authoritative persisted state and reconcile on reconnect.

Trace and map the real lifecycle (adapt names to the actual workflow): upload and validation; data preparation; sales analysis; marketing analysis; review/synthesis; strategic plan generation; publishing. Mira, Jon, Lina, Amara and Dev must reflect only tasks actually assigned to them. If two tasks run concurrently, visualize both concurrently; if a stage waits for another, show waiting. Do not invent a conference meeting, discussion or approval as actual work unless that backend event exists. Simulated social conversations can remain separately labeled.

Implement or reuse an event contract that provides run ID, event ID or sequence, agent/task ID, actual status, stage, server timestamp with adequate precision, and optional genuine progress or safe summary. Persist meaningful events and timestamps; don't log secrets, raw private business records or hidden model reasoning. Map semantic statuses to existing animations:

- Queued/waiting: visible queued/waiting state; stop unrelated leisure when appropriate, prepare to work without claiming active computation.
- Running: interrupt idle activity safely, navigate to the assigned work location and play a relevant work animation; show actual running status immediately, even while the character walks.
- Reviewing/collaborating: use conference or review animation only for the corresponding real workflow stage. If walking would outlast the stage, use an appropriate brief local animation instead.
- Completed: update status and task duration immediately, stop ongoing work animation or transition safely, expose output when genuinely available.
- Failed/cancelled: stop the relevant work activity, show accurate error/cancellation and existing permitted retry options.

Keep status changes and visuals driven by the same run. Never require agents to arrive at desks before starting backend work. Never block completion on walking, meetings or animation length. Use measured end-to-end event delivery, an appropriate fast polling interval during active work if necessary, and lower activity when idle; report actual latency. No fake percentage bars; use indeterminate indicators where real progress cannot be measured. Preserve provider rate limits and avoid repeated analysis calls due to UI refreshes.

## 8. Upload-to-work experience and fast completion

Immediately acknowledge file selection/upload. During upload, preview or validation, show only the actual import phase and relevant genuine events. Do not claim AI analysis has started before the existing trigger/confirmation. When analysis truly begins, show all assigned agent states, stage activity and live run duration. Interrupt leisure safely when a real task begins. After analysis, return agents to existing idle/social behavior without hiding completed status.

For a genuine one-second run, the live view must still complete in one second (plus measured transport/render latency). Show a completion summary and retain the event timeline so no stage is lost. Provide an optional clearly labeled 'Replay actual workflow' or preserve the existing replay feature: use recorded event order and durations; offer slower playback (e.g. 0.25x or a readable presentation mode) if needed. Replay must show recorded events, display actual duration separately from playback duration, never rerun API calls, and never overwrite live statuses. Do not force replay or delay real results. If replay is open when a new run starts, make the live run visible/accessible immediately.

## 9. Reliability and state management

Handle refresh, reconnect, missed/duplicate/out-of-order events, retries, cancellation, parallel tasks, multiple runs and business switching. Use stable run/agent/task identifiers, cursor/sequence ordering and idempotent handlers. Scope all subscriptions, requests and records to the authorized business. Avoid duplicate Phaser instances, listeners, timers, polling loops and task requests. Preserve active run state across inspector tabs, workspace drawers and office resize. Disable conflicting controls only where necessary. Keep live and replay timelines separate. Handle stale connections explicitly, never fabricate progress when offline. Maintain accessible text statuses and reduced-motion behavior.

## 10. Implementation and testing

Phase A: audit, baseline and safe checkpoint. Phase B: floor plan, collision/pathfinding and furniture. Phase C: character sprites, portraits and animations. Phase D: diagnose short analysis, instrument real events and synchronize backend and frontend. Phase E: fast-run replay and final polish. Phase F: regression testing and documentation. Verify each phase before moving on; keep existing work intact and do not stop at a design plan.

Test actual routes and available automated tests. Check visual results at normal zoom and zoomed-in views, all room entrances, wall modes, depth ordering, object interactions, agent pathfinding, seating, portraits and animation continuity. Test actual successful analysis with authorized test data and configured provider only when available; test mock mode separately, very short and longer runs, cache, concurrency, failure, reconnect, refresh, replay, and switching businesses. Verify upload/preview/commit, reports, strategic plan, current single-page UI, inspector, fullscreen, theme and responsive behavior. Confirm no new console errors, duplicate jobs, broken assets, leaked subscriptions, secret exposure or data loss. Use controlled synthetic event fixtures for timing tests without unnecessary paid AI requests; clearly distinguish fixtures from real integration tests.

For synchronization acceptance, compare persisted server start/end events, actual measured duration, frontend receipt time and animation/status transitions. Confirm completed status does not wait for animation and the frontend never reports work before it actually begins. Report measured latency and timestamp precision instead of inventing a guarantee of exact zero-latency networking. If provider access or other test infrastructure is unavailable, state the limitation and do not claim an end-to-end pass.

## 11. Final delivery

Provide before/after screenshots when possible, updated room plan and object/asset inventory, character art and animation specifications, modified files, root cause of one-second runs (or unresolved evidence), real event architecture, actual timing measurements, test results and limitations. Document new configuration or migration requirements, if any, and how to run the project. Preserve existing Laravel, AI providers, business data, security, workflow and Phaser architecture. Do not rewrite the whole system or redesign the newly improved application shell unnecessarily.

Final directive: make the office organized, visually detailed, professional and alive. Make each agent recognizable. Make real work visible as it happens and keep simulated life distinct from computation. Never trade truthful execution status or performance for cinematic effects. Imagine. Plan. Build.
