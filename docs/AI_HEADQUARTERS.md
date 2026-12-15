# AI Headquarters

Select **AI Headquarters** from a business card or the business overview. The office floor accepts a sales file and shows recorded agent work. Select **Workspace** in the office header to jump to the panel below the floor. It holds the import history, catalog, sales records, analysis runs, sales overview, forecast, and strategic plan.

The next-step card uses the latest file and run status. It points back to an unfinished import, follows a queued analysis, or opens the published plan once review finishes. Reports show the exact data revision and a practical decision rule for each action.

## Upload sales and watch analysis

1. Drop a .csv file on the office floor or click **Choose CSV**. The mapping and preview open inside Headquarters. [CSV format and sample walkthrough](CSV_IMPORT_DEMO.md)
2. Choose your sales source name and map the required columns. Enable product creation if you are importing new SKUs and have mapped product names. Confirm the covered dates if the export is complete for that range and you need a forecast.
3. Click **Run validation preview**. The validation review receives focus. Resolve any reported issues, then click **Commit import** above the preview details to write the sales.
4. Click **Analyze this file** to queue a mock run as the business owner. The Data Engineer pins the uploaded file and its validated record count. Sales metrics use the selected sales source and the file's date span when available. Mock analysis incurs zero provider charges.
5. Watch the agents and **Workflow history** for persisted task and publication events. **Replay activity** plays a completed run's recorded events on the floor.
6. Click **Open plan** or use **Sales overview**, **Forecast**, and **Strategic plan** below the office. **Analysis runs** opens older runs. **Follow latest run** returns the floor to the newest run.

Analysis pins the source and dataset revision when started. **All sources** is available when the owner wants to combine sources. A forecast suggests a completed Sunday from the selected source's confirmed date range, then checks every eligible week for continuity. An equivalent completed run opens its saved results so it can be replayed. Idle activities are labeled simulated and use no external provider.

