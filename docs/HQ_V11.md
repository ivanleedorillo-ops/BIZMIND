# BIZMIND Headquarters V1.1

## Audit and checkpoint

The existing Headquarters uses a single lazy Phaser Canvas scene, browser-local personality and needs simulation, and an authenticated workflow feed. The scene uses 64 × 32 isometric tiles, A* with occupied tiles, and reservations for destinations and two-person conversations. The HTML inspector and saved replay work independently of Canvas. Business analysis, workflow status, and stored results belong to the existing Laravel pipeline.

The original floor uses colored areas and glass props to imply rooms. Furniture mostly routes to a room inspector. The characters use separately generated directional textures with a small number of poses. Camera navigation is fixed, and work playback derives its states from persisted events. The user-facing office already distinguishes local role-play from actual backend activity.

The repository has no Git HEAD commit. The pre-change Headquarters sources, tests and documentation are checkpointed in `.tooling/bizmind-hq-v1.1-before-20261212-143313.zip`. The checkpoint excludes environment files, uploaded sales and database records.

## Implementation plan

| Phase                        | Work                                                                                                                       | Verification                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1. Audit and protection      | Checkpoint, inspect scene, engine, policy boundaries and asset setup.                                                      | Record the original browser walkthrough and visible frame intervals.                                  |
| 2. Rooms and environment     | Define real rooms, corridors, doors and a shared collision map. Build layered isometric furnishings and focus-aware walls. | Verify access between rooms and doorway-only boundary crossings.                                      |
| 3. Characters and animation  | Generate an original directional atlas with role-specific silhouettes, clothes and movement and interaction poses.         | Inspect rendered characters and verify pose transitions.                                              |
| 4. Interactions              | Define reservable furniture, expand local needs, coordinated activities and dialogues.                                     | Exercise shared use, conflicts, needs and interruption by business work.                              |
| 5. Workflow synchronization  | Derive visual work and conference stages from saved events and show existing task evidence.                                | Rehearse a mock run, recorded replay and API failure indications using saved or simulated test input. |
| 6. Navigation and atmosphere | Add focus, follow, zoom, pan, wall modes, fullscreen and opt-in local effects.                                             | Check keyboard controls, mobile layout and reduced-motion behavior.                                   |
| 7. Qualification             | Measure frame intervals, visually review the finished office and rerun Headquarters and application regressions.           | Record observed results, caveats and screenshots.                                                     |

## Implementation record

| Phase | Changes and decisions                                                                                                                                                                                                             | Verification                                                                                                                                                                                  |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Checkpointed the existing office, engine, walkthrough and project documents. Kept the Laravel workflow as the source of analysis state.                                                                                           | The original browser walkthrough passed. The visible Chrome sample measured a 16.7 ms median and 16.7 ms p95 across 180 frame intervals.                                                      |
| 2     | `office-map.ts` defines 11 rooms, corridor connections and door crossings. `office-art.ts` draws the original floor, furniture, signage and window panels. `office-scene.ts` applies automatic, full and cutaway wall visibility. | Tests cover every door in both directions, all desk and meeting seats, interaction tiles, static walls and open-door traversal.                                                               |
| 3     | `office-characters.ts` generates the shared directional sprite atlas and portraits. `office-animation.ts` maps movement, work and interaction state to poses.                                                                     | Tests check pose selection across all 18 activities, desk work, meeting participation and walking. Desktop visual inspection covered the overview and a zoomed character.                     |
| 4     | `office-personalities.ts` and `office-life.ts` add focus and stress, food preparation or collection before meals, shared recreation, history and coordinated celebrations. Tile reservations enforce exclusive interaction slots. | Seeded simulations exercised all 18 activities, checked overlapping reservations each step, confirmed a five-agent celebration and verified access to each work desk when office life pauses. |
| 5     | `activity.ts` and the Headquarters page use authorized task states and persisted review events for work labels, document links and recorded conference playback. Recorded playback holds the meeting for 7.3 seconds.             | Laravel regressions cover retry and rate limits. Frontend tests cover task labels and recorded meeting seats. Chrome used the queue, Reverb and replay with a mock provider.                  |
| 6     | `office.tsx`, `office-scene.ts` and `office-inspectors.tsx` add pan, bounded zoom, fit, room focus, follow, fullscreen, portraits and furniture inspection. `office-audio.ts` generates opt-in sound locally.                     | The Chrome walkthrough exercises the controls.                                                                                                                                                |

