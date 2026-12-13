# BIZMIND Headquarters V1.1.4 architectural review

The owner approved the proposed floor plan and doorway schedule. V1.1.4 implements that layout on local Artisan. The proposal, baseline, and implementation evidence are included for comparison.

[Proposed floor plan](reviews/hq-v114/proposed-plan.png) · [Existing floor plan](reviews/hq-v114/baseline-plan.png) · [Existing office, Operations and garden in Chrome](reviews/hq-v114/baseline-views.jpg)

## Research and design decisions

| Reference                                                                                                                                                                                                           | Application to the headquarters                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole Building Design Guide separates public entry, private work, meeting, food preparation and social functions. Spark Architects demonstrates a small office with related facilities grouped around circulation.  | Retain the west public entrance, provide a short route to the conference room, and give each private workroom a primary hall door. The staff lounge, kitchen and garden open onto circulation. [WBDG office buildings](https://legacy.wbdg.org/building-types/office-building) · [Spark Beijing Office floor plan](https://www.archdaily.com/600198/spark-beijing-office-spark-architects)                                                                                                   |
| The 3dor office uses a porch to make the outside-to-inside threshold legible and an open transition between work and meeting space. The GSA plan illustrates circulation among distinct work settings.              | Draw the arrival landing as part of the building entrance. Preserve both hall links through reception because one leads to workrooms and meeting space and the other leads to amenities. [3dor Office](https://www.archdaily.com/1033441/3dor-office-3dor-concepts) · [GSA workplace requirements study](https://www.gsa.gov/system/files/2015_03_-_presentation_-_Introduction_to_Requirements_Development.pdf#page=64)                                                                     |
| University of Maryland Extension illustrates soil holding roots in pots and raised beds with clear working paths alongside.                                                                                         | Produce a single bed with a recessed soil surface, separate rooted foliage, and clearance for watering. Put freestanding containers directly on the floor. [Indoor pots](https://www.extension.umd.edu/resource/potting-and-repotting-indoor-plants) · [Raised beds](https://stage.extension.umd.edu/resource/growing-vegetables-raised-beds)                                                                                                                                                |
| Project Zomboid uses a low cutaway to keep wall locations readable. The Sims 4 treats rooms and their boundaries as a constructible unit. Unpacking shows recognizable small objects arranged visibly on furniture. | Keep low bases visible in Cutaway, derive rendering and navigation from the same edges, and attach small props to recognizable supports. [Project Zomboid wall cutaways](https://projectzomboid.com/blog/news/2018/12/nightzedding/) · [The Sims 4 Build Mode](https://cdn-assets-ts4.pulse.ea.com/Guide/TheSims4_Players_Guide.pdf#page=3) · [Unpacking](https://store.steampowered.com/app/1135690/Unpacking/)                                                                             |
| Phaser distinguishes sprite origins, world position, display coordinates and depth. Its camera converts screen input to world coordinates and its tilemaps separate rendering and collision.                        | Validate footprints in world space, sort fixtures from ground anchors and connect door leaves to edge occupancy. Keep the existing A* grid and identify physical walls even when hidden from view. [Phaser game object components](https://docs.phaser.io/phaser/concepts/gameobjects/components) · [Phaser camera transforms](https://docs.phaser.io/api-documentation/class/cameras-scene2d-basecamera) · [Phaser tile data](https://docs.phaser.io/api-documentation/class/tilemaps-tile) |

Reference art is for study. The proposed material, furniture and foliage changes use original BIZMIND artwork. The floor plan represents an in-game layout in tile units.

## Baseline and confirmed causes

The attachment contains the brief and three screenshot descriptions. It includes no image files. An isolated Artisan instance rendered fresh Chrome captures of the entire office, all eleven rooms and the targeted Operations and garden views with a synthetic business. Inspection used those reproductions. Snapshot `03a5a21` in `.tooling/hq-v114-baseline` preserves the previous scene, frontend tests, plan and state without changing the application index.

- **Door density.** The map declares 20 hinged doors plus five doorless tile edges, grouped into three passages. Garden traffic can enter through two doors on its north wall, an open edge between them and a separate wide opening from the lounge. Sales and Marketing both have hall doors plus a two-tile connecting gap. The room rectangles also contain six tile overrides that create niche-like wall returns. Two empty tiles are isolated by furniture. They are Sales `[5,1]` and Strategy `[11,9]`.
- **Operations exterior projection.** The pale rectangle visible behind the west lobby wall reproduces independently of the desk. It matches the hardcoded landing at `[-2,8]` with footprint `[-2,8,0,9]`, and two exterior approach tiles run east into the threshold. The landing draws on the floor layer with the exterior wall in front of it. The result shows only its far tip and makes it look detached. It currently has no object identifier. Give it an explicit `west-arrival-landing` architecture record with ground origin and threshold ownership. Separate its masonry and mat from interior furnishing rules. Keep the Operations desk itself at `[2,8]`.
- **Operations attachments.** The circular clock is drawn at `[0.35,7.25,35]` as an independent world-space graphic. Its recorded approach points to the floor cell of the guest chair instead of a wall mount. Mount it on the west plaster face. The BIZMIND badge is a centered Phaser text object at the front edge of the desk. Its horizontal display quad exceeds the fascia width at some viewing scales. Draw the lettering on the fascia plane using a bounded plate. The new staff chair anchor is `[3.27,8.52]` facing the existing monitor.
- **Garden planting.** `object:garden-7,15` covers `[7,15]` through `[9,15]`. The renderer calls `drawPlant` after drawing the soil. That function draws a complete pot including its own soil. Keep a single continuous bed shell with plants growing from its shared soil, then anchor the animation to the soil assigned to each watering position. Freestanding pots at `[6,16]` and `[12,16]` remain floor-supported.
- **Validation gaps.** Baseline `placementProblems()` returns zero because it verifies named footprints, selected approaches and doors. It misses isolated free tiles, the exterior landing's intended category, unregistered wall or desk props and rooted plants inside containers.

## Proposed circulation

The public entrance opens into Reception. Two open thresholds connect Reception to the north work hall and to the south amenity hall. The central staff spine still connects the halls at column 15. Conference, Data, Sales, Marketing, Strategy and Executive face the north hall. The kitchen has a two-tile aperture, west of the dining seats. The south hall opens directly into the lounge and garden, and a single hinged door separates the recreation room acoustically.

```mermaid
flowchart LR
    A[West landing] ---|D01| R[Reception and Operations]
    R ---|O01| N[North work hall]
    R ---|O05| S[South amenity hall]
    N --- P[Staff spine] --- S
    N ---|D02| M[Data]
    N ---|D03| J[Sales]
    N ---|D04| L[Marketing]
    N ---|D05| C[Conference]
    N ---|D06| T[Strategy]
    N ---|D07| E[Executive]
    N ---|O02| K[Kitchen and dining]
    S ---|O03| U[Lounge]
    S ---|O04| G[Indoor garden]
    S ---|D08| V[Recreation]
```

Eight hinged doors remain. Five openings use nine tile edges. The proposal restores the original rectangular room boundaries at `[4,6]`, `[4,10]`, `[10,6]`, `[14,4]`, `[15,4]` and `[13,12]` to simplify plaster junctions. Changed edges are drawn in the plan.

### Every existing hinged door

All 20 existing door edges are traversable in both directions in the baseline. Sample crossings count movement started across each edge during six repeated two-minute simulations with different fixed seeds. The agents began inside. The public entrance is still the valid route for arrivals.

| Current tiles       | Connection                 | Sample crossings | Proposed treatment                                                                        |
| ------------------- | -------------------------- | ---------------: | ----------------------------------------------------------------------------------------- |
| `[-1,8] ↔ [0,8]`    | West landing and reception |                0 | D01 remains the only public entrance.                                                     |
| `[2,5] ↔ [2,6]`     | North hall and reception   |               37 | O01 opens this edge and the adjacent edge to the west to make a two-tile lobby threshold. |
| `[2,10] ↔ [2,11]`   | Reception and south hall   |               36 | O05 keeps a direct path to the amenities with a single open threshold.                    |
| `[2,4] ↔ [2,5]`     | Data and north hall        |               23 | D02 remains for the equipment and analyst office.                                         |
| `[7,4] ↔ [7,5]`     | Sales and north hall       |                7 | D03 remains as the main Sales door.                                                       |
| `[11,4] ↔ [11,5]`   | Marketing and north hall   |                9 | D04 remains as the main Marketing door.                                                   |
| `[6,5] ↔ [6,6]`     | North hall and conference  |               16 | D05 keeps meeting access closest to the public approach.                                  |
| `[8,10] ↔ [8,11]`   | Conference and south hall  |               16 | Continuous plaster closes the second entrance beside the review seats.                    |
| `[13,5] ↔ [13,6]`   | North hall and strategy    |               11 | D06 keeps the research office connected to the work hall.                                 |
| `[13,10] ↔ [13,11]` | Strategy and south hall    |               17 | Continuous plaster restores privacy along the staff amenities.                            |
| `[18,5] ↔ [18,6]`   | North hall and executive   |               28 | D07 serves the executive office and visitor chair.                                        |
| `[15,9] ↔ [16,9]`   | Staff spine and executive  |               18 | Continuous plaster closes the side shortcut.                                              |
| `[19,10] ↔ [19,11]` | Executive and south hall   |               20 | Continuous plaster closes the third executive entrance.                                   |
| `[18,4] ↔ [18,5]`   | Kitchen and north hall     |              101 | O02 uses columns 17 and 18, west of the dining approach.                                  |
| `[20,4] ↔ [20,5]`   | Dining end and north hall  |               12 | Continuous plaster restores a backing wall for the dining area.                           |
| `[3,11] ↔ [3,12]`   | South hall and lounge      |               61 | O03 uses columns 2 and 3 for an informal shared entrance.                                 |
| `[8,11] ↔ [8,12]`   | South hall and garden      |               11 | O04 combines this edge with the existing column 9 gap.                                    |
| `[11,11] ↔ [11,12]` | South hall and garden      |               23 | Continuous plaster closes the redundant eastern approach.                                 |
| `[16,11] ↔ [16,12]` | South hall and recreation  |               41 | D08 keeps the door closest to the staff spine.                                            |
| `[19,11] ↔ [19,12]` | South hall and recreation  |               13 | Continuous plaster removes the duplicate access by the game tables.                       |

Close the two existing Sales–Marketing open edges along column 9 and the two Lounge–Garden open edges along column 6. A single register will define each doorway or contiguous open threshold, including its owning room, both endpoints, heading and architectural type. Door leaves swing inward in the game plan. The scheduler already waits for full opening before a crossing and refreshes the hold while movement occupies the edge. Keep that coordination and test opposing arrivals, close delay and task interruption.

## Room and fixture audit

| Room                     | Baseline observation and planned refinement                                                                                                                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reception and Operations | Keep the desk and visitor chair. Face the waiting sofa toward the approach from `[0,10]`, placing its seat tiles at `[0,9]` and `[1,9]`. Put the side table at `[3,10]`, the moved floor plant at `[3,6]`, and keep a clear south route at column 2. Add the designated Operations seat, fascia lettering and clock mount. |
| Data Engineering         | The A01 desk, seat, library approach and rear cabinet and rack have measured bounds. Keep the furnishing and data-room route.                                                                                                                                                                                              |
| Sales Intelligence       | Move the floor plant from `[5,0]` to `[8,0]` to open the isolated bay behind the display. Leave the chart desk, seat, board and drawer approach.                                                                                                                                                                           |
| Marketing Intelligence   | Keep the existing product display and swatch workstation. Close the shared gap and translucent divider toward Sales. The campaign board opens toward its existing aisle.                                                                                                                                                   |
| Strategic Intelligence   | Move the plant from `[11,10]` to `[14,6]` to free the lower-left walkable tile. Retain orientation and aisle access at the bookshelf, planning board and drawers.                                                                                                                                                          |
| Executive Office         | Retain the workstation, facing seat, guest chair, report shelf and board. Keep a paired glazed section toward the north hall. Route staff through D07.                                                                                                                                                                     |
| Conference               | Retain the table and five seats, with D05 as the main entrance and the presentation display standing beside the table. Keep the north glazing. Straighten room corners and keep props aligned to each seat.                                                                                                                |
| Kitchen and dining       | Retain appliance order and the counter run. Shift rear glazing to higher sills above prep and sink at columns 16 and 20, away from the taller dispensers. Retain all three dining seats and both coffee approaches.                                                                                                        |
| Lounge                   | Preserve sofa, side table, television and reading chair. Give the lounge a distinct north aperture and use the existing west exterior window for an authentic window-view activity at `[0,15]`.                                                                                                                            |
| Indoor garden            | Use one two-tile hall opening and a continuous planter with foliage rooted in soil. Keep the bench and service aisle. Add two glazed south wall bays behind the planting area.                                                                                                                                             |
| Recreation               | Keep arcade, billiards, chess and console seats. Retain the west of the two north doors. Preserve independent routes to both sides of each game table.                                                                                                                                                                     |

## Approved implementation design

Use one layout for renderer, collision graph, development overlay and exported plan. Register envelope, rooms and grouped connections before generating walls. Treat Full, Cutaway and Auto as views of that geometry. Full should restore continuous walls around finished door jambs and preserve the correct layering of furniture and actors. Cutaway should retain wall bases and doorway outlines for orientation. Auto should favor the selected room or agent with an intact outline of the surrounding building.

Extend placements with typed supporting surfaces and parent references. Register floor-supported furniture, dedicated seat surfaces, desk and counter equipment, standing planters, soil-supported foliage, wall-mounted props, and the exterior landing. Validate horizontal fit and vertical contact independently from projected sprite bounds. Use existing keyboard and monitor anchors to seed the model. Use transient hand, cup-platform and soil anchors for animated props. Restrict the first implementation to object relationships present in this office.

The planned validator reports stable issue IDs, category, severity, room, object, coordinates and suggested correction. Cover envelope limits, wall gaps, repeated connections, overlaps, unsupported props, seats, accessible approach directions, valid windows and routes. Derive debug overlays from the same records. Render proof will still be needed for fractional seams, door sweep, pane placement, elevated prop contact and occlusion.

## Pre-implementation checks

- Baseline `node --test tests/Frontend/office-life.test.mjs` passed all 17 tests. The existing placement validator returned zero violations. The expanded topology audit identified the two isolated empty bays.
- The proposed plan was evaluated in a standalone graph. All **307** unblocked tiles and all **74** unique activity and seating positions were reachable from the west landing. Every proposed threshold was passable in the model. Reference routes from the arrival tile to the five work seats, conference and coffee bar keep their previous shortest lengths. The lounge route drops from 20 to 16 tiles, the garden from 19 to 17, and the arcade from 31 to 27.
- Chrome reproduced the landing projection, the redundant garden entries and the potted plants inside the bed. The captures use the current office. The proposed plan is a design artifact, and its test results describe the model. Rendered geometry, multi-agent door traversal and business regressions will be tested against the implementation.
- Reproduce the planning audit with `node .tooling/hq-v114-plan.mjs`. It writes the full edge, placement and route report to `.tooling/hq-v114-plan/architectural-audit.json`. The browser captures are in `.tooling/phase02-browser-BazG0c`. The reviewed PNG diagrams are included above.

## Implemented layout and validation

[Before and after in Chrome](reviews/hq-v114/before-after.jpg) · [Implemented floor plan](reviews/hq-v114/floor-plan.png) · [All eleven rooms](reviews/hq-v114/room-review.jpg) · [Entrance and garden close-ups](reviews/hq-v114/entry-and-watering.jpg) · [Activity walkthrough](reviews/hq-v114/office-walkthrough.mp4) · [Offline asset gallery](reviews/hq-v114/gallery.html)

The runtime derives solid borders, hinged leaves and open thresholds from the room rectangles and one connection register in `office-map.ts`. The five open entrances render floor transitions. Doors swing into their owning rooms and wait for an unoccupied, fully open crossing. Window heights at prep and sink preserve clearance above the counter. The west landing is registered as exterior architecture, directly connected to D01. Its masonry, threshold and mat use the same footprint as the walking approach. The Operations chair and the waiting sofa now have usable seat anchors. The clock follows the west wall plane, and the wordmark follows the desk fascia.

One timber bed holds three plants rooted in shared soil. Standalone pots have their own floor positions. The watering arc starts at the held can and lands on the assigned soil coordinate. Typed surfaces cover the worktop equipment, selected shelf stacks, countertop appliances, coffee trays, garden soil and mounted décor. The Layout debug overlay draws reservations, connections, surface planes, attachment points, depths and navigation. The structured report records issue category, severity, coordinates and suggested corrections. [Runtime validation report](reviews/hq-v114/validation.json)

The final map has **57** solid furniture placements, **25** seats, **8** hinged doors, **5** open entrances, **307** connected floor tiles, and **77** accessible activity and seating positions. The validator checked **20** supporting surfaces and **42** registered attachments and reported **zero** issues. The activity count includes observer positions and the added lobby handoff location.

Closing redundant room connections exposed two coordination problems. Group members could reserve the only paths to a lounge gathering, so the meeting and lounge spots were moved to independently reachable cells. A direct Strategy doorway test found that two working agents approaching head-on stopped at the occupied threshold. An agent now steps aside into a clear adjacent tile while preserving its job and destination. The requested item exchange also gets a short wait for a partner, and an idle colleague can join between walking steps. Another pending activity suggestion retains priority over a conflicting invitation.

The initial Chrome recording timed out waiting for four simultaneous scripted activities. The recording stages now request and observe each activity as it becomes available. The runtime regression tests separately exercise concurrent groups, all supported activities, furniture reservations and work interrupts across multiple seeds. Validation uses world geometry and declared supporting surfaces. Visual checks cover rendered alignment and occlusion in Chromium.

### Release checks

- All 21 office tests, 119 Laravel tests and ten MariaDB integration tests passed. TypeScript, frontend formatting and lint, and the production build passed. Vite retained the existing optional font fallback and Phaser bundle-size advisories.
- The final Chrome walkthrough checked Full, Cutaway and Auto walls, all eleven rooms, the west arrival door, opposing Strategy door traffic, watering, dining, conference seating and coffee. A separate run checked overlapping dialogue placement, zoom, controls and the coordinated item handoff.
- Chrome also verified committing synthetic sales data, live mock task handoff, private Reverb delivery, connection recovery, playback and hidden-tab pause. The idle browser check detected zero requests to the monitored AI providers.
- Local Artisan returned HTTP 200 for `/up` and the current office bundle. The review artifacts and route report show the implemented office. Visual tests used Chromium, including a mobile viewport.

## Owner feedback room follow-up

The right-side conference chairs were resolving diagonal targets onto the wrong axis. Each chair now has a cardinal target on the nearest table edge. The reserved seat, sitting pose and visible chair use that target. The conference table's document and cup positions follow the seats. The display stands at the table's west end, and the planning board has a separate approach at the north-west corner. Its marker animation updates bounded marks on the board. The presentation screen animates inside its frame during a recorded meeting.

The Data Engineering ash-floor renderer now serves the other offices and oak-finished common rooms. The room rugs and purpose-specific furnishings identify each space. The library bookcase has a shared mesh, footprint and book retrieval animation. Its orientation is selected from the actual approach in Data, Strategy, Executive, Lounge and Recreation. The lounge sofa was rotated toward the television, its block-shaped cushions were removed, and the television scene animates inside the bezel when watched. The shelf at the Recreation perimeter faces its reading aisle.

The two-position garden bench was rotated to face into the planting bed. Its footprint, stand-up and sitting points, and aisle reservations follow the rotated geometry. The three rooted plants now have distinct foliage and restrained movement. The watering effect uses the same soil anchors. The small exterior object in the Operations close-up was the front of the west entry slab. The visible two-tile projection is gone. One recessed arrival tile connects to the existing public door and ordinary idle walks stay on the interior floor.

The validator found zero issues for 57 furniture placements, 26 seats, 8 hinged doors, five open entrances, 306 connected floor tiles and 79 activity and seating positions. The follow-up passed 22 office tests, 119 Laravel tests, ten MariaDB tests, TypeScript, formatting, lint and the production build. Chrome covered all rooms and wall modes, board writing, meeting chairs, the television, bench occupancy, watering and dialogue. Chrome also verified CSV commit, mock analysis handoff, workflow replay, connection recovery and hidden-tab pause. Idle monitoring recorded zero requests to the monitored AI provider endpoints. Visual testing used Chromium.

[Before and after](reviews/hq-room-polish/before-after.jpg) · [All rooms](reviews/hq-room-polish/rooms.jpg) · [Interaction close-ups](reviews/hq-room-polish/interactions.jpg) · [Animation walkthrough](reviews/hq-room-polish/walkthrough.mp4) · [Layout validation](reviews/hq-room-polish/validation.json)