The upload, preview, and commit steps follow file-upload feedback and review patterns. The workspace exposes detailed results behind labeled tabs and shows task status on the floor. [DWP file upload](https://design-system.dwp.gov.uk/contribute/file-upload/upload-submit) [GOV.UK check answers](https://design-system.service.gov.uk/patterns/check-answers/) [Nielsen Norman Group on progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) [Nielsen Norman Group on system status](https://www.nngroup.com/articles/visibility-system-status/)

## Office and replay

The Phaser 3 office uses an original 1:1 `36×52` directional pixel-art sprite atlas, dedicated `48×48` studio portraits, 64 × 32 isometric tiles and a redesigned 22 × 17 master floor plan with 11 rooms: five back-row offices (Data Intelligence, Sales Intelligence, Marketing Intelligence, Strategic Intelligence, Executive Office), a Main Circulation Corridor, Operations & Reception (with a live workflow telemetry console driven by actual agent statuses), Central Conference Room, Kitchen & Dining, a Lower Access Corridor, Garden & Quiet Area, Employee Lounge, and a zoned Recreation Room (north-wall Arcade zone, Bookshelf & Plant divider, standing north-wall Console + TV zone, open Billiards zone, and quiet Chess corner with opposite seating). Doors, open thresholds, furniture and agent reservations constrain A* routes. The five agents reflect their persisted task states and stay mounted across new workflow starts without restarting the scene, cancelling stale walks promptly if a task finishes or fails mid-travel. The command bar separates **Execution mode** (`OpenAI · Live AI` vs `Mock · Test mode`) from **Event sync** (`Sync: Live` / `Sync: Polling`), shows truthful downstream dependency waiting states while upstream stages run, and warns if a queued run is waiting on the local `workflows` queue worker (`php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45`). **Replay activity** remains a manual historical tool with `0.25×`, `0.5×`, `1×`, and `2×` playback speeds, pause/resume, and single-step controls while displaying actual server duration separately from playback progress and never firing API requests. The workflow history and elapsed task durations use millisecond server timestamps.

Select an agent on the floor or use the five workstation buttons. The inspector shows its assigned task, latest recorded duration, recent activity, errors, completed tasks and available documents. The conference inspector shows revisions and the final review outcome. The operations console shows task totals, token counts and estimated or simulated cost for the open workflow.

The Business Planning Display stands inside the conference room at `[6,8..9]`, clear of the hinged entrance. Agents approach the planning panel from `[7,9]`. In the Employee Lounge, both sofa seats use the same cushion geometry as their sitting anchors and depth ordering.

### Explore the office

- Use **Go to room** or the room shortcuts to focus the camera. Select furniture on the floor or from its room inspector to see its uses and reservations.
- Choose **Data Engineering** to inspect Mira's V1.1.3 workstation. The [art and architecture review](HQ_PREMIUM_V113.md) includes the asset gallery, floor plan and animation.
- Scroll or use **+** and **−** to zoom. Drag the zoomed floor to pan. Select an agent and enable **Follow** to track them. **Fit** restores the full floor and clears follow. Use the fullscreen button to expand the canvas.
- **Cutaway** is the default. It shows the rear walls and leaves the floor visible. Choose **Full** to inspect the complete architecture or **Auto** to reveal the selected room.
- Open **Effects** to toggle ambient animation, the simulated day and night cycle or office sound. Sound starts muted and has separate master, effects and ambient controls.
- Open **Dialogue** to change text size, toggle speech or thoughts, disable typewriter text or animation, and adjust social and furniture activity frequency.

The canvas loads only on the Headquarters page. The agent and room inspectors remain available through HTML if the canvas is unavailable. Reduced motion disables smooth camera transitions, walk animation and ambient effects.

## Simulated office life

Each runtime role has a fictional office personality. Select Mira, Jon, Lina, Amara or Dev at their workstation or through the agent buttons to see their portrait, current location, hobbies, social style and break history.

- Agents choose timed breaks using personality preferences, available furniture, recent activities and seven simulated needs. Expand **Adjust simulated needs** to change energy, hunger, social interaction, happiness, entertainment, focus and stress. Values reset when the office scene opens anew.
- Agents can prepare or collect food before sitting down to eat. Coworkers can share meals and coffee, discuss books, relax together, play chess or play billiards. Group conversations use local dialogue and separate positions. A recorded project completion can prompt a simulated five-person gathering at the conference table.
- **Office life · simulated** labels break activity. **Pause office life** freezes the current break and its needs. **Replay activity** suspends break behavior while the office displays the recorded workflow. The browser also pauses simulation and replay while its tab is hidden. Reduced-motion preferences disable smooth avatar movement.
- A queued, running, retrying or reviewing task overrides the corresponding avatar’s break when the authorized workflow update arrives. A shared conversation ends and its reservations are released. Analysis and recommendations use the existing backend inputs and policies independently of the office.

### Watch a conversation

Select an agent, enable **Follow**, and open **Suggest an activity**. Choose **Conversation**, **Coffee break** or **Share an office item**. The agent considers the suggestion at their next free moment and reserves seats with an available coworker. Select **Recent conversations** to see completed office interactions and their participants.

The cream bubbles label simulated dialogue as **Office life**. The workflow uses separate styles for recorded review, completion and technical status. The speaker’s name and pixel tail follow the character on screen. Near a crowded camera edge, a lower-priority bubble waits for room. Room names remain available through **Go to room** and the inspector.

For object animations, follow an agent after suggesting **Coffee break** or **Reading**. At a workstation or conference seat, watch the agent turn, lower into the chair and begin work. See the [architectural and action rework report](HQ_VISUAL_REWORK.md).

The simulation runs in the displayed Phaser scene. Finite states schedule activities, reserve interaction points and use A* to route around furniture, occupied tiles and incoming footsteps. [Phaser 3 visibility lifecycle](https://phaser.io/oss/docs/api-documentation/3.90.0/namespace/core-events)

Casual speech is predefined and its provider budget is zero. The authorized workflow polling and Reverb notifications carry business activity. Run the focused simulation tests on Node 24 with `node --test tests/Frontend/office-life.test.mjs`. See the [V1.1 implementation and verification record](HQ_V11.md).

## Private realtime updates

Browser connections use an authorized private channel with the current business membership set. Socket events carry an empty activity notification. The browser obtains activity and status through the authenticated, ordered replay endpoint, using its last received sequence as the cursor. The page replays on subscription and notification and checks for changes periodically. If a member is removed, the authorized channel changes and their next replay request loses access. [Laravel private broadcasting](https://laravel.com/docs/13.x/broadcasting#authorizing-channels)

The local deployment uses Reverb on loopback. Copy the HQ values from `.env.example`, provision a unique `REVERB_APP_KEY` and `REVERB_APP_SECRET` in the private environment file, restrict `REVERB_ALLOWED_ORIGINS` to the app hostnames, and set `BIZMIND_HQ_REALTIME=true` to enable socket updates. Run Reverb alongside the app and workflow worker:

```powershell
php artisan reverb:start
```

For a deployment with a TLS proxy, configure the browser endpoint with `BIZMIND_HQ_SOCKET_HOST`, `BIZMIND_HQ_SOCKET_PORT` and `BIZMIND_HQ_SOCKET_SCHEME` and keep the backend Reverb listener private. Reload the workflow worker after configuration changes. [Laravel Reverb configuration](https://laravel.com/docs/13.x/reverb)

Set `BIZMIND_HQ_REALTIME=false` for periodic HTTP updates only. Set `BIZMIND_HQ_ENABLED=false` to remove the office and its navigation while keeping the core workflow, plan and activity pages available.
