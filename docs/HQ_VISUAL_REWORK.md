# Headquarters architectural and action rework

## Phase 1. Visual and technical audit

The baseline is the locally rendered office documented in `.tooling/headquarters-dialogue`. The recorded-review capture exposes the main visual defect. Translucent partitions run along most circulation edges. They make it hard to see the room hierarchy, the wall corners and the agents around the conference table. The rendered kitchen also has an unused strip behind its appliances. Neighboring desks can appear to overhang the chairs.

- The current material rule assigns glass to most room-to-corridor boundaries. The cutaway mode hides every tall wall, including the useful rear shell. An automatic rule applies largely uniform opacity based on the adjacent room.
- Collision already uses tile reservations and doorway edges. Furniture art does not consistently use the same footprint as the collision rule. Some apparent intersections are depth errors caused by sorting a long sofa or table as one unit.
- The previous dialogue update removed persistent scene labels and introduced readable, camera-aware speech bubbles. These features and the saved workflow feed belong in the new build.
- The action renderer picks directional poses and already coordinates social turns and prop exchanges. Seated poses lack timed entry and exit. Kitchen appliances, handheld props and workstation cues draw from separate clocks.

The isolated Git checkpoint is `28d7cd8` in `.tooling/headquarters-visual-checkpoint`. It contains the existing Headquarters sources, tests and project documents. The application repository has no HEAD, so the checkpoint lives in a separate local Git repository.

## Design specification

Keep a 22 × 17 main floor and a 64 × 32 tile projection. Tile positions use zero-based column and row coordinates. Preserve role codes, room identifiers, the conference seat assignments, tenancy and workflow state feed.

| Space                         | Layout and circulation                                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrance and reception        | A west landing joins the lobby through the door at (0, 8). The reception desk moves out of the approach. A lobby alcove connects toward the north corridor. |
| Work wing                     | Data keeps a quiet room at the rear. Sales and marketing form connected work bays with individual entrances and a shared opening.                           |
| Main circulation              | The full-width paths at rows 5 and 11 link through the gallery at column 15. Corner recesses open the approaches by kitchen and recreation.                 |
| Conference and offices        | A central conference room keeps five reserved seats. Strategy opens to the main corridor. The executive suite keeps privacy and selected glazing.           |
| Kitchen                       | Appliances move to the rear wall. The aisle and dining table retain independent approach tiles and both corridor connections.                               |
| Lounge, garden and recreation | The lounge and garden connect through an open passage. Recreation keeps an enclosed perimeter and independent entrances.                                    |

Solid warm plaster, oak joinery, selective glass and spaced exterior window bays establish the architectural palette. Cutaway mode retains the rear shell and the low wall footprint. Full mode shows the complete wall height. Automatic mode responds to the chosen agent or room. Room names remain in the HTML controls.

## Implementation order

1. Implement the room plan and wall rules. Verify each doorway, opening and room approach.
2. Make footprints, render anchors, seats and interaction clearance explicit. Add validation and a development-only visualization.
3. Upgrade floor and wall finishes, enhance furniture details, and review the rendered composition.
4. Add timed posture changes and action sequences for work, meals, coffee, reading and games. Bind appliance motion and handheld props to each action stage.
5. Capture the three wall modes, room zooms and actual animated sequences. Run the simulation, browser and application regression suites.

## Phases 2 and 3. Architecture and spatial validation

`office-map.ts` defines the landing, corridor edges, altered room outlines, wall materials, reserved approaches, seats and furniture footprints. Tests traverse all 20 doors in both directions, check the open passages, verify the five meeting seats and validate every defined placement. The interior has 104 solid wall segments, eight glass segments and 19 doors. The remaining door is at the west landing.

`office-art.ts` and `office-scene.ts` draw a lasting low wall footprint, a full-height rear shell and selectable upper wall panels. Default Cutaway gives the best overview. Full keeps the complete architecture. Auto fades the forward obstruction and restores the wall behind the selected room. Foreground furnishings sort from their ground contacts. Sofa sections and planter beds sort individually.

`office-debug.ts` draws walkable and blocked tiles, door edges, furniture footprint anchors, seat and approach positions, reservations, paths and depth values. The **Layout** control is available on a Vite development build. Invalid placements include the object identifier and tile coordinates.

## Phase 4. Art and visual composition

The floor uses oak planks, carpet flecks, ceramic and stone seams. Warm plaster and wood trim distinguish the work wing, reception and enclosed offices. Roofless foreground walls let the kitchen and the lounge read at the same zoom. Desks have drawers, individually drawn keys, mice and monitor content. Chairs have arms and bases. Shelving, coffee controls, upholstery and game tables use small texture details. The camera retains the original 64 × 32 projection, with slightly larger directional character sprites anchored to the floor.

## Phase 5. Actions and interaction

`office-actions.ts` describes alignment, preparation, active loops, finishing and cleanup. `office-life.ts` settles agents into reserved seat anchors and finishes their standing transition before granting the next visual step. Actual task states still update as soon as they arrive. The scheduler retains a cup or meal during travel, and a solo reader can fetch a book, carry it to the lounge chair and return it to the shelf.

Character frames and prop attachments use the same hand coordinates in `office-characters.ts`. Coffee, meals, water and gaming activate appliance or table feedback during their action stages. Analytics work uses role-specific desk loops and the stored workflow cues for the conference. Office activities and sounds run locally. Browser tests use synthetic sales and the mock workflow.

## Phases 6 and 7. Visual inspection and regression checks

- Reviewed the whole floor in Cutaway and Full, the conference room in Auto, and individual captures for all 11 selectable rooms. Close views cover the kitchen worktop, dining chair alignment, the west landing, the lounge and recreation clearance.
- Reviewed the animation recording and sequential frames for the coffee counter, the dining area and the seated conference. The fixture used the production scene with scripted local activities. The separate workflow walkthrough sent an actual mock job through the existing queue, checked the agent handoff, and reconstructed the recorded review.
- The 15 frontend tests cover door and room reachability, placement validation, collision-free movement, transitions for all five workstations, the coffee cup, the book round trip, shared recreation, conversation props, viewport layout and work priority.
- Chrome passed the visual review, dialogue and full MVP journeys. Desktop and mobile navigation, camera controls, private Reverb updates, polling recovery, forecasting and the saved plan passed. The idle scene generated zero observed AI provider requests.
- The final visual walkthrough sampled 181 displayed frame intervals over three seconds. Both median and p95 measured 16.7 ms on the local test session. The dialogue run measured a 16.7 ms median and 16.8 ms p95.
- The 119 Laravel tests, 10 MariaDB tests, frontend check, TypeScript and the production build passed. The rebuilt office asset and local health endpoint returned HTTP 200. The production bundle excludes the layout diagnostics control.
- Baseline and current captures, all room views and the 12.25-second action recording are in `.tooling/headquarters-visual-rework`. The clip samples coffee, dining and the conference. Automated tests exercise simulation routes and action transitions, and the renderer shares the poses across four directions.
