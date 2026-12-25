# Dudu & Bubu – Missions 1 and 2 (through Mission 2, Scene 3: A Journey Home)

A playable 3D (Three.js) mobile-style adventure built with React + TypeScript + Vite. No Phaser, no external assets: characters, world, audio and textures are all generated in code.

## Run
    npm install
    npm run dev        # http://localhost:5173
    npm run build      # typecheck + production build into dist/
    npm test           # navigation checks + headless full playthrough

## Controls
| | Desktop | Mobile |
|---|---|---|
| Move forward / back | W / S (or ↑ / ↓) | Joystick up / down |
| Turn left / right | A / D (or ← / →) | Joystick left / right |
| Run | Shift | Run button (hold) |
| Interact | E | Interact button |
| Hold / release trolley | Space | Hold / Release button |
| Pause | Esc | ❚❚ button |

## Structure
- `src/game/nav.ts, movement.ts, layout.ts` – pure collision + stair/floor model (unit tested in Node)
- `src/game/characters.ts, actors.ts` – procedural bear rigs and animation, actor movement
- `src/game/world.ts` – street, building, lobby, stairs, corridor, apartment, cab, trolley
- `src/game/camera.ts` – chase camera with wall avoidance and cinematic blending
- `src/game/game.ts` – Scene 1 state machine, companion AI, interactions, dialogue, cinematics
- `src/game/audio.ts` – synthesised music, ambience and effects (Web Audio)
- `src/ui/*` – HUD, joystick, buttons; `src/game/save.ts` – LocalStorage progress

## Scene 2
Scene 2 runs in the same `Game` instance and engine as Scene 1. After the Scene 1 banner, **Continue to Scene 2** fades into the apartment; from the main menu, **Play Scene 2** appears once Scene 1 is saved as complete.
- `src/game/apartment.ts` – furnished apartment (living room, kitchen, dining, bedroom, fairy lights); built lazily when Scene 2 starts
- `src/game/scene2.ts` – the Scene 2 script; uses the engine only through `src/game/director.ts` (camera, dialogue, interactions, tweens, companion, HUD)
- `src/game/beacon.ts` – floating arrow + ground marker, shared by the Scene 1 entrance and the Scene 2 doorway/table
- `src/game/apartment-poses.ts`, `characters.ts` (`KISS`, `CUDDLE`) – the head-kiss geometry, tuned with `tools/tune-kiss.mts` and verified by `tests/kiss.test.ts`
- Save data: `scene1Complete`, `scene2Complete` (stored independently in LocalStorage)

## Scene 3 – A Day Together
Runs in the same apartment and engine. After the Scene 2 banner choose **Continue to Scene 3**, or **Play Scene 3** from the menu once Scene 2 is saved as complete.
- `src/game/scene3.ts` – the script: morning wake-up (cinematic) -> tea & breakfast (playable: Prepare Tea, Pick up Cups, Place Cups, Prepare Breakfast, Serve Breakfast) -> breakfast together -> playtime montage (cinematic) -> evening dinner (cinematic) -> night and sleep (cinematic)
- `src/game/timeofday.ts` + `Apartment.setLook()` – morning/day/evening/night: window sky, sunlight, sun shafts, lamps and fairy lights
- `src/game/furniture-moves.ts` – chair / bed / blanket moves shared by Scenes 2 and 3
- Save data adds `scene3Complete`

## Scene 4 – A Bigger Dream
A fully cinematic scene (no player input, no HUD controls). It starts by itself ~4.5 s after the Scene 3 banner, or from **Play Scene 4** in the menu once Scene 3 is saved as complete. Runs about 6.5 minutes.
- `src/game/scene4.ts` – the script, in seven sequences: bedroom morning -> motorcycle ride -> drop-off at the GT campus -> 3-week calendar montage -> tour of the 2BHK -> moving day -> "A NEW CHAPTER BEGINS" finale. It talks to the engine only through `director.ts` (new hooks: `onFrame`, `setFocus`, `setSunScale`, `cameraPos`, `cameraLook`).
- `src/game/motorcycle.ts` (new bike, `BikeRunner` for acceleration/braking/lean), `city.ts` (avenue, signals, traffic, pedestrians, GT campus), `home2.ts` (the 2BHK, furnished in stages) and `home.ts`
- New poses in `characters.ts`: `rideFront`, `ridePillion`, `adjustBow`, `wave`, `hugStand`, `leanStand`
- Save data adds `scene4Complete` and `home: 'old' | '2bhk'`; `homeFor(save)` returns `'2bhk'` after Scene 4, so later scenes must use the 2BHK
- Developer hook: open the app with `?debug` to expose `window.__dudu` (the `Game`) and `Game.fastForward(seconds)`, used for rendering screenshots of any moment of the film
- Tests: `tests/scene4.test.ts` (direct), `tests/scene4-chain.test.ts` (Scene 3 -> Scene 4), `tests/mobile4.test.tsx` (touch HUD)

