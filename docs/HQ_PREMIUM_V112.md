# Headquarters V1.1.2 premium interior

## Phase 1. Audit and design specification

The baseline is the latest Data Engineering capture from the previous Chrome walkthrough, saved in `.tooling/headquarters-v112/data-before.png`. The isolated Git checkpoint is `f16a8de` in `.tooling/headquarters-premium-checkpoint`. The application repository has no HEAD commit.

| Observed issue                                              | Root cause                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Mira sits to the side of the computer                       | The navigation points to the desk correctly. The desk artwork places the screens and input devices on a different axis from the seat.  |
| Storage reads as a row of blocks                            | Shelves use rectangles on a single screen face. Cases lack recessed bays, side edges and separate shelf thicknesses.                   |
| Technical equipment interrupts the work area                | The bookshelf sits forward of the rear equipment and the generic plants occupy opposite corners without relating to a furniture group. |
| While moving, the room reads as a uniform slate compartment | The carpet extends across the full bay and the desk, shelves and chair share the same lighting and shadow treatment as adjacent rooms. |
| A computer effect can appear beside the screen              | The work animation uses a generic tile offset. That offset differs from the monitor's actual face.                                     |

The prototype uses Mira's Data Engineering room. Preserve its 5 × 5 boundary and corridor door. Run the sample in the existing Phaser scene with real placement validation and the usual role, camera, speech and workflow bindings.

### Native scale and materials

| Element        | Specification                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projection     | Phaser canvas at 1336 × 740 with 64 × 32 isometric tiles and nearest-neighbor texture sampling.                                                                                             |
| Vertical scale | Approximately 52 rendered pixels for a standing agent, 53 for wall panels, 49 for a door leaf, 22 for the desk top and 11 for the chair cushion.                                            |
| Materials      | Cream plaster, oak, dark walnut, charcoal mesh and muted navy. Use a restrained blue-green display and amber desk lamp.                                                                     |
| Light          | Daylight enters from the rear. Light upper and left-facing planes, darker return faces, a short contact shadow and small stepped highlights.                                                |
| Orientation    | Four tile directions are supported in the plan. The sample desk, chairs and bookshelf use a measured front face. Shelves and equipment have clear approach tiles.                           |
| Anchor rules   | Footprint and visual bounds are separate. Render depth uses ground contact. Seat and display anchors come from the placement metadata, and tabletop objects attach inside the work surface. |

### Top-down layout

The arrival landing, west lobby, two east–west halls and central cross-corridor remain the building's circulation. The plan uses solid partitions with selected glazing and the existing openings between related spaces. The full-office top-down rendering shows wall edges, doors, collision footprints, occupiable seats and paths from the arrival landing. In the sample, keep a central approach to the work chair and a continuous aisle past the storage group.

| Sample item                  | Physical placement      | Approach and orientation                                                                                   |
| ---------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| Oak dual-monitor workstation | Tiles (1, 1) and (1, 2) | Mira occupies (2, 1) and faces the desk. Main monitor, secondary monitor and input devices face the chair. |
| Technical bookshelf          | (0, 3)                  | Books are visible and reachable from (1, 3).                                                               |
| Low document cabinet         | (3, 0)                  | Drawers face (3, 1).                                                                                       |
| Server enclosure             | (4, 0)                  | Front service panel faces (4, 1).                                                                          |
| Floor planter                | (0, 4)                  | Sits beside the shelf, clear of the corridor door at (2, 4).                                               |

### Remaining office proposal

| Rooms                  | Proposed furniture groups                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reception              | Turn the desk toward the arrival landing. Group the seating, side table and lamp off the travel path. Attach the wordmark to the desk fascia.                                 |
| Sales and Marketing    | Orient workstations toward their chairs. Give Sales a low filing wall and accessible charts. Give Marketing a sample credenza and campaign board with room to stand in front. |
| Strategy and Executive | Place research storage and the reading chair together. Use a separate executive credenza and desk with guest chairs facing the work surface.                                  |
| Conference             | Keep five reserved seats around a long table. Use low papers and cups on the surface and face a dedicated presentation screen toward the group.                               |
| Kitchen and Dining     | Join the rear counter sections and integrate the sink and microwave. Keep a serving aisle and gather dining seats around one table.                                           |
| Lounge and Garden      | Use the sofa, rug and lamp as one group. Place books next to the reading chair and use varied planter sizes around the garden path.                                           |
| Recreation             | Put arcade machines along a wall, reserve clear sides around billiards and align chess chairs across the board.                                                               |

## Phase 2. Approval sample

Open a local business and choose **AI Headquarters → Go to room → Data Engineering**. The sample adds an oak workstation with two monitors, an oriented mesh chair, a technical bookshelf, a document cabinet, a server enclosure and a planter. The floor plan keeps the room's corridor entrance and gives the chair, shelf, drawers and server their own approach tiles.

| Change                   | Implementation                                                                                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Placement and navigation | `office-data-layout.ts` shares the desk, seat and fixture coordinates with `office-map.ts`. The technical shelf is a reading destination and the document cabinet is an organizing destination.                             |
| Furniture and materials  | `office-data-art.ts` draws the new pieces in Phaser. `office-geometry.ts` contains the shared drawing primitives and `office-art.ts` adds the room's material and lighting details.                                         |
| Animation                | `office-scene.ts` attaches responses to the monitor, bookshelf and cabinet fronts and positions server lights on the new rack. The frontend tests exercise the chair direction, action approaches and book retrieval cycle. |

The images and clip are saved locally under `.tooling/headquarters-v112/`.

| Capture                                                       | File                                    |
| ------------------------------------------------------------- | --------------------------------------- |
| Data Engineering before and after                             | `data-before.png` and `data-after.png`  |
| Close-ups at the shelf and desk                               | `data-shelf.png` and `data-working.png` |
| Open document drawer                                          | `data-cabinet.png`                      |
| Full floor plan with the sample layout and remaining proposal | `floor-plan.png`                        |
| Mira moves from the shelf to seated work                      | `mira-workstation.mp4`                  |

The clip uses a scripted work assignment in the built Phaser scene. Review the sample and the proposed room groups before approving Phase 3. The rest of the interior follows the existing office design until that approval.

### Verification

- Passed 16 office simulation tests, TypeScript, frontend format and lint checks, and the production build. The build reports the existing optional font fallback and Phaser bundle size advisories.
- Passed 119 Laravel tests and ten MariaDB integration tests, run sequentially. Running the two suites together caused a fake-storage assertion to fail. The same assertion passed on sequential runs.
- Chrome verified Mira's trip to the technical shelf, seated transition to work and open document drawer. A separate synthetic workflow verified private Reverb notifications, queue handoff, offline reload, reconnection and recorded playback. Desktop and mobile rendering passed.
- The local Artisan health endpoint and rebuilt office bundle returned HTTP 200. The sample and floor plan remain subject to the owner's approval. The later rollout includes a full room-by-room visual review.
