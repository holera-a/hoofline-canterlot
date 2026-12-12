import {
  AmbientLight, Color, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, MeshStandardMaterial, Scene, WebGLRenderer, NeutralToneMapping,
} from 'three';
import { ENEMIES } from '../../domain/content/enemies';
import { installToonShading } from './toon';
import { createPost } from './post';
import { animateRig, buildEnemy, buildPlayer, newAnimState, type AnimState, type CreatureRig } from './models';

/**
 * Debug page (`?models`): every creature model in a row on a neutral floor, rendered with the same toon shading,
 * outlines and bloom as the game. Keys: 1 idle, 2 trot, 3 run; `?view=top|side|angle`, `?pose=idle|trot|run`.
 * Exposes `window.__models` so screenshot scripts can step the animation deterministically.
 */
export function startModelViewer(container: HTMLElement, params: URLSearchParams): void {
  installToonShading();
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  container.style.cssText = 'position:fixed;inset:0';
  container.prepend(renderer.domElement);
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
  const scene = new Scene();
  scene.background = new Color(0x3a3340);
  scene.add(new AmbientLight(0xfff0dc, 0.6), new HemisphereLight(0xffe8cc, 0x241a14, 0.5));
  const sun = new DirectionalLight(0xfff0d8, 1.7);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -30;
  sun.shadow.camera.right = sun.shadow.camera.top = 30;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(200, 60), new MeshStandardMaterial({ color: 0xb8a88a, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const only = params.get('only');
  const ids = only ? only.split(',') : ['player', ...Object.keys(ENEMIES).filter((k) => k !== 'postmare')];
  const rigs: CreatureRig[] = [];
  const perRow = Number(params.get('cols')) || 6;
  const spacing = Number(params.get('gap')) || 7;
  const rowGap = spacing * 1.1;
  ids.forEach((id, i) => {
    const rig = id === 'player' ? buildPlayer() : buildEnemy(id as never);
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    rig.root.position.set((col - (Math.min(perRow, ids.length) - 1) / 2) * spacing, 0, row * rowGap);
    rig.root.rotation.y = Number(params.get('yaw') ?? -Math.PI / 2 + 0.0);
    rig.root.traverse((o) => { o.castShadow = true; });
    scene.add(rig.root);
    rigs.push(rig);
  });
  const rows = Math.ceil(ids.length / perRow);
  const camera = new PerspectiveCamera(Number(params.get('fov')) || 30, 1, 1, 200);
  const view = params.get('view') ?? 'top';
  const post = createPost(renderer, scene, camera, 1, 1);
  const resize = (): void => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    post.setSize(w, h);
    camera.aspect = w / h;
    const cz = ((rows - 1) * rowGap) / 2;
    const dist = Math.max(14, (Math.min(perRow, ids.length) * spacing) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * 1.05);
    if (view === 'side') camera.position.set(0, 3, cz + dist);
    else if (view === 'angle') camera.position.set(dist * 0.3, dist * 0.7, cz + dist * 0.7);
    else camera.position.set(0, dist, cz + 3);
    camera.lookAt(0, 0.8, cz);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  let pose = params.get('pose') ?? 'idle';
  let t = 0;
  const states: AnimState[] = rigs.map(() => newAnimState());
  const pick = (n: string): number => Number(params.get(n) ?? 0);
  const step = (dt: number): void => {
    t += dt;
    const speed = pose === 'run' ? 8 : pose === 'trot' ? 4 : 0;
    rigs.forEach((rig, i) => {
      const a = states[i]!;
      a.t = t;
      a.speed = speed;
      a.walk += dt * (4 + speed * 1.1);
      a.hurt = pick('hurt');
      a.alert = pick('alert');
      a.cast = pick('cast');
      a.kick = pick('kick');
      a.dash = pick('dash');
      a.alicorn = pick('alicorn');
      a.hop = pick('hop');
      a.attack = pick('attack');
      a.glow = pick('glow');
      a.look = pick('look');
      animateRig(rig, a);
    });
    post.composer.render(dt);
  };
  let last = performance.now();
  const loop = (now: number): void => {
    if (!(window as unknown as { __manual?: boolean }).__manual) step(Math.min(0.05, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.addEventListener('keydown', (e) => { pose = e.key === '2' ? 'trot' : e.key === '3' ? 'run' : e.key === '1' ? 'idle' : pose; });
  (window as unknown as Record<string, unknown>).__models = { step, setPose: (p: string) => { pose = p; }, rigs };
}