## Mission 2 – Scene 1: Our Everyday Routine
After the Scene 4 banner choose **Continue to Mission 2**, or **Play Mission 2** from the menu once Scene 4 is saved as complete. It runs in the same `Game` and in the 2BHK (the permanent home after Scene 4). Two sections are playable (gym, breakfast); the rest is cinematic. Ends on "MISSION 2 – SCENE 1 COMPLETE" and does **not** start anything else.
- `src/game/mission2.ts` – the orchestrator, seven sequences: wake-up -> gym (playable) -> home + breakfast (playable) -> ride to the GT office -> evening return -> dinner -> bedtime. Uses the engine only through `director.ts`.
- `src/game/gym.ts` + `gymplay.ts` – the FITZONE gym (treadmills, dumbbells, bench press, shoulder press, water station, lounge bench, four NPC gym bears) and its stations. Treadmill: speed up/down, time and distance. Curls (10 reps), bench press (8 reps, bar follows his hands), shoulder press (10 reps), water break, rest-and-chat. Any exercise is optional; at least one must be done before "Leave Gym". Touch buttons mirror the keys (`F` finishes a station).
- `src/game/kitchenplay.ts` + `food.ts` – seven cooking interactions: open the fridge, take ingredients, place them on the counter, prepare breakfast, make tea, take plates and cups, arrange the table.
- `src/game/route.ts` – generic obstacle-avoiding `Router` for Bubu's independent gym AI (she wanders between stations, mirrors the player's exercise and glances at Dudu).
- `src/game/fairy.ts` – instanced fairy lights for the bedroom; `m2ctx.ts` – shared helpers.
- Rig additions in `characters.ts`: outfits (`setOutfit('home' | 'gym')`), forearm/elbow joints and poses `treadmill`, `curl`, `press`, `benchPress`, `drinkStand`, `stretch`, `cook`, `sitRest`.
- Engine additions: workout action queue (`Input.pushAction`, keys E/W/S/F), `HudState.workout` and `title`, `Director.pollAction/clearActions/setBeaconSink`, `Camera.toFollow` is a no-op when already chasing.
- Save data adds `m2s1Complete`.
- Tests: `tests/mission2.test.ts` (full headless playthrough: every gym station, all 7 cooking steps, the commute, all 20 scripted lines in order, Bubu never frozen, no camera jumps, save), `tests/mobile5.test.tsx` (Scene 4 end card -> Continue to Mission 2 -> touch HUD in the gym).

## Mission 2 – Scene 2: A New Journey
After the "MISSION 2 – SCENE 1 COMPLETE" banner choose **Continue to Mission 2 – Scene 2**, or **Play Mission 2 – Scene 2** from the menu once Mission 2 Scene 1 is saved as complete. Same `Game` instance, same engine. Ends on "MISSION 2 – SCENE 2 COMPLETE" and does **not** start anything else (saved as `m2s2Complete`; replay from the banner or the menu).

