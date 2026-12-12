import {
  NeutralToneMapping, AmbientLight, Color, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Plane,
  PointLight, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { EventBus } from '../../application/EventBus';
import type { GameWorld } from '../../application/GameWorld';
import type { FrameView, ScenePort } from '../../application/ports';
import type { RunSession } from '../../application/RunSession';
import type { Vec2 } from '../../domain/math/geometry';
import { Effects } from './Effects';
import { Gore } from './Gore';
import { EntityViews } from './EntityViews';
import { LevelView } from './LevelView';
import { HomeClutter } from './HomeClutter';
import { clutterGrime } from '../../domain/content/story';
import { lampFlicker } from '../../domain/content/homeClutter';
import { Particles } from './particles';
import { Sprites } from './sprites';
import { createPost, type PostFx } from './post';
import { installToonShading } from './toon';

const CAMERA_HEIGHT = 33;
const CAMERA_BACK = 7;
const AIM_PLANE_Y = 0.8;

/**
 * The three.js adapter. It implements two ports from the application layer:
 * `ScenePort` (answers camera questions) and `FrameView` (draws a frame).
 * Nothing outside `infrastructure/three` ever touches three.js.
 */
export class ThreeScene implements ScenePort, FrameView {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 1, 200);
  private readonly post: PostFx;
  private readonly particles: Particles;
  private readonly sprites: Sprites;
  private readonly effects: Effects;
  /** Settings: 0 = no camera shake, 1 = full. */
  shakeScale = 1;
  private readonly entities: EntityViews;
  private readonly light: PointLight;
  private readonly sun: DirectionalLight;
  private readonly flashLight: PointLight;
  private readonly gore: Gore;
  private readonly ambient: AmbientLight;
  private readonly hemi: HemisphereLight;
  private levelView: LevelView | null = null;
  /** The mess in Lucky's cottage (null on every other level) and the home number it was built for. */
  private clutter: HomeClutter | null = null;
  private homeIndex = 0;
  private homeBaseLight = 0;
  private currentWorld: GameWorld | null = null;
  private readonly look = new Vector3();
  private readonly camPos = new Vector3();
  private readonly lean = new Vector2();
  private readonly ray = new Raycaster();
  private readonly plane = new Plane(new Vector3(0, 1, 0), -AIM_PLANE_Y);
  private readonly pointer = { x: 0, y: 0 };
  private clock = 0;
  private width = 1;
  private height = 1;

  constructor(private readonly container: HTMLElement, bus: EventBus) {
    installToonShading();
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.domElement.className = 'game-canvas';
    container.prepend(this.renderer.domElement);

    this.scene.background = new Color(0x0a0806);
    this.ambient = new AmbientLight(0xfff0dc, 0.5);
    this.hemi = new HemisphereLight(0xffe8cc, 0x241a14, 0.45);
    this.sun = new DirectionalLight(0xfff0d8, 1.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -30;
    sc.right = sc.top = 30;
    sc.near = 5;
    sc.far = 90;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.light = new PointLight(0xffd9a0, 40, 20, 1.6);
    this.light.position.set(0, 6, 0);
    this.flashLight = new PointLight(0xffb060, 0, 14, 1.6);
    this.scene.add(this.ambient, this.hemi, this.light, this.flashLight);

    this.post = createPost(this.renderer, this.scene, this.camera, 1, 1);
    this.particles = new Particles(this.scene);
    this.sprites = new Sprites(this.scene);
    this.entities = new EntityViews(this.scene, this.sprites.tracerTexture);
    this.gore = new Gore(this.particles);
    this.scene.add(this.gore.group);
    this.effects = new Effects(bus, this.particles, this.sprites, this.post, this.gore, this.entities);

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => {
      const r = container.getBoundingClientRect();
      this.pointer.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      this.pointer.y = Math.max(-1, Math.min(1, -(((e.clientY - r.top) / r.height) * 2 - 1)));
    });
    this.resize();
    this.camPos.set(0, CAMERA_HEIGHT, CAMERA_BACK);
  }

  private resize(): void {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.post.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    // keep the visible width roughly constant on narrow screens
    this.camera.fov = this.camera.aspect < 1.4 ? 38 * (1.4 / this.camera.aspect) ** 0.6 : 38;
    this.camera.updateProjectionMatrix();
  }

  // --------------------------------------------------------------- ScenePort
  pointerToWorld(ndcX: number, ndcY: number): Vec2 | null {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new Vector2(ndcX, ndcY), this.camera);
    const hit = this.ray.ray.intersectPlane(this.plane, new Vector3());
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  worldToScreen(x: number, z: number): { x: number; y: number } | null {
    const v = new Vector3(x, 1.6, z).project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height };
  }

  // --------------------------------------------------------------- FrameView
  update(session: RunSession, realDt: number, simDt: number): void {
    this.clock += realDt;
    const world = session.world;
    if (world !== this.currentWorld) this.bindWorld(world);

    let heat = 0;
    let focus: Vec2 = { x: 0, z: 0 };
    if (world && this.levelView) {
      const p = world.player;
      focus = p.pos;
      heat = Math.min(1, session.combo.count / 24);
      this.levelView.update(world, this.clock);
      this.clutter?.update(this.clock);
      this.entities.update(world, this.clock, realDt, session.phase === 'level' || session.phase === 'menu' || session.phase === 'gameOver' || session.phase === 'story' ? p.alive || session.phase === 'menu' : false);
      this.light.position.set(p.pos.x, 7, p.pos.z);
      this.light.color.setHex(p.hasBuff('alicorn') ? 0xffffff : 0xffd9a0);
      if (this.homeIndex > 0) {
        // the dirtier the cottage, the sicker the lamp light (yellow-green) and the more it stutters
        this.light.color.lerp(new Color(0xc9b86a), clutterGrime(this.homeIndex) * 0.6);
        this.light.intensity = this.homeBaseLight * lampFlicker(this.homeIndex, this.clock);
      }
      this.sun.position.set(p.pos.x - 14, 34, p.pos.z + 10);
      this.sun.target.position.set(p.pos.x, 0, p.pos.z);
      this.flashLight.position.set(this.effects.muzzleAt.x, 2, this.effects.muzzleAt.z);
      this.flashLight.intensity = this.effects.muzzle * 60;
    }
    this.particles.update(simDt);
    this.sprites.update(simDt);
    this.gore.update(simDt);

    // camera rig: follow the player, lean toward the cursor, shake
    const sc = this.camera;
    const lean = this.lean;
    const ptr = this.pointer;
    lean.x += ((ptr.x * 5) - lean.x) * Math.min(1, realDt * 5);
    lean.y += ((ptr.y * 3.5) - lean.y) * Math.min(1, realDt * 5);
    const shake = this.effects.shake * this.shakeScale;
    const tx = focus.x + lean.x + this.effects.kickX + (Math.random() - 0.5) * shake;
    const tz = focus.z - lean.y + this.effects.kickZ + (Math.random() - 0.5) * shake;
    this.camPos.x += (tx - this.camPos.x) * Math.min(1, realDt * 7);
    this.camPos.z += (tz + CAMERA_BACK - this.camPos.z) * Math.min(1, realDt * 7);
    sc.position.set(this.camPos.x, CAMERA_HEIGHT, this.camPos.z);
    this.look.set(this.camPos.x, 0, this.camPos.z - CAMERA_BACK);
    sc.lookAt(this.look);

    this.effects.update(realDt, this.clock, heat);
    this.post.composer.render(realDt);
  }

  private bindWorld(world: GameWorld | null): void {
    this.currentWorld = world;
    this.levelView?.dispose();
    this.levelView = null;
    this.clutter?.dispose();
    this.clutter = null;
    this.homeIndex = 0;
    this.setMood(0);
    this.entities.reset();
    if (!world) {
      this.scene.background = new Color(0x120022);
      return;
    }
    const th = world.theme;
    this.scene.background = new Color(th.background).lerp(new Color(0x2a1a4a), 0.45);
    this.levelView = new LevelView(world.level, th, world);
    this.scene.add(this.levelView.group);
    this.gore.reset(world.level.width + 4, world.level.height + 4);
    // darker levels get less ambient light and a stronger sun, so shadows and lamps do the work
    const dark = th.darkness;
    this.ambient.color.setHex(th.lamp).lerp(new Color(0xffffff), 0.8);
    this.ambient.intensity = 1.0 - dark * 0.5;
    this.hemi.intensity = 0.8 - dark * 0.35;
    this.sun.intensity = 1.5 + dark * 0.6;
    this.light.intensity = 30 + dark * 40;
    this.homeBaseLight = this.light.intensity;
    if (world.spec.kind === 'home') {
      this.homeIndex = world.spec.index;
      this.clutter = new HomeClutter(this.homeIndex);
      this.scene.add(this.clutter.group);
      const grime = clutterGrime(this.homeIndex);
      this.setMood(grime);
      this.ambient.intensity *= 1 - grime * 0.22;
      this.hemi.intensity *= 1 - grime * 0.25;
      this.homeBaseLight *= 1 - grime * 0.18;
    }
    this.camPos.set(world.player.pos.x, CAMERA_HEIGHT, world.player.pos.z + CAMERA_BACK);
  }

  /** The mood of the post effects: 0 = normal, 1 = the filthiest home (heavy film grain, sickly tint, dark corners). */
  private setMood(grime: number): void {
    const u = this.post.fx.uniforms;
    u.uGrain!.value = grime * 0.09;
    (u.uTint!.value as Color).setRGB(1 - grime * 0.04, 1 - grime * 0.06, 1 - grime * 0.22);
    u.uVignette!.value = 0.45 + grime * 0.3;
  }
}