## Scope details

Sound starts muted. The day and night cycle, sound and simulated needs are browser-session settings. Casual dialogue, artwork, audio and schedules run locally. The atlas uses 27 reusable poses per direction for each character. Related gestures share poses, including those used for reviewing, talking and recreation. The optional restroom is outside the floor plan. A mock provider covered the workflow integration and failure handling. Live provider latency and billing were outside the test scope.

## Final verification

- Seven Node tests passed, including all 18 activities, shared coffee, meals, reading and lounge breaks, three-person conversations, and collision checks across four deterministic runs.
- 119 Laravel tests and 10 MariaDB integration tests passed. TypeScript, formatting, lint and the production build passed. The build reports the existing optional font fallback and large chunk warnings.
- The Chrome Headquarters walkthrough passed on desktop and at a 420 px mobile viewport. It checked furniture inspection, full and cutaway walls, wheel zoom, drag, fit, follow, fullscreen, opt-in sound, needs changes, tab and user pauses, live mock handoff, offline recovery and recorded review. The browser observed zero provider requests during idle activity.
- The Chrome MVP journey passed the synthetic CSV, sales analytics, forecast, queued mock analysis, saved plan, print layout and invitation-to-report flow.
- The final 3-second Chrome sample recorded 180 visible frame intervals, a 16.7 ms median and a 16.8 ms p95. The matching pre-upgrade sample had a 16.7 ms median and p95. Caching the floor as a single texture eliminated repeated rendering of the static floor graphics. These timings apply to the local test session.
- Captures from the synthetic walkthrough are in `.tooling/headquarters-v11` as `office.png`, `agent.png` and `recorded-review.png`. The local app health and sign-in responded with HTTP 200.

## Dialogue and expressive animation

The pre-change office, frontend tests and project notes are checkpointed in `.tooling/headquarters-before-expressive-dialogue.zip`.

- `office-dialogue.ts` stores local topic libraries, speaker turns, reactions, preparation intervals and reading-time rules. The library chooses topics using activity, room, simulated time, recent activities and professional relationships.
- `office-life.ts` tracks independent groups, reserves routable places before starting a session, remembers recent topics and grows a small relationship score through completed interactions. A new assignment interrupts the affected group and clears its temporary props and reservations. Shared sessions include coffee, meals, recreation, reading, gardening, short walks, document exchanges and celebrations.
- `bubble-layout.ts`, `office-bubbles.ts` and `office-bubbles.css` keep dialogue constrained to the visible viewport while Phaser handles character movement. Crowded bubbles wait for a clear position. The atlas renders directional speaking, listening, expressive and seated poses. A handoff uses one prop with a giver and receiver.
- `office-responses.ts` draws temporary furniture responses for actions such as preparing coffee, rinsing a cup, opening cabinets, using a screen and adding marks to a whiteboard. The office keeps the existing room and furniture collision map. Room names are shown through the navigation and inspector.
- `office-work-notes.ts` derives workflow cues from authorized task states and saved events. Office dialogue uses local templates, and the backend workflow remains the source of task status, failure reasons and confirmed findings.

The animated exchanges use pixel-scale hand attachments and stylized body poses. Optional activity suggestions wait for a free agent and expire after 70 simulated seconds. Audio, preferences, conversation history and relationships are local to the current office session. Live provider validation remains a separate milestone.

### Dialogue verification

- Eleven Node tests passed, covering all 23 activities, collision checks, separate groups, three-person conversations, conversation timing, prop ownership, viewport placement, priority interruption and notes grounded in recorded workflow data.
- The 119 Laravel tests and 10 MariaDB integration tests passed. TypeScript, formatting, lint and the production build also passed. The local app and built office asset responded with HTTP 200.
- Chrome verified concurrent bubbles without overlap, camera follow, dialogue settings, conversation history, an item exchange, live mock work and a persisted review cue after the reviewer reached the table. The existing desktop and mobile Headquarters tests and the full CSV-to-forecast-and-report walkthrough passed.
- The visible Chrome sample contained 180 frame intervals, with a 16.7 ms median and a 16.8 ms p95. No provider resource requests were observed during the idle office test.
- Review the local captures in `.tooling/headquarters-dialogue`. They include `concurrent-dialogue.png`, `item-handoff.png`, `recorded-review.png` and an 11-second `item-handoff.mp4` from a synthetic workspace.