1. **Saying goodbye to the motorcycle** (`mission2b.ts`, street outside the building, `homeext.ts`): wide shot, close-up, the handlebar, a ride-memory montage with Bubu, the buyer inspects the bike, Dudu hands over the keys, the buyer rides away. Dudu then cries (`sad` expression + `cry` pose: ears and head lower, watery eyes, falling tears, trembling hand); Bubu wipes his tears (`comfort` pose), hugs him with a soft kiss sound and hearts, and they end holding hands.
2. **The black Mahindra XUV 3XO** (`car.ts`, `showroom.ts`): reveal order headlamps, grille and Twin Peaks logo, the full car, side profile, rear XUV 3XO badging; the salesperson hands over the keys; they get in and a short interior shot shows the dashboard, wheel and seats.
3. **Family and temple** (`temple.ts`): Amma, Appa and the sister (distinct bears, five seats in total) board with seatbelts, the car starts, and the family walks into a South Indian temple (gopuram, flowers, lamps, visitors); flowers and lamps close-ups, Dudu and Bubu together, everyone praying (general devotional pose only), a quiet closing shot.
4. **Playable drive** (`drive.ts`): W/S or joystick up/down accelerate and reverse, A/D or joystick left/right steer, Space or the touch **Brake** button, C or the touch **Camera** button (chase / cockpit). Kinematic bicycle model with speed-sensitive steering (no sideways sliding), suspension pitch/roll, wheel spin, road-edge and median boundaries, rotated-box collisions with traffic, and the AI cars brake behind the player. Objective "Let's take everyone home." with a guide arrow and a glowing marker; the car must stop in the marked zone.
5. **Dinner** in the 2BHK: the family is welcomed, food is arranged, five at the table (a fifth chair is added), eating, drinking and laughing.
6. **Goodbye**: hugs and waves at the door, the family leaves, the camera stays on the couple, they hold hands and walk in; the completion banner and a fade out.

**Honest notes about the vehicle.** The project has no licensed 3D model or reference imagery of the XUV 3XO, so `car.ts` is a hand-built, stylised low-poly interpretation: black glossy body, hinged doors, glass, mirrors, handles, five-spoke alloys, C-shaped DRLs with projector lamps, grille, connected tail-lamp bar, a redrawn Twin Peaks badge and "MAHINDRA" / "XUV 3XO" lettering on the tailgate. It is *not* an exact replica and the logo is not the official artwork. The missing assets are an accurate XUV 3XO glTF model and the official logo art. The car is scaled ×1.3 so the 1.85 m bears fit inside.

- Debug: opening the app with `?debug` exposes `window.__dudu` and `window.__m2b` (the Scene 2 probe).
- Tests: `tests/mission2b.test.ts` (full headless playthrough: all 19 scripted lines in order, sequences in order, five aboard and belted, accelerate / steer / brake / camera / reverse through the real input path, a collision with a stopped car, staying on the road, no floating, the whole avenue to the marker, save flag, no auto-start), `tests/mobile6.test.tsx` (touch HUD: no controls in the cinematics, joystick + Brake + Camera while driving, Continue button on the Scene 1 banner).

## Mission 2 – Scene 3: A Journey Home
After the "MISSION 2 – SCENE 2 COMPLETE" banner choose **Continue to Mission 2 – Scene 3**, or **Play Mission 2 – Scene 3: A Journey Home** from the menu once Mission 2 Scene 2 is saved as complete. Same `Game` instance and engine. Ends on "MISSION 2 – SCENE 3 COMPLETE" and does **not** start anything else (saved as `m2s3Complete`).

1. **Five months later** (`mission2c.ts`): a calendar flips March -> August, morning light in the 2BHK, Bubu checks the travel bag, Dudu checks the key, both carry luggage out; the same black XUV 3XO waits outside, the boot opens (`car.setBoot`), luggage goes in, both board, the four scripted lines, rear tracking shot.
2. **Highway drive (playable)** (`countryside.ts`, `drive.ts`): a three-lane carriageway with median, markings, gantry signs, a toll plaza (slow zone, booths, boom arms), cars/buses/trucks/motorcycles that car-follow and avoid each other, instanced coconut palms, hills and mountains, paddy fields, shops and villages; the scenery changes from city to a lush green hometown. Same `CarPhysics` as Scene 2 (now with a pluggable road test and origin). Five cameras (C key / touch **Camera** button): chase, side, front, wide, cockpit. Bubu looks out, points and cheers while the five greenery lines are spoken.
3. **Two scenic stops** (lay-bys with a parking marker; the car must come to rest there before anyone gets out): on foot, **E – Hold Bubu's hand** (`hold` engine in `mission2c.ts`: Bubu eases to a 1.02 m grip distance, both rigs use the `holdWalk` pose with matching speed, she steps to the other side or behind him if blocked; release and hold again any time) and **Space – Take a photograph** (`photo.ts`: a viewfinder over the real game camera, subject chips, angle arrows, shutter flash, preview card, album). Stop A has five subjects (hands, Bubu in the greenery, selfie, the 3XO with the countryside, landscape; three required), stop B has three (one required). Photos are rendered from the in-game camera via `RenderBackend.capture`; no device camera is ever used. Nobody can photograph while the car is moving.
4. **Hometown arrival** (`hometown.ts`): a quiet village road with a welcome arch, houses, palms and a pond; the family (Amma, Appa, sister; distinct bears) comes out, greetings and hugs, the four scripted lines, luggage out of the boot and into the house.
5. **Sister's engagement**: decorations, stage, lamps, garlands, string lights and chairs (`Hometown.setEngagement`), guests arrive, Dudu and Bubu enter in traditional outfits (`Outfit` `'festive'`: skirt / veshti, shawl, festive colours; faces and proportions unchanged), the couple on stage (no invented details), a respectful ceremony, congratulations, then a playable photograph session (Bubu in her outfit, decorations, the sister and the celebration, together, family group) and an automatic family group photo.
6. **One week**: a calendar flips Day 1 – Day 7 with different activities (breakfast, showing Bubu around hand in hand, greenery photographs, time with family, a lantern-lit evening, a lazy day with a selfie, packing) and the four scripted lines, ending on a "one week has passed" calendar page.
7. **Goodbye and return**: luggage into the boot, hugs, the two scripted lines, the family waves, the car makes a U-turn along the green road; a short non-interactive highway montage, then home.
8. **The email**: Bubu on the sofa with a laptop; the HUD shows a fictional in-game inbox and the "Selection Confirmation – Khalifa University" message, with a visible note that it is story content, not a real email or admission document. The scripted dialogue, a big hug with a soft kiss and hearts, evening sunlight at the window, a slow pull back, then "MISSION 2 – SCENE 3 COMPLETE" / "Some journeys take us home. Others take us closer to our dreams." / "OUR DREAMS ARE TAKING US TO UAE." and a fade out.

