import type { Input, Player } from '../physics/player';

const LOOK_SPEED = 0.0022;
const MAX_PITCH = 1.55;

/** Keyboard state and pointer-lock mouse look. `commands` maps a KeyboardEvent.code to a one-shot action. */
export class Controls {
  cruise = false;
  private readonly held = new Set<string>();

  constructor(canvas: HTMLCanvasElement, player: Player, commands: Record<string, () => void>) {
    canvas.addEventListener('click', () => canvas.requestPointerLock());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      player.yaw -= e.movementX * LOOK_SPEED;
      player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - e.movementY * LOOK_SPEED));
    });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') e.preventDefault();
      if (!e.repeat) commands[e.code]?.();
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  read(): Input {
    const axis = (plus: string[], minus: string[]) =>
      Number(plus.some((k) => this.held.has(k))) - Number(minus.some((k) => this.held.has(k)));
    return {
      forward: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
      right: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
      sprint: this.held.has('ShiftLeft') || this.held.has('ShiftRight'),
      cruise: this.cruise,
    };
  }
}
