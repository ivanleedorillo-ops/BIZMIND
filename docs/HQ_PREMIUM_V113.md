# Headquarters V1.1.3 art and architecture review

## Research and direction

The reference study preceded the artwork. The kitchen screenshot in Unpacking uses one quiet wall plane behind a dark countertop. Recessed bays, the visible lip of an open drawer and the feet of small appliances describe depth. Our sample uses the same design principle with original walnut shelving, brass fittings and a teal workstation. [Unpacking screenshot](https://unpackinggame.com/wp-content/uploads/2020/08/doublesize-studioapt_kitchen_partpacked.png)

Steelcase’s WorkCafé plans show how to put storage beside circulation and group service points around a counter. Its Basecamp Commons groups focused, social and planted areas. In the proposed office plan, visitors pass the reception desk before entering the work wing, while the cabinet, shelf and workstation each have a dedicated approach. [WorkCafé plans](https://www.steelcase.com/content/uploads/2018/08/4884SC-WorkCaf%C3%A9-IdeaBook-FNL06-HiRes.pdf#page=15) · [Basecamp Commons](https://www.steelcase.com/space-planning-ideas/workplace/meeting-spaces/basecamp-commons-apl00694)

Project Zomboid's rendering notes describe the problem of drawing an overlapping object at a single depth. Use a continuous rear shell and keep independently sorted interior faces. The office pack and the ArtStation interior study informed the comparison of silhouettes and readable scale. The LPC sitting and carrying references informed the review of a stable hip anchor and a hand that travels with the prop. [Project Zomboid development notes](https://projectzomboid.com/blog/news/2023/02/play-your-cardz-right/) · [Isometric interior](https://valeriocolonna.artstation.com/projects/xDOQlX) · [Office pack](https://thirdangle.itch.io/office-pack) · [LPC movement reference](https://opengameart.org/content/lpc-expanded-sit-run-jump-more)

The Phaser references cover frame-based animation, texture atlases, nearest filtering and camera transforms. Use the installed 3.90 API, a bottom-center character origin, static scenery built at scene creation, and the existing navigation map for collisions. [Phaser textures](https://docs.phaser.io/phaser/concepts/textures) · [3.90 animations](https://docs.phaser.io/api-documentation/3.90.0/namespace/animations) · [3.90 cameras](https://docs.phaser.io/api-documentation/3.90.0/class/cameras-scene2d-camera)

All reference artwork is study material. The application draws its own art. No third-party furniture, textures, animation frames or reference images enter the application bundle.

The reference survey also covered scale and room readability in Stardew Valley and Game Dev Tycoon, build-view conventions in The Sims, and room furnishing in Habbo. The office animation references offer examples of seated work, pauses and hand-to-object contact. For Mira, the fingertips lift a pixel between keystrokes and the second hand changes position for the mouse. [Stardew Valley media](https://www.stardewvalley.net/media/) · [Game Dev Tycoon](https://store.steampowered.com/app/239820/) · [The Sims 4 player guide](https://cdn-assets-ts4.pulse.ea.com/Guide/TheSims4_PlayersGuide_ENGLISH.pdf) · [Habbo rooms](https://help.habbo.com/hc/en-us/articles/360011512640-Rooms) · [Office character animation reference](https://merustack.itch.io/office-characters)

## Baseline and design standard

The new attachment contains text. The baseline uses fresh captures of the installed application plus the preceding close-up of Mira. In Full mode, interior boards appear behind a foreground partition in places, and tile-wide framing makes even uninterrupted walls read as panels. The old renderer paints inset panels and wood strips per edge and explicitly draws a vertical border. Each door also slides and fades inside its frame. The prior sample uses two matching monitor interfaces, a grid of slate floor diamonds and a block-leaf plant. The technical bookshelf has a large empty top and uniform upright volumes. The underlying collision grid already keeps the cabinet, shelf and desk inside Data Engineering.

Keep the native 1336 × 740 scene, 64 × 32 projected tile, approximately 52-pixel standing figure, 53-pixel wall and 49-pixel door. Desk surfaces sit at 22 pixels and storage ranges from 26 to 47 pixels. Ground contact controls depth. Use four character directions and the existing named pose atlas. Footprints and interactions use world coordinates. All drawings share one native pixel grid. Reserve dark outlines for recesses and objects in contact. Use cream plaster, walnut, honed brass, petrol blue, warm linen and moss green. Daylight comes from the rear windows. Preserve the lobby and central corridor as the circulation spine.

The pre-change checkpoint is `8a2b492` in `.tooling/hq-v113-checkpoint`. A separate repository preserves the owner's untracked application files and index. The browser baseline includes all eleven rooms, all wall modes, coffee, dining, a seated meeting, and the mock task handoff.

## Architecture and sample

Two continuous rear wall faces carry cream paint, one baseboard and grouped glazing. The west entrance interrupts the run. Interior faces share the paint and keep individual depth and visibility because actors can walk on both sides. Full mode orders each near face at its forward endpoint. Cutaway retains the rear shell, while Auto uses the room on each side of a boundary. Oak door leaves turn on their jambs in twelve angular steps, driven by the existing doorway reservations. The framed contour print attaches directly to the west plaster face. The technical shelf backs onto solid plaster.

Mira's room has staggered ash boards, a fringed petrol rug, two distinct monitor interfaces, a jointed brass lamp, a mesh chair, upright and stacked reference books, and a terracotta planter. The nearby desk edge and the seated character now share an explicit depth reference. The bay’s wall, floor, shelf, desk, and planter are original procedural assets. Inspection caught a tabletop passing over Mira's head after the chair was pulled forward. The seated sprite now draws above the keyboard section.

The existing five-agent atlas, Phaser controller, local scheduler, dialogue layer, room inspector, Laravel event feed and replay remain the integration points. The development **Layout** overlay adds measured physical bounds and facing arrows to the existing navigation, seating, reservation and depth layers. Validation checks occupied cells, fractional bounds, room identity, wall crossings, approach paths and door clearance. Bounds for the sample shelf include the cornice and those for the cabinet include the extended drawer. Most legacy items still reserve their complete tile envelopes.

## Furnished office

The owner approved the Data Engineering sample and full floor plan. The rollout follows that material and scale reference. The approval checkpoint is `b698af6` in `.tooling/hq-v113-approved`.

| Room                   | Furnishings and operation                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reception              | Walnut fascia, brass task lamp, jade waiting sofa and visitor chair. The counter and waiting group leave the entrance and south doorway open.                        |
| Data Engineering       | Dual monitors, mesh chair, technical library, file drawers and equipment bay from the approved sample.                                                               |
| Sales Intelligence     | Petrol rug, export tray, chart display and drawers facing the aisle.                                                                                                 |
| Marketing Intelligence | Rose rug, swatch display, campaign board and product samples. The moved sample console opens the route to the board.                                                 |
| Strategic Intelligence | Moss rug, reading shelf, report cabinet, planning board and annotated reference material at the desk.                                                                |
| Executive Office       | Walnut pedestal desk, briefing terminal, guest chair and reference shelf. The moved planter opens the route to the shelf and planning board.                         |
| Conference room        | Five directed seats around a walnut table with document packs. The presentation display faces the table from its west end.                                           |
| Kitchen and dining     | One run of sage cabinetry and soapstone from the range to the microwave, a separate refrigerator, and two coffee stations. Each dining seat faces its place setting. |
| Employee lounge        | Upholstered sofa, table lamp, mixed book stacks and television credenza.                                                                                             |
| Indoor garden          | Mixed-height planters, terracotta foliage and a slatted bench beside the path.                                                                                       |
| Recreation room        | Counterweight arcade cabinets, six-pocket pool table, eight-by-eight chess board and seated console. The relocated console reserves its own seats.                   |

The art library uses the same drawing functions in Phaser and in the offline gallery. Original pixel patterns are rendered at native coordinates. The room camera fits projected room bounds. Desk equipment uses named screen, keyboard, mouse and lamp anchors. Seat surfaces and depth come from the assigned chair or bench. Type, tap and mouse poses follow the agent's real assignment state. The coffee sequence carries a cup to the machine, fills it on the drip tray, then picks it up for sipping and cleanup. Equipment frames also follow cooking, rinsing, board work, shelf retrieval and game turns. The existing scheduler coordinates reserved seats and interrupts simulated animation for assignments.

Static envelopes reserve entire grid tiles for many fixtures. The development Layout overlay shows the measured work surfaces, tile reservations, room boundaries, doors, seats, paths and depth. Placement checks report inaccessible approaches, duplicate seat reservations and fractional wall crossings with coordinates. The rollout resolved blocked board and shelf approaches and the overlapping console and chess seat claims.

## Release review

Open **Businesses → your business → AI Headquarters** at the local Artisan address. **Go to room** frames the selected room. **Fit** restores the entire office. **Auto**, **Full** and **Cutaway** control wall visibility.

- [Previous Data Engineering room](reviews/hq-v113/before.png) · [Seated workstation](reviews/hq-v113/sample.png) · [Mira returning to work](reviews/hq-v113/workstation.mp4)
- [All eleven rooms in Chrome](reviews/hq-v113/room-review.jpg) · [Furnishings at native scale and 2×](reviews/hq-v113/gallery.html) · [Floor plan](reviews/hq-v113/floor-plan.png)
- [Coffee, dining and conference animation reel](reviews/hq-v113/office-activities.mp4) · [Coordinated office dialogue](reviews/hq-v113/dialogue.png)

The final placement report covers 56 furniture placements, 22 seats, 20 doors and zero violations. The office suite passed 17 tests. Laravel passed 119 tests and MariaDB passed ten integration tests. TypeScript, frontend formatting and lint, and the production bundle passed. Vite reported its existing optional font fallback and Phaser bundle-size advisories. Artisan returned HTTP 200 for the health route and the new office bundle.

The Chrome run used a synthetic tenant and the mock provider. It verified CSV commit, seated typing, autonomous movement and seating, shelf and cabinet use, desktop and mobile controls, hidden-tab pause, priority handoff to a queued workflow, private realtime updates, disconnect and reconnect, and saved replay. The browser observed zero requests to the monitored AI provider endpoints during the idle check. A separate Chrome run verified simultaneous speech bubbles without overlap, dialogue controls, zoomed conversation and a staged document handoff. Captures cover all rooms, all wall modes, appliances, the seated conference group and social dialogue. Review was performed in Chromium. Owner visual sign-off for the full rollout and testing in other browser engines remain open.

Development sources are `office-interior-art.ts` for furniture and leisure equipment, `office-kitchen-art.ts` for appliances, `office-art.ts` for floor and assembly, `office-map.ts` for layout, `office-data-layout.ts` for workstation anchors and `office-scene.ts` for camera and depth. `office-actions.ts`, `office-characters.ts` and `office-responses.ts` time poses and prop effects. `tests/Frontend/art-review/index.html` imports the production art library for isolated review.