**Honest notes.** The XUV 3XO is still the stylised interpretation from Scene 2 (no licensed model); the boot is a simplified cargo recess that is visible only while the tailgate is open. There is no sleepwear and no forehead-kiss pose (the kiss is the hug pose with a soft kiss sound and hearts). Engagement clothes are a simplified skirt/veshti and shawl on the existing rig. Audio is synthesised and has only been checked in code.

- Rig additions: poses `holdWalk`, `shoot`, `selfie`, `posePic`, `point`, `type`, `sitPoint`, `sitCheer`; `setPhone`; the `festive` outfit.
- Engine additions: `Director.capturePhoto` / `setContext`, `RenderBackend.capture`, album / camera / email HUD state, extra input actions (A/D angle, Q done, B album).
- Debug: `?debug` also exposes `window.__m2c`.
- Tests: `tests/mission2c.test.ts` (full headless playthrough: all 30 scripted lines in order, the five-month calendar, drive inputs, five cameras, traffic collision, toll slow-down, parking before each stop, hold-hands distance / speed / release / re-hold, five photographs + album, photography never while moving, festive outfits, 7-day montage, email, completion titles, save flag, no auto-start), `tests/mobile7.test.tsx` (touch: no controls in cinematics, driving HUD and camera cycle, Interact / Photograph / viewfinder / album buttons, the email text, the Scene 2 banner's Continue button).

## Mission 2 – Scene 4: Together Forever
Reached from the "MISSION 2 – SCENE 3 COMPLETE" banner (**Continue to Mission 2 – Scene 4**) or from the menu once Scene 3 is saved. Seven sequences, mostly cinematic, with one hands-on part:

1. **Job struggles** (rejection emails, comfort on the sofa) 2. **Bubu's offer email** (fictional; Position is a neutral placeholder, AED 10,000, UAE) 3. **One month of trying** (second-round email only; no job offer is shown) 4. **Marriage preparation** (calendar, festive outfits, family, drive to the registry office) 5. **Court marriage with the signing gameplay** 6. **Six family photographs** (existing in-game photography and album) 7. **Return home**, certificate kept in a keepsake box, four lines, "MISSION 2 – SCENE 4 COMPLETE" / "OFFICIALLY, FOREVER."

**Signing** (`signing.ts`, `ui/SignScreen.tsx`): a drawing pad on the in-game form (SVG + pointer events, so mouse, finger and pen all work; `touch-action: none`, so nothing scrolls or moves the camera). Draw Dudu's signature, Clear if wanted, **Confirm Signature**; then Bubu's. A dot or tiny scribble cannot be confirmed. Drawing that starts outside the pad leaves no ink, and a stroke ends when the pointer leaves the pad. On the review page either signature can be redone; the registrar then adds an in-game signature and stamp, and the certificate can be read before it is put away. Both signatures are saved (`signatures` in the save). The form is fictional: no registration numbers, authorities or seals, and it makes no legal claim.

- Environment: `registry.ts`; cast and script: `mission2d.ts`; save adds `m2s4Complete`, `signatures`
- Tests: `tests/mission2d.test.ts` (full headless playthrough incl. signing, photos, titles, save), `tests/mobile8.test.tsx` (signing-pad UI events, emails, review/redo/close)

## Mission 2 – Final Scene: Until We Meet Again
Reached from the "MISSION 2 – SCENE 4 COMPLETE" banner (**Continue to Mission 2 – Final Scene**) or from the menu once Scene 4 is saved. About 25 minutes in thirteen sequences, with two hands-on parts. It does not start anything afterwards.

1. **Visa:** a fictional "UAE VISA APPROVED" notice and a readable fictional visa screen, Bubu's call and the hug.
2. **Packing:** suitcases, passport and phone check, the wedding photo, a last moment on the bed, luggage out.
3. **Two cars:** Dudu's black XUV 3XO (Dudu plus three family) and the red Swift (five family, including Bubu), boarding and leaving together.
4. **Playable drive (touch: joystick, Brake, Camera):** the city route with signals, traffic, a flyover and airport signs to the airport drop-off bay. The Swift follows as a convoy: it keeps a safe distance, brakes for traffic and never touches your car.
5. **Arrival, farewell, Bubu enters, takeoff:** the airport exterior, the eight farewell lines, hold hands, hug, the forehead kiss, the departure board and a wide takeoff. Bubu is never shown on the runway.
6. **Return home, first video call:** the quiet 2BHK, then a split-screen call (stacked on a portrait phone).
7. **Laptop (second playable part):** press E / Interact – Open Laptop, walk to the desk, open the inbox, tap the ADCB email, read it and minimise the laptop. Nothing is revealed automatically. The emails are fictional and are not employment documents.
8. **Sharing the news, long-distance montage, ending:** calendar beats with morning and evening light, no invented reunion date, then "MISSION 2 – COMPLETE", "UNTIL WE MEET AGAIN ❤️" and a slow fade.

Code: `mission2e.ts` (script), `swift.ts`, `riders.ts`, `airport.ts`, `uaeroom.ts`, `inbox.ts`. Tests: `tests/mission2e.test.ts` (full headless playthrough) and `tests/mobile9.test.tsx`. With `?debug` the page exposes `window.__m2e`.

## Story mode (how the game is played now)
The menu has one story button: **START OUR JOURNEY** (new player), **CONTINUE OUR JOURNEY** (saved progress) or **REPLAY OUR STORY** (story finished), plus **SETTINGS** (music, sound effects). After the story is finished a separate **CHAPTERS** screen starts the story again from any chapter; it then continues in order to the end.

- `src/game/story.ts` is the story manager's data: the nine registered scenes in narrative order (the real scene ids 1–9: Mission 1 Scenes 1–4, Mission 2 Scenes 1–4, the Final Chapter), each with its kind, required and optional objectives, successor and save flag. It also decides the menu state and the resume point from the save.
- `Game` runs in story mode (`{ story: true }`): when a scene completes, a "Our journey continues…" card (no buttons) is shown, the picture fades to black and the next scene starts by itself. Each scene completes only when its script has received the player's real input for its mandatory objectives (driving, gym, breakfast, hand-holding, photographs, both signatures, the laptop email), so nothing is skipped. A scene can only hand over once.
- After the last scene: "DUDU & BUBU / OUR STORY CONTINUES…", rolling credits (skippable), then "YOU COMPLETED OUR STORY ❤️" with **Replay Our Story** and **Return to Main Menu**.
- Save: the checkpoint is the start of the current scene (`storyScene`); mid-scene cinematic states are never saved. The scene flags, the mandatory objectives completed and `storyDone` are saved. Leaving a scene and pressing CONTINUE restarts that scene.
- Without `story: true` (the per-scene tests) a scene still ends on its own banner with buttons.
- Tests: `tests/story.test.ts` plays all nine scenes and the ending in one run with no manual hand-over; `tests/story-gate.test.ts` leaves each playable scene alone for ten minutes and checks it does not finish; `tests/menu.test.tsx` covers the manager rules and the three menu states.
# Dudu-Bubu
