import { length } from '../physics/lorentz';
import type { Player } from '../physics/player';
import type { ViewSettings } from '../render/worldView';

const VIEW_LABELS = {
  seen: 'what you see (past light cone)',
  measured: 'what you measure (your "now")',
  galilean: 'no relativity (c → ∞)',
} as const;

const HELP: [string, string][] = [
  ['click', 'capture mouse'],
  ['WASD', 'thrust'],
  ['Shift', 'thrust harder'],
  ['C', 'coast: hold velocity, look around freely'],
  ['1 2 3', 'seen / measured / no relativity'],
  ['Q', 'Doppler shift'],
  ['E', 'beaming'],
  ['R', 'relativistic scattering'],
  ['T', 'Thomas–Wigner rotation'],
  ['N', 'day / night'],
  ['[ ]', 'speed of light'],
  ['− =', 'exposure'],
  ['Backspace', 'back to the start'],
  ['H', 'hide this'],
];

export class Hud {
  private readonly readout: HTMLElement;
  private readonly toggles: HTMLElement;
  private readonly help: HTMLElement;

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = '<div class="crosshair"></div><pre class="readout"></pre><div class="toggles"></div><dl class="help"></dl>';
    this.readout = root.querySelector('.readout')!;
    this.toggles = root.querySelector('.toggles')!;
    this.help = root.querySelector('.help')!;
    this.help.innerHTML = HELP.map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join('');
  }

  toggleHelp() {
    this.help.hidden = !this.help.hidden;
  }

  set visible(on: boolean) {
    this.root.hidden = !on;
  }

  update(player: Player, settings: ViewSettings, c: number, cruise: boolean) {
    const beta = length(player.beta);
    this.readout.textContent = [
      `v    ${beta.toFixed(4)} c   (c = ${c.toPrecision(3)} m/s)`,
      `γ    ${player.gamma.toFixed(3)}`,
      `D    ${player.dopplerAhead().toFixed(3)}  at crosshair`,
      `you  ${player.properTime.toFixed(1)} s`,
      `town ${player.worldTime.toFixed(1)} s`,
    ].join('\n');

    const relativistic = settings.view !== 'galilean';
    const chip = (on: boolean, label: string) => `<span class="${on ? 'on' : 'off'}">${label}</span>`;
    this.toggles.innerHTML =
      `<strong>${VIEW_LABELS[settings.view]}</strong>` +
      chip(relativistic && settings.doppler, 'Doppler') +
      chip(relativistic && settings.beaming, 'beaming') +
      chip(relativistic && settings.scatter, 'scattering') +
      chip(player.thomasWigner, 'Wigner') +
      (cruise ? chip(true, 'coasting') : '');
  }
}
