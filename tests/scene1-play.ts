// Scene 1 (The Arrival) played by the integrated story test: find the entrance, enter, load the luggage, push the trolley to floor 3, knock.
import type { Harness } from './scene2-play';

export async function playScene1(h: Harness): Promise<void> {
  const { game, step } = h;
  const fail = (m: string): never => {
    throw new Error(m);
  };
  await h.until('opening cinematic hands over control', () => game.snapshot().controls && game.snapshot().stage === 1, 90);
  if (game.hud.get().objective !== 'Objective: Enter your apartment building') fail(`objective text wrong: ${game.hud.get().objective}`);
  step('Scene 1: cab cinematic played, Dudu is controllable, objective shown');
  for (let i = 0; i < 200; i++) await h.frame();
  await h.steer(0, -2.2, 0.6);
  await h.until('entrance prompt', () => game.hud.get().prompt === 'E – Enter Building', 5);
  for (let i = 0; i < 120; i++) await h.frame();
  if (game.snapshot().stage !== 1) fail('standing in the zone must not enter the building by itself');
  game.input.pressInteract();
  await h.until('lobby control', () => game.snapshot().stage === 3 && game.snapshot().controls, 80);
  await h.steer(-7.2, -8.6, 0.9);
  await h.until('trolley prompt', () => game.hud.get().prompt === 'Press E to load the luggage', 5);
  game.input.pressInteract();
  await h.until('trolley attached', () => game.snapshot().attached && game.snapshot().controls, 20);
  const route: Array<[number, number]> = [
    [-3.6, -13.5],
    [-3.6, -20.5],
    [-1.2, -24],
    [-0.4, -16.2],
    [-0.4, -12.5],
    [-3.6, -13.5],
    [-3.6, -20.5],
    [-1.2, -24],
    [-0.4, -16.2],
    [-0.4, -12.5],
  ];
  for (const [x, z] of route) await h.steer(x, z, 0.5);
  await h.until('floor 3 objective', () => game.snapshot().stage === 5, 10);
  await h.steer(2.2, -11.5, 0.8);
  await h.until('knock prompt', () => game.hud.get().prompt === 'Press E to knock', 8);
  game.input.pressInteract();
  await h.until('Scene 1 complete', () => game.snapshot().stage === 8, 120);
  step('Scene 1: entered, loaded the trolley, climbed three floors, knocked');
}
