import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { Player } from '../../domain/entities/Player';
import { glowMaterial, std, type CreatureRig } from './models';

const SPH = new SphereGeometry(0.5, 14, 10);
const BOX = new BoxGeometry(1, 1, 1);
const CYL = new CylinderGeometry(0.5, 0.5, 1, 14);

function put<T extends Mesh | Group>(o: T, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): T {
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/**
 * The hero wears her upgrades: almost every permanent upgrade from the Cashier's Cage adds
 * something visible to Lucky Streak's model, so a strong run LOOKS strong.
 *
 *  damage -> golden horseshoes        pierce -> glowing rings on the horn   ricochet -> a spring on her back
 *  crit -> Trixie's starry cape       fire rate -> a rainbow scarf          move speed -> winged hooves
 *  dash -> flight goggles             magnet -> a horseshoe magnet orbits   bits -> a gold coin necklace
 *  combo timer -> a pocket watch      shield -> little shields orbit her    max health -> apple brooches
 *  blueprint -> a rolled-up plan      weapon level -> rings around the floating weapon
 */
export class PlayerOutfit {
  private readonly shoes: Mesh[] = [];
  private readonly hornRings: Mesh[] = [];
  private readonly spring = new Group();
  private readonly cape = new Group();
  private readonly scarf = new Group();
  private readonly hoofWings: Group[] = [];
  private readonly goggles = new Group();
  private readonly magnet = new Group();
  private readonly necklace = new Group();
  private readonly watch = new Group();
  private readonly shields: Mesh[] = [];
  private readonly brooches: Mesh[] = [];
  private readonly scroll = new Group();
  private readonly weaponRings: Mesh[] = [];
  private readonly orbit = new Group();

  constructor(rig: CreatureRig, weaponHolder: Group) {
    const gold = std(0xe3b341, 0.25, 0.9);
    const body = rig.body;
    const head = rig.head!;

    // golden horseshoes on all four hooves
    for (const leg of rig.legs) {
      const shoe = put(new Mesh(new TorusGeometry(0.16, 0.05, 6, 16, Math.PI * 1.5), gold), 0.02, -0.66, 0);
      shoe.rotation.set(Math.PI / 2, 0, Math.PI * 0.75);
      leg.add(shoe);
      this.shoes.push(shoe);
      // little wings on the hooves (move speed)
      const wing = new Group();
      const feather = new Mesh(new PlaneGeometry(0.34, 0.14), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: DoubleSide }));
      feather.position.set(-0.12, 0, 0);
      wing.add(feather);
      const feather2 = feather.clone();
      feather2.position.set(-0.08, 0.08, 0);
      feather2.scale.set(0.7, 1, 1);
      wing.add(feather2);
      wing.position.set(-0.05, -0.5, 0);
      wing.rotation.set(0, 0, 0.5);
      leg.add(wing);
      this.hoofWings.push(wing);
    }

    // glowing rings around the horn (pierce)
    for (let i = 0; i < 3; i++) {
      const ring = new Mesh(new TorusGeometry(0.11 - i * 0.025, 0.022, 6, 18), glowMaterial(0x7de8ff, 2.2));
      put(ring, 0.28 + i * 0.1, 0.36 + i * 0.13, 0).rotation.set(Math.PI / 2, 0, -0.5);
      head.add(ring);
      this.hornRings.push(ring);
    }

    // a coiled spring on the back (ricochet)
    const springMat = std(0xb8bcc4, 0.25, 0.95);
    for (let i = 0; i < 4; i++) this.spring.add(put(new Mesh(new TorusGeometry(0.16, 0.035, 6, 16), springMat), 0, i * 0.09, 0).rotateX(Math.PI / 2));
    this.spring.add(put(new Mesh(SPH, std(0xd4202c, 0.4)), 0, 0.44, 0, 0.22));
    put(this.spring, -0.42, 1.48, 0);
    body.add(this.spring);

    // Trixie's cape: deep purple with gold stars, draped over the back (crit)
    const capeMat = new MeshStandardMaterial({ color: 0x3a1f6a, roughness: 0.7, side: DoubleSide });
    const cloth = new Mesh(new PlaneGeometry(1.5, 1.0, 6, 3), capeMat);
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.set(-0.2, 1.56, 0);
    this.cape.add(cloth);
    for (const [x, z] of [[-0.5, 0.25], [0.05, -0.2], [-0.25, -0.05], [0.3, 0.22]] as const) {
      this.cape.add(put(new Mesh(SPH, glowMaterial(0xffd23f, 1.8)), x, 1.58, z, 0.1, 0.03, 0.1));
    }
    body.add(this.cape);

    // rainbow scarf around the neck with two trailing tails (fire rate)
    const colors = [0xd4202c, 0xf0b323, 0x4f9a3a, 0x2f86b8, 0x7a3fb8];
    colors.forEach((c, i) => {
      const m = std(c, 0.6);
      this.scarf.add(put(new Mesh(new TorusGeometry(0.36, 0.04, 6, 20), m), 0.72, 1.5 + i * 0.05, 0, 1, 1, 1).rotateX(Math.PI / 2));
      const tail = put(new Mesh(BOX, m), 0.25 - i * 0.02, 1.62 + i * 0.03, 0.25, 0.7, 0.03, 0.06);
      tail.rotation.y = 0.35;
      this.scarf.add(tail);
    });
    body.add(this.scarf);

    // flight goggles on the forehead (dash)
    const strap = std(0x3a2a20, 0.7);
    this.goggles.add(put(new Mesh(new TorusGeometry(0.46, 0.04, 6, 24), strap), 0.05, 0.18, 0).rotateX(Math.PI / 2));
    for (const z of [0.16, -0.16]) {
      this.goggles.add(put(new Mesh(CYL, gold), 0.46, 0.3, z, 0.2, 0.08, 0.2).rotateZ(Math.PI / 2 - 0.3));
      this.goggles.add(put(new Mesh(CYL, glowMaterial(0xffb347, 1.4)), 0.5, 0.31, z, 0.15, 0.04, 0.15).rotateZ(Math.PI / 2 - 0.3));
    }
    head.add(this.goggles);

    // gold coin necklace (bits)
    this.necklace.add(put(new Mesh(new TorusGeometry(0.34, 0.025, 6, 24), gold), 0.78, 1.42, 0).rotateX(Math.PI / 2 - 0.4));
    this.necklace.add(put(new Mesh(CYL, gold), 1.0, 1.2, 0, 0.22, 0.04, 0.22).rotateZ(Math.PI / 2));
    body.add(this.necklace);

    // pocket watch on the vest (combo timer)
    this.watch.add(put(new Mesh(CYL, gold), 0, 0, 0, 0.24, 0.06, 0.24).rotateX(Math.PI / 2));
    this.watch.add(put(new Mesh(CYL, std(0xf4efe2, 0.4)), 0, 0, 0.035, 0.19, 0.02, 0.19).rotateX(Math.PI / 2));
    this.watch.add(put(new Mesh(BOX, std(0x1a1208, 0.5)), 0, 0.04, 0.05, 0.02, 0.09, 0.01));
    put(this.watch, 0.45, 1.05, 0.5);
    body.add(this.watch);

    // apple brooches on the chest (extra max health)
    for (let i = 0; i < 3; i++) {
      const apple = put(new Mesh(SPH, std(0xd4202c, 0.35)), 0.86, 1.05 + i * 0.16, -0.25 + i * 0.12, 0.15);
      body.add(apple);
      this.brooches.push(apple);
    }

    // rolled blueprint strapped to the side
    this.scroll.add(put(new Mesh(CYL, std(0x2a5a8a, 0.6)), 0, 0, 0, 0.18, 0.9, 0.18).rotateX(Math.PI / 2));
    this.scroll.add(put(new Mesh(CYL, std(0xe8d8b0, 0.7)), 0, 0, 0, 0.2, 0.12, 0.2).rotateX(Math.PI / 2));
    put(this.scroll, -0.1, 1.42, -0.42);
    this.scroll.rotation.y = 0.25;
    body.add(this.scroll);

    // things that orbit around her: the magnet and the shield charges
    const red = std(0xc41a2a, 0.4);
    const tips = std(0xd0d4da, 0.25, 0.9);
    this.magnet.add(put(new Mesh(new TorusGeometry(0.22, 0.08, 8, 18, Math.PI), red), 0, 0, 0));
    for (const x of [0.22, -0.22]) this.magnet.add(put(new Mesh(BOX, tips), x, -0.1, 0, 0.16, 0.2, 0.16));
    this.orbit.add(this.magnet);
    for (let i = 0; i < 6; i++) {
      const s = new Mesh(new CylinderGeometry(0.22, 0.22, 0.06, 6), glowMaterial(0x8fd8ff, 1.6));
      s.rotation.x = Math.PI / 2;
      this.orbit.add(s);
      this.shields.push(s);
    }
    rig.root.add(this.orbit);

    // rings around the floating weapon: one per weapon level above 1
    for (let i = 0; i < 5; i++) {
      const r = new Mesh(new TorusGeometry(0.42 + i * 0.07, 0.02, 6, 28), glowMaterial(0xffd23f, 1.8));
      weaponHolder.add(r);
      this.weaponRings.push(r);
    }
  }

  update(p: Player, t: number): void {
    const m = p.mods;
    for (const s of this.shoes) s.visible = m.damage > 1.01;
    this.hornRings.forEach((r, i) => {
      r.visible = m.pierce > i;
      r.rotation.z = -0.5 + Math.sin(t * 4 + i) * 0.1;
    });
    this.spring.visible = m.bounce > 0;
    this.spring.scale.y = 1 + Math.sin(t * 9) * 0.12;
    this.cape.visible = m.crit > 0.06;
    this.cape.rotation.z = Math.sin(t * 3) * 0.03;
    this.scarf.visible = m.fireRate > 1.01;
    for (const w of this.hoofWings) {
      w.visible = m.moveSpeed > 1.01;
      w.rotation.z = 0.5 + Math.sin(t * 14) * 0.35;
    }
    this.goggles.visible = m.dashCooldown < 0.99 || m.dashDamage;
    this.necklace.visible = m.bits > 1.01;
    this.watch.visible = m.comboWindow > 0;
    this.watch.rotation.z = Math.sin(t * 2) * 0.3;
    this.brooches.forEach((b, i) => (b.visible = p.maxHp - 3 > i));
    this.scroll.visible = p.hasBlueprint;

    // orbiters: they spin around her at shoulder height (counter-rotated so the root turn does not matter)
    this.orbit.rotation.y = t * 1.6;
    this.magnet.visible = m.magnet > 1.01;
    this.magnet.position.set(Math.cos(0) * 1.5, 2.6 + Math.sin(t * 3) * 0.1, 0);
    this.magnet.rotation.set(0, t * 2, 0);
    const shieldCount = Math.min(this.shields.length, p.shield);
    this.shields.forEach((s, i) => {
      s.visible = i < shieldCount;
      const a = (i / Math.max(1, shieldCount)) * Math.PI * 2 + Math.PI;
      s.position.set(Math.cos(a) * 1.3, 1.6 + Math.sin(t * 4 + i) * 0.1, Math.sin(a) * 1.3);
      s.rotation.z = t * 3;
    });

    const level = p.weaponLevel(p.current);
    this.weaponRings.forEach((r, i) => {
      r.visible = level - 1 > i;
      r.rotation.set(Math.PI / 2 + Math.sin(t * 2 + i) * 0.5, t * (1.5 + i * 0.4), 0);
    });
  }
}
