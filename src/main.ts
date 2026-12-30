import './style.css';
import { Player } from './physics/player';
import { loadDetail } from './render/detail';
import { VIEW_MODES, type ViewMode } from './render/materials';
import { WorldView, type ViewSettings } from './render/worldView';
import { Controls } from './ui/controls';
import { Hud } from './ui/hud';
import { buildTown } from './world/town';

const START = { x: 0, z: 135 };
const DEFAULT_C = 10; // m/s

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const loading = document.querySelector<HTMLElement>('#loading')!;
const detail = await loadDetail().catch((e: Error) => {
  loading.textContent = e.message;
  throw e;
});
const town = buildTown();
const player = new Player(town.colliders, town.bounds);
const view = new WorldView(canvas, town, detail);
const hud = new Hud(document.querySelector<HTMLElement>('#hud')!);

let c = DEFAULT_C;
const settings: ViewSettings = { view: 'seen', doppler: true, beaming: true, scatter: true, night: false, exposure: 0 };

const setView = (v: ViewMode) => () => void (settings.view = v);
const setC = (factor: number) => () => void (c = Math.min(1000, Math.max(3, c * factor)));
const controls = new Controls(canvas, player, {
  Digit1: setView('seen'),
  Digit2: setView('measured'),
  Digit3: setView('galilean'),
  KeyQ: () => (settings.doppler = !settings.doppler),
  KeyE: () => (settings.beaming = !settings.beaming),
  KeyR: () => (settings.scatter = !settings.scatter),
  KeyT: () => (player.thomasWigner = !player.thomasWigner),
  KeyN: () => (settings.night = !settings.night),
  KeyC: () => (controls.cruise = !controls.cruise),
  KeyH: () => hud.toggleHelp(),
  BracketLeft: setC(1 / 1.25),
  BracketRight: setC(1.25),
  Minus: () => (settings.exposure -= 0.5),
  Equal: () => (settings.exposure += 0.5),
  Backspace: start,
});

function start() {
  Object.assign(player, { ...START, yaw: 0, pitch: 0, beta: [0, 0, 0] });
  controls.cruise = false;
}

const resize = () => view.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio, 2));
window.addEventListener('resize', resize);

start();
const frozen = applyUrl(new URLSearchParams(location.search));
resize();

let last = performance.now();
function frame(now: number) {
  // The first frame's timestamp can predate `last`.
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
  last = now;
  if (!frozen) player.step(dt, controls.read(), c);
  view.render(player, settings, c, dt);
  hud.update(player, settings, c, controls.cruise);
  requestAnimationFrame(frame);
}
loading.remove();
requestAnimationFrame(frame);

/**
 * Reproducible views, for sharing and for scripts/shot.mjs:
 *   ?z=60&beta=0.8&heading=0&yaw=30&t=12&view=measured&night&freeze
 * Angles in degrees; heading is the direction of motion, yaw that of the gaze (0 = down the street).
 */
function applyUrl(q: URLSearchParams): boolean {
  const num = (key: string, fallback: number) => (q.has(key) ? Number(q.get(key)) : fallback);
  const flag = (key: string, fallback: boolean) => (q.has(key) ? q.get(key) !== '0' : fallback);
  const rad = Math.PI / 180;

  c = num('c', c);
  player.x = num('x', player.x);
  player.z = num('z', player.z);
  player.yaw = num('yaw', 0) * rad;
  player.pitch = num('pitch', 0) * rad;
  const beta = Math.min(num('beta', 0), 0.999);
  const heading = num('heading', 0) * rad;
  player.beta = [-Math.sin(heading) * beta, 0, -Math.cos(heading) * beta];
  player.worldTime = num('t', 0);
  player.worldCt = player.worldTime * c;
  controls.cruise = beta > 0;

  const mode = VIEW_MODES.find((m) => m === q.get('view'));
  if (mode) settings.view = mode;
  settings.doppler = flag('doppler', settings.doppler);
  settings.beaming = flag('beaming', settings.beaming);
  settings.scatter = flag('scatter', settings.scatter);
  settings.night = flag('night', settings.night);
  settings.exposure = num('exposure', settings.exposure);
  hud.visible = flag('hud', true);
  return flag('freeze', false);
}

// Hook for scripts/check-render.mjs
if (import.meta.env.DEV) Object.assign(window, { game: { player, view, settings } });
