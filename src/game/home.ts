import type { SaveData } from './save';

export type HomeId = 'old' | '2bhk';

/**
 * Which apartment is the couple's home.
 *
 * Scenes 2 and 3 take place in the old one-room apartment (apartment.ts). Scene 4 moves them into the bigger 2BHK
 * (home2.ts) and records `home: '2bhk'` in the save. Every scene after Scene 4 must build the 2BHK:
 *
 *   const home = homeFor(loadSave()) === '2bhk' ? createHome2(scene, nav) : createApartment(scene, nav);
 */
export function homeFor(save: SaveData): HomeId {
  return save.scene4Complete || save.home === '2bhk' ? '2bhk' : 'old';
}
