/** Keyboard + touch input. Steering model: forward/back moves along the heading, left/right turns. */
export class Input {
  private keys = new Set<string>();
  joyX = 0;
  joyY = 0;
  touchRun = false;
  /** Touch brake button (driving). */
  touchBrake = false;
  private camQ = false;
  private interactQ = false;
  private contextQ = false;
  private pauseQ = false;
  private skipQ = false;
  private actions: string[] = [];

  constructor() {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private onBlur = (): void => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
  };

  private onDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    switch (e.code) {
      case 'KeyE':
      case 'Enter':
        this.interactQ = true;
        this.skipQ = true;
        this.pushAction('rep');
        break;
      case 'Space':
        this.contextQ = true;
        this.skipQ = true;
        this.pushAction('rep');
        break;
      case 'KeyF':
        this.pushAction('finish');
        break;
      case 'KeyW':
      case 'ArrowUp':
        this.pushAction('up');
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.pushAction('down');
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.pushAction('prev');
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.pushAction('next');
        break;
      case 'KeyQ':
        this.pushAction('finish');
        break;
      case 'KeyB':
        this.pushAction('album');
        break;
      case 'Escape':
      case 'KeyP':
        this.pauseQ = true;
        break;
      case 'KeyC':
        this.camQ = true;
        break;
      default:
        break;
    }
  };

  private onUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  /** -1 (back) .. 1 (forward) */
  get forward(): number {
    const k = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0);
    return Math.max(-1, Math.min(1, k + this.joyY));
  }

  /** -1 (turn right) .. 1 (turn left) */
  get turn(): number {
    const k = (this.down('KeyA', 'ArrowLeft') ? 1 : 0) - (this.down('KeyD', 'ArrowRight') ? 1 : 0);
    return Math.max(-1, Math.min(1, k - this.joyX));
  }

  /** Space (or the touch Brake button) while driving. */
  get brake(): boolean {
    return this.down('Space') || this.touchBrake;
  }

  /** Camera toggle while driving (C key or the touch Camera button); true once per press. */
  takeCamToggle(): boolean {
    const v = this.camQ;
    this.camQ = false;
    return v;
  }

  pressCamera(): void {
    this.camQ = true;
  }

  get run(): boolean {
    return this.down('ShiftLeft', 'ShiftRight') || this.touchRun;
  }

  pressInteract(): void {
    this.interactQ = true;
    this.skipQ = true;
  }

  pressContext(): void {
    this.contextQ = true;
    this.skipQ = true;
  }

  /** Workout actions ('rep', 'up', 'down', 'finish'): keys and the touch workout buttons both feed this queue. */
  pushAction(a: string): void {
    this.actions.push(a);
    if (this.actions.length > 6) this.actions.shift();
  }

  takeAction(): string | null {
    return this.actions.shift() ?? null;
  }

  clearActions(): void {
    this.actions.length = 0;
  }

  pressSkip(): void {
    this.skipQ = true;
  }

  pressPause(): void {
    this.pauseQ = true;
  }

  takeInteract(): boolean {
    const v = this.interactQ;
    this.interactQ = false;
    return v;
  }

  takeContext(): boolean {
    const v = this.contextQ;
    this.contextQ = false;
    return v;
  }

  takePause(): boolean {
    const v = this.pauseQ;
    this.pauseQ = false;
    return v;
  }

  takeSkip(): boolean {
    const v = this.skipQ;
    this.skipQ = false;
    return v;
  }

  clearQueues(): void {
    this.interactQ = false;
    this.contextQ = false;
    this.skipQ = false;
  }
}
