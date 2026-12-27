import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type {
  BikeCustomization,
  BonusGateDef,
  CheckpointDef,
  ChevronSignDef,
  ForkDef,
  PuddleDef,
  RampDef,
  TrailFlagDef,
} from './types';

export interface LimbRig {
  thigh: THREE.Mesh;
  knee: THREE.Mesh;
  shin: THREE.Mesh;
  shoe: THREE.Group;
  hipOffsetX: number;
  side: -1 | 1;
}

export interface BikeRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  forkPivot: THREE.Group;
  crankPivot: THREE.Group;
  leftPedal: THREE.Group;
  rightPedal: THREE.Group;
  pelvis: THREE.Group;
  riderTorso: THREE.Group;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
  shadowMesh: THREE.Mesh;
  frameMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshPhysicalMaterial;
  jerseyMat: THREE.MeshStandardMaterial;
  goggleLensMat: THREE.MeshPhysicalMaterial;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  decalStripe: THREE.Mesh;
  decalChevron: THREE.Mesh;
  riderHead: THREE.Group;
  bodyBaseY: number;
}

// Bottom bracket center in bodyPivot local space (bike faces -Z)
const BB_Y = 0.37;
const BB_Z = 0.04;
const CRANK_LENGTH = 0.175;
const THIGH_LEN = 0.43;
const SHIN_LEN = 0.42;

// Zero-GC scratch objects for IK updates
const _ikStart = new THREE.Vector3();
const _ikEnd = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikUp = new THREE.Vector3(0, 1, 0);

function orientTube(mesh: THREE.Mesh, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  _ikStart.set(ax, ay, az);
  _ikEnd.set(bx, by, bz);
  const len = _ikStart.distanceTo(_ikEnd);
  mesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  if (len > 0.0001) {
    _ikDir.subVectors(_ikEnd, _ikStart).divideScalar(len);
    mesh.quaternion.setFromUnitVectors(_ikUp, _ikDir);
    mesh.scale.set(1, len, 1);
  }
}

export function createBikeRiderRig(textures: ProceduralTextureSet): BikeRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Calibrated PBR material palette
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8632b, // Signature alpine ember orange
    roughness: 0.22,
    metalness: 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const frameDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1c2123,
    roughness: 0.42,
    metalness: 0.65,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x1c2123,
    roughness: 0.34,
    metalness: 0.72,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x525a60,
    roughness: 0.28,
    metalness: 0.88,
  });
  const kashimaGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a845,
    roughness: 0.18,
    metalness: 0.92,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x191b1d,
    roughness: 0.94,
    metalness: 0.02,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xbac2c7,
    roughness: 0.25,
    metalness: 0.95,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x8e9599,
    roughness: 0.35,
    metalness: 0.9,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: 0x1d3b37,
    roughness: 0.78,
    metalness: 0.0,
  });
  const jerseyAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e7,
    roughness: 0.72,
    metalness: 0.0,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0xcab693,
    roughness: 0.84,
    metalness: 0.0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.86,
    metalness: 0.0,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x151718,
    roughness: 0.55,
    metalness: 0.12,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4540,
    roughness: 0.82,
    metalness: 0.05,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x202426,
    roughness: 0.8,
    metalness: 0.05,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f1e7,
    roughness: 0.2,
    metalness: 0.06,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x162936,
    roughness: 0.08,
    metalness: 0.92,
    clearcoat: 1.0,
  });

  const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);

  const makeStaticTube = (
    a: [number, number, number],
    b: [number, number, number],
    r: number,
    mat: THREE.Material,
  ) => {
    const vA = new THREE.Vector3(...a);
    const vB = new THREE.Vector3(...b);
    const len = vA.distanceTo(vB);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    mesh.position.copy(vA).add(vB).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vB.clone().sub(vA).normalize());
    mesh.castShadow = true;
    return mesh;
  };

  // Detailed downhill wheel with knobby tread lugs, deep-section rim, spokes, disc rotor & optional cassette
  const makeWheel = (withCassette: boolean) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.064, 12, 24), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);

    // 18 knobby MTB tire tread lugs around circumference so spinning reads crisply
    const lugGeo = new THREE.BoxGeometry(0.088, 0.022, 0.042);
    const lugCount = 18;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, tireMat);
      lug.position.set(0, Math.cos(a) * 0.39, Math.sin(a) * 0.39);
      lug.rotation.x = -a;
      wg.add(lug);
    }

    // Anodized deep-section rim + bright inner decal strip
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.256, 0.019, 8, 22), rimMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);

    const rimAccent = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.009, 6, 22), frameMat);
    rimAccent.rotation.y = Math.PI / 2;
    wg.add(rimAccent);

    // Machined hub + flanges
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 12), metalMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    for (const sx of [-0.048, 0.048]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 12), kashimaGoldMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = sx;
      wg.add(flange);
    }

    // 8 crossed spoke pairs (fast & sharp silhouette)
    const spokeGeo = new THREE.BoxGeometry(0.008, 0.5, 0.008);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spokeGeo, metalMat);
      sp.rotation.x = (i * Math.PI) / 6;
      wg.add(sp);
    }

    // Drilled brake rotor + anodized spider carrier (left side)
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.009, 16), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = -0.062;
    wg.add(rotor);

    const carrier = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.012, 6), frameDarkMat);
    carrier.rotation.z = Math.PI / 2;
    carrier.position.x = -0.062;
    wg.add(carrier);

    // 7-speed rear cassette stack (right side)
    if (withCassette) {
      const cogRadii = [0.092, 0.078, 0.064, 0.052, 0.042];
      cogRadii.forEach((r, idx) => {
        const cog = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.008, 12), idx === 0 ? kashimaGoldMat : metalMat);
        cog.rotation.z = Math.PI / 2;
        cog.position.x = 0.052 + idx * 0.011;
        wg.add(cog);
      });
    }
    return wg;
  };

  // Wheels positioned along Z axis (bike faces -Z)
  const rearWheel = makeWheel(true);
  rearWheel.position.set(0, 0.39, 0.58);
  bodyPivot.add(rearWheel);

  // Fork & cockpit steering assembly
  const forkPivot = new THREE.Group();
  forkPivot.position.set(0, 0.9, -0.44);
  bodyPivot.add(forkPivot);

  const frontWheel = makeWheel(false);
  frontWheel.position.set(0, -0.51, -0.2);
  forkPivot.add(frontWheel);

  // Dual-crown downhill suspension fork (lower legs + Kashima stanchions + upper/lower crowns + fender)
  for (const side of [-0.082, 0.082]) {
    // Upper Kashima gold stanchion tube
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 10), kashimaGoldMat);
    upper.position.set(side, -0.1, -0.05);
    upper.rotation.x = 0.34;
    upper.castShadow = true;
    forkPivot.add(upper);

    // Lower matte black casting leg
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.027, 0.36, 10), frameDarkMat);
    lower.position.set(side, -0.37, -0.145);
    lower.rotation.x = 0.34;
    lower.castShadow = true;
    forkPivot.add(lower);

    // Orange decal sleeve on lower leg
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0315, 0.0315, 0.11, 10), frameMat);
    sleeve.position.set(side, -0.33, -0.13);
    sleeve.rotation.x = 0.34;
    forkPivot.add(sleeve);
  }
  // Fork lower arch bridge & front mudguard fender
  const forkArch = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.045), frameDarkMat);
  forkArch.position.set(0, -0.19, -0.115);
  forkPivot.add(forkArch);

  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 0.12, 12, 1, true, -0.42, 0.85),
    frameDarkMat,
  );
  fender.rotation.z = Math.PI / 2;
  fender.position.set(0, -0.49, -0.2);
  forkPivot.add(fender);

  // Dual fork crowns
  for (const cy of [0.06, -0.08]) {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.026, 0.075), frameDarkMat);
    crown.position.set(0, cy, -0.02 + (cy < 0 ? -0.03 : 0));
    forkPivot.add(crown);
  }

  // Front hydraulic brake caliper
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.075, 0.06), frameDarkMat);
  caliper.position.set(-0.07, -0.47, -0.09);
  forkPivot.add(caliper);

  // CNC Stem & wide riser MTB handlebar
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.12), metalMat);
  stem.position.set(0, 0.11, -0.02);
  forkPivot.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.82, 10), frameDarkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.135, -0.06);
  bar.castShadow = true;
  forkPivot.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.135, 10), frameMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.365, 0.135, -0.06);
    forkPivot.add(grip);

    // Brake lever blade
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.02), metalMat);
    lever.position.set(side * 0.25, 0.125, -0.105);
    lever.rotation.y = side * -0.25;
    forkPivot.add(lever);
  }

  // Hydroformed full-suspension frame triangle + head tube + gusset
  bodyPivot.add(makeStaticTube([0, 0.81, -0.48], [0, 0.96, -0.42], 0.036, frameDarkMat)); // head tube
  bodyPivot.add(makeStaticTube([0, BB_Y, BB_Z], [0, 0.84, -0.44], 0.04, frameMat)); // thick down tube
  bodyPivot.add(makeStaticTube([0, BB_Y - 0.02, BB_Z - 0.02], [0, 0.66, -0.27], 0.032, frameDarkMat)); // rock guard
  bodyPivot.add(makeStaticTube([0, 0.81, 0.18], [0, 0.92, -0.42], 0.03, frameMat)); // top tube
  bodyPivot.add(makeStaticTube([0, BB_Y, BB_Z], [0, 0.9, 0.22], 0.029, frameMat)); // seat tube
  bodyPivot.add(makeStaticTube([0, 0.9, 0.22], [0, 1.02, 0.26], 0.021, frameDarkMat)); // dropper seatpost

  // Bottom bracket shell
  const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.12, 12), frameDarkMat);
  bbShell.rotation.z = Math.PI / 2;
  bbShell.position.set(0, BB_Y, BB_Z);
  bodyPivot.add(bbShell);

  // Visible coil-over rear shock absorber (damper + orange coil spring rings!)
  const shockRod = makeStaticTube([0, 0.56, 0.02], [0, 0.78, -0.14], 0.018, kashimaGoldMat);
  bodyPivot.add(shockRod);
  const coilGeo = new THREE.TorusGeometry(0.034, 0.008, 6, 12);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const ring = new THREE.Mesh(coilGeo, frameMat);
    ring.position.set(0, 0.58 + t * 0.15, 0.005 - t * 0.11);
    ring.rotation.x = Math.PI / 2 + 0.62;
    bodyPivot.add(ring);
  }
  // Rocker linkage
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.16), metalMat);
  rocker.position.set(0, 0.74, 0.14);
  rocker.rotation.x = 0.28;
  bodyPivot.add(rocker);

  // Rear swingarm (chainstays & seatstays)
  for (const side of [-1, 1]) {
    bodyPivot.add(makeStaticTube([side * 0.06, BB_Y, BB_Z], [side * 0.075, 0.39, 0.58], 0.02, frameMat));
    bodyPivot.add(makeStaticTube([side * 0.052, 0.75, 0.19], [side * 0.075, 0.39, 0.58], 0.018, frameDarkMat));
  }

  // Visible chain & rear derailleur
  bodyPivot.add(makeStaticTube([0.074, BB_Y + 0.08, BB_Z], [0.074, 0.45, 0.58], 0.006, chainMat));
  bodyPivot.add(makeStaticTube([0.074, BB_Y - 0.075, BB_Z], [0.074, 0.31, 0.58], 0.006, chainMat));
  const derailleur = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.065), frameDarkMat);
  derailleur.position.set(0.078, 0.29, 0.59);
  bodyPivot.add(derailleur);

  // Sculpted Enduro Saddle
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.29), tireMat);
  saddle.position.set(0, 1.035, 0.27);
  saddle.rotation.x = -0.06;
  bodyPivot.add(saddle);

  // --- ANIMATED CRANKSET & PEDALS ---
  const crankPivot = new THREE.Group();
  crankPivot.position.set(0, BB_Y, BB_Z);
  bodyPivot.add(crankPivot);

  // Anodized chainring + teeth disc
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.01, 16), frameDarkMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.072;
  crankPivot.add(chainring);

  const ringSpider = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 5), kashimaGoldMat);
  ringSpider.rotation.z = Math.PI / 2;
  ringSpider.position.x = 0.074;
  crankPivot.add(ringSpider);

  const makePedal = (side: -1 | 1) => {
    const pg = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.11), metalMat);
    plate.castShadow = true;
    pg.add(plate);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.01, 0.02), frameMat);
    edge.position.z = -0.046;
    pg.add(edge);
    pg.position.set(side * 0.145, 0, side > 0 ? -CRANK_LENGTH : CRANK_LENGTH);
    return pg;
  };

  // Left crank arm (+Z direction when crankPivot.rotation.x === 0)
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, CRANK_LENGTH + 0.03), frameDarkMat);
  leftArm.position.set(-0.088, 0, CRANK_LENGTH * 0.5);
  crankPivot.add(leftArm);
  const leftPedal = makePedal(-1);
  crankPivot.add(leftPedal);

  // Right crank arm (-Z direction, 180° opposed)
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, CRANK_LENGTH + 0.03), frameDarkMat);
  rightArm.position.set(0.088, 0, -CRANK_LENGTH * 0.5);
  crankPivot.add(rightArm);
  const rightPedal = makePedal(1);
  crankPivot.add(rightPedal);

  // --- ARTICULATED RIDER ---
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.07, 0.22);
  bodyPivot.add(pelvis);

  const hipBlock = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), pantsMat);
  hipBlock.scale.set(1.18, 0.72, 0.92);
  hipBlock.position.set(0, -0.01, 0.01);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  // Helper to build one IK-driven leg (thigh, knee pad, shin, cycling shoe)
  const makeLeg = (side: -1 | 1): LimbRig => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.054, 1, 10), pantsMat);
    thigh.castShadow = true;
    bodyPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), padMat);
    knee.castShadow = true;
    bodyPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.041, 1, 10), pantsMat);
    shin.castShadow = true;
    bodyPivot.add(shin);

    const shoe = new THREE.Group();
    const upperShoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.22), shoeMat);
    upperShoe.position.set(0, 0.042, -0.02);
    upperShoe.castShadow = true;
    shoe.add(upperShoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.022, 0.23), jerseyAccentMat);
    sole.position.set(0, 0.011, -0.02);
    shoe.add(sole);
    bodyPivot.add(shoe);

    return { thigh, knee, shin, shoe, hipOffsetX: side * 0.135, side };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Torso group pivoted at waist (leans forward toward bars & bobs with pedaling!)
  const riderTorso = new THREE.Group();
  riderTorso.position.set(0, 0.02, -0.01);
  pelvis.add(riderTorso);

  // Lower waist connector bridging cycling shorts and leaned jacket torso
  const waistBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.2, 10), jerseyMat);
  waistBridge.scale.set(1.12, 1, 0.85);
  waistBridge.position.set(0, 0.06, -0.04);
  waistBridge.rotation.x = 0.42;
  waistBridge.castShadow = true;
  riderTorso.add(waistBridge);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.5, 0.23), jerseyMat);
  chest.position.set(0, 0.23, -0.14);
  chest.rotation.x = 0.62;
  chest.castShadow = true;
  riderTorso.add(chest);

  // Shoulders rounded silhouette
  for (const side of [-0.21, 0.21]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), jerseyMat);
    sh.position.set(side, 0.36, -0.26);
    sh.castShadow = true;
    riderTorso.add(sh);
  }

  // Hydration pack with shoulder straps & orange racing stripe
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.34, 0.14), packMat);
  pack.position.set(0, 0.3, 0.01);
  pack.rotation.x = 0.62;
  pack.castShadow = true;
  riderTorso.add(pack);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.152), frameMat);
  stripe.position.set(0, 0.28, 0.02);
  stripe.rotation.x = 0.62;
  riderTorso.add(stripe);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.03), frameDarkMat);
  buckle.position.set(0, 0.36, 0.09);
  buckle.rotation.x = 0.62;
  riderTorso.add(buckle);

  // Articulated arm pivots reaching to handlebar grips (animate wide for No-hander!)
  const makeArmPivot = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.35, -0.27);
    const elbowRel: [number, number, number] = [side * 0.09, -0.19, -0.18];
    const gripRel: [number, number, number] = [side * 0.145, -0.37, -0.41];

    pivot.add(makeStaticTube([0, 0, 0], elbowRel, 0.052, jerseyMat));
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), padMat);
    elbow.position.set(...elbowRel);
    pivot.add(elbow);
    pivot.add(makeStaticTube(elbowRel, gripRel, 0.042, jerseyMat));

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.06, 0.085), gloveMat);
    glove.position.set(...gripRel);
    pivot.add(glove);
    riderTorso.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArmPivot(-1);
  const rightArmPivot = makeArmPivot(1);

  // Removable / switchable frame decal graphics
  const decalStripe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.42), jerseyAccentMat);
  decalStripe.position.set(0, 0.66, -0.23);
  decalStripe.rotation.x = 0.78;
  bodyPivot.add(decalStripe);

  const decalChevron = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.09, 0.12), kashimaGoldMat);
  decalChevron.position.set(0, 0.87, -0.12);
  decalChevron.rotation.x = -0.18;
  bodyPivot.add(decalChevron);

  // Aerodynamic Full-Face Downhill Helmet + MX Goggles + Visor Peak
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, -0.37);
  riderTorso.add(headGroup);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), helmetMat);
  shell.scale.set(0.92, 0.96, 1.18);
  shell.castShadow = true;
  headGroup.add(shell);

  // Orange top aero stripe on helmet
  const aeroStripe = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.28), frameMat);
  aeroStripe.position.set(0, 0.145, -0.02);
  aeroStripe.rotation.x = 0.08;
  headGroup.add(aeroStripe);

  // Chin guard bar
  const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.11, 0.145), frameMat);
  chinGuard.position.set(0, -0.08, -0.125);
  chinGuard.rotation.x = 0.15;
  headGroup.add(chinGuard);

  // Reflective MX goggles + strap
  const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.095, 0.05), frameDarkMat);
  goggleFrame.position.set(0, 0.015, -0.16);
  headGroup.add(goggleFrame);

  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.068, 0.024), goggleLensMat);
  lens.position.set(0, 0.015, -0.18);
  headGroup.add(lens);

  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.022, 6, 18), frameMat);
  strap.rotation.x = Math.PI / 2;
  strap.scale.set(0.97, 1.18, 1);
  strap.position.set(0, 0.02, -0.01);
  headGroup.add(strap);

  // Angled motocross visor peak
  const peak = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.022, 0.16), helmetMat);
  peak.position.set(0, 0.115, -0.145);
  peak.rotation.x = 0.2;
  headGroup.add(peak);

  // Soft radial contact shadow disc grounded beneath the bike
  const shadowGeo = new THREE.PlaneGeometry(2.1, 2.9);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.shadowDisc,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  const rig: BikeRig = {
    root,
    bodyPivot,
    frontWheel,
    rearWheel,
    forkPivot,
    crankPivot,
    leftPedal,
    rightPedal,
    pelvis,
    riderTorso,
    leftLeg,
    rightLeg,
    shadowMesh,
    frameMat,
    rimMat,
    helmetMat,
    jerseyMat,
    goggleLensMat,
    leftArmPivot,
    rightArmPivot,
    decalStripe,
    decalChevron,
    riderHead: headGroup,
    bodyBaseY: 0,
  };

  // Initialize exact leg IK pose immediately so title screen looks razor sharp
  updateBikeRigPose(rig, 0.25, false, 0, false, 0.016, 0.08, 0.12, 0.14);
  return rig;
}

export function applyBikeCustomization(rig: BikeRig, custom: BikeCustomization): void {
  rig.frameMat.color.set(custom.frameColor);
  rig.rimMat.color.set(custom.rimColor);
  rig.helmetMat.color.set(custom.helmetColor);
  if (custom.jerseyColor) rig.jerseyMat.color.set(custom.jerseyColor);
  if (custom.goggleColor) rig.goggleLensMat.color.set(custom.goggleColor);
  const decal = custom.decalStyle ?? 'race';
  rig.decalStripe.visible = decal === 'race' || decal === 'alpine';
  rig.decalChevron.visible = decal === 'crest' || decal === 'alpine';
}

export function createGhostRiderMesh(): THREE.Group {
  const g = new THREE.Group();
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x8be4e2,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const ghostFrameMat = new THREE.MeshBasicMaterial({
    color: 0xf6f1e7,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  // Two simplified glowing wheels
  for (const wz of [-0.62, 0.58]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 16), ghostMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.38, wz);
    g.add(wheel);
  }
  // Frame & fork silhouette
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.05), ghostFrameMat);
  frame.position.set(0, 0.68, -0.02);
  g.add(frame);
  // Rider torso & helmet silhouette
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.24), ghostMat);
  torso.position.set(0, 1.24, 0.04);
  torso.rotation.x = 0.58;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), ghostFrameMat);
  head.position.set(0, 1.56, -0.18);
  g.add(head);

  return g;
}

export function createBonusGateMesh(def: BonusGateDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = -def.yaw;

  const isRadar = def.kind === 'radar';
  const poleColor = isRadar ? 0xe6b34b : 0x3fa35c;
  const poleMat = new THREE.MeshStandardMaterial({
    color: poleColor,
    roughness: 0.42,
    metalness: 0.2,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x262f2b, roughness: 0.8 });

  const span = def.halfWidth * 2;
  const h = isRadar ? 4.2 : 2.9;

  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, h, 7), poleMat);
    pole.position.set(side * span * 0.5, h * 0.5, 0);
    pole.castShadow = true;
    group.add(pole);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 6), baseMat);
    base.position.set(side * span * 0.5, 0.1, 0);
    group.add(base);
  }

  if (isRadar) {
    // Overhead golden speed-trap crossbar with LED strip feel
    const bar = new THREE.Mesh(new THREE.BoxGeometry(span + 0.35, 0.32, 0.2), poleMat);
    bar.position.y = h - 0.18;
    group.add(bar);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x16201c,
      emissive: 0xe6b34b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.56, 0.24), panelMat);
    sign.position.y = h - 0.18;
    group.add(sign);
  } else {
    // Floating translucent emerald slalom pennant ribbon
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0x52c77c,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.2, 0.42), ribbonMat);
    ribbon.position.y = h - 0.45;
    group.add(ribbon);
  }

  return group;
}

export function createForkSignMesh(def: ForkDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.startZ);
  group.rotation.y = -def.yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.9 });
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18231E';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#E8632B';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 182);

  const leftIsRisk = def.riskSide < 0;
  ctx.font = 'bold 34px sans-serif';
  ctx.textBaseline = 'middle';

  // Left arrow + label
  ctx.fillStyle = leftIsRisk ? '#E8632B' : '#52C77C';
  ctx.textAlign = 'left';
  ctx.fillText(`◄  ${leftIsRisk ? def.riskLabel.toUpperCase() : def.safeLabel.toUpperCase()}`, 26, 62);

  // Right arrow + label
  ctx.fillStyle = leftIsRisk ? '#52C77C' : '#E8632B';
  ctx.textAlign = 'right';
  ctx.fillText(`${leftIsRisk ? def.safeLabel.toUpperCase() : def.riskLabel.toUpperCase()}  ►`, 486, 130);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 });

  for (const sx of [-1.2, 1.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.7, 6), postMat);
    post.position.set(sx, 1.35, 0);
    post.castShadow = true;
    group.add(post);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.28, 0.1), boardMat);
  board.position.y = 2.45;
  board.castShadow = true;
  group.add(board);

  return group;
}

export function createPuddleMesh(def: PuddleDef): THREE.Mesh {
  const geo = new THREE.CircleGeometry(1, 14);
  geo.rotateX(-Math.PI / 2);
  geo.scale(def.radiusX, 1, def.radiusZ);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x3b5868,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(def.x, def.y, def.z);
  mesh.rotation.y = -def.yaw;
  return mesh;
}

function solveLegIK(
  leg: LimbRig,
  hipY: number,
  hipZ: number,
  pedalX: number,
  pedalY: number,
  pedalZ: number,
): void {
  const hipX = leg.hipOffsetX;
  const footY = pedalY + 0.02;
  const footZ = pedalZ;

  // Law of cosines in sagittal YZ plane
  const dy = footY - hipY;
  const dz = footZ - hipZ;
  const maxReach = THIGH_LEN + SHIN_LEN - 0.025;
  const minReach = 0.28;
  const dist = Math.max(minReach, Math.min(maxReach, Math.hypot(dy, dz)));

  const baseAngle = Math.atan2(dy, dz); // angle from +Z toward +Y
  const cosHip = (THIGH_LEN * THIGH_LEN + dist * dist - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * dist);
  const clampedCos = Math.max(-1, Math.min(1, cosHip));
  const hipFlex = Math.acos(clampedCos);

  // Subtract hipFlex so the knee bends forward (-Z, toward handlebars), never backward (+Z)
  const kneeAngle = baseAngle - hipFlex;
  const kneeY = hipY + Math.sin(kneeAngle) * THIGH_LEN;
  const kneeZ = hipZ + Math.cos(kneeAngle) * THIGH_LEN;
  const kneeX = hipX * 1.1;

  orientTube(leg.thigh, hipX, hipY, hipZ, kneeX, kneeY, kneeZ);
  leg.knee.position.set(kneeX, kneeY, kneeZ);
  orientTube(leg.shin, kneeX, kneeY, kneeZ, pedalX, footY + 0.02, footZ);
  leg.shoe.position.set(pedalX, pedalY, pedalZ);
}

export function updateBikeRigPose(
  rig: BikeRig,
  pedalPhase: number,
  pedaling: boolean,
  wheelAngle: number,
  sprinting: boolean,
  dt: number,
  targetTorsoTuck: number,
  suspFront = 0.12,
  suspRear = 0.14,
  steerAngle = 0,
  whipAngle = 0,
  tabletopAngle = 0,
  manualActive = false,
  airborne = false,
  noHanderActive = false,
  tailwhipAngle = 0,
): void {
  rig.frontWheel.rotation.x = -wheelAngle;
  rig.rearWheel.rotation.x = -wheelAngle;

  // Live visual suspension travel on chassis height (subtle & grounded!)
  const avgComp = (suspFront + suspRear) * 0.5;
  rig.bodyPivot.position.y = -avgComp * 0.14;
  rig.frontWheel.position.y = -0.51 + suspFront * 0.12;
  rig.rearWheel.position.y = 0.39 + suspRear * 0.11;

  // Spin crankset & counter-rotate pedals so they stay perfectly flat horizontally
  rig.crankPivot.rotation.x = pedalPhase;
  rig.leftPedal.rotation.x = -pedalPhase;
  rig.rightPedal.rotation.x = -pedalPhase;

  const s = Math.sin(pedalPhase);
  const c = Math.cos(pedalPhase);

  const leftPedalY = BB_Y - CRANK_LENGTH * s;
  const leftPedalZ = BB_Z + CRANK_LENGTH * c;

  const rightPedalY = BB_Y + CRANK_LENGTH * s;
  const rightPedalZ = BB_Z - CRANK_LENGTH * c;

  const bobAmp = pedaling ? (sprinting ? 0.055 : 0.036) : 0;
  const swayAmp = pedaling ? (sprinting ? 0.045 : 0.024) : 0;
  const crouchDrop = targetTorsoTuck > 0.28 ? 0.085 : 0;
  const landingDrop = Math.max(0, avgComp - 0.32) * 0.16;
  const manualShiftZ = manualActive ? 0.14 : airborne ? 0.04 : 0;
  const cornerLeanX = -steerAngle * 0.22;
  const tailwhipLift = Math.sin(tailwhipAngle * 0.5) * 0.34;

  const hipY = 1.04 + Math.abs(s) * bobAmp - (sprinting ? 0.05 : crouchDrop) - landingDrop + tailwhipLift;
  const hipZ = 0.21 + (sprinting ? -0.04 : crouchDrop * 0.4) + manualShiftZ;
  rig.pelvis.position.set(s * swayAmp + cornerLeanX * 0.45, hipY, hipZ);
  rig.pelvis.rotation.z =
    (pedaling ? -s * (sprinting ? 0.09 : 0.045) : 0) +
    cornerLeanX * 0.55 -
    tabletopAngle * 0.25;

  const effTuck = noHanderActive ? -0.28 : manualActive ? -0.22 : targetTorsoTuck + landingDrop * 0.7;
  const alpha = 1 - Math.exp(-10 * dt);
  rig.riderTorso.rotation.x += (effTuck - rig.riderTorso.rotation.x) * alpha;
  const targetTorsoZ =
    (pedaling ? s * (sprinting ? 0.08 : 0.04) : 0) +
    cornerLeanX * 0.85 -
    tabletopAngle * 0.38;
  rig.riderTorso.rotation.z += (targetTorsoZ - rig.riderTorso.rotation.z) * alpha;
  const targetTorsoY = whipAngle * 0.48 - steerAngle * 0.16 - tailwhipAngle * 0.2;
  rig.riderTorso.rotation.y += (targetTorsoY - rig.riderTorso.rotation.y) * alpha;

  // No-hander arm animation (arms spread wide and lift off bars!)
  const armTargetZ = noHanderActive ? 1.15 : 0;
  const armTargetX = noHanderActive ? 0.42 : 0;
  rig.leftArmPivot.rotation.z += (-armTargetZ - rig.leftArmPivot.rotation.z) * alpha;
  rig.rightArmPivot.rotation.z += (armTargetZ - rig.rightArmPivot.rotation.z) * alpha;
  rig.leftArmPivot.rotation.x += (armTargetX - rig.leftArmPivot.rotation.x) * alpha;
  rig.rightArmPivot.rotation.x += (armTargetX - rig.rightArmPivot.rotation.x) * alpha;

  solveLegIK(rig.leftLeg, hipY - 0.02, hipZ, -0.145, leftPedalY + 0.01, leftPedalZ);
  solveLegIK(rig.rightLeg, hipY - 0.02, hipZ, 0.145, rightPedalY + 0.01, rightPedalZ);
}

export function createSpectatorMesh(
  x: number,
  y: number,
  z: number,
  yaw: number,
  jacketHex: number,
  phase = 0,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y - 0.35, z); // Buried base so feet never float on slope
  group.rotation.y = yaw;

  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6be9a, roughness: 0.65 });
  const beanieMat = new THREE.MeshStandardMaterial({ color: phase > 3 ? 0xe8632b : 0xf6f1e7, roughness: 0.85 });

  // Grounded legs/boots
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.24), pantsMat);
  legs.position.y = 0.58;
  group.add(legs);

  // Alpine parka torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.64, 0.28), jacketMat);
  torso.position.y = 1.44;
  torso.castShadow = true;
  group.add(torso);

  // Head & beanie
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), skinMat);
  head.position.y = 1.94;
  group.add(head);
  const beanie = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.22, 7), beanieMat);
  beanie.position.y = 2.08;
  group.add(beanie);

  // Waving cheering arm pivot
  const armPivot = new THREE.Group();
  armPivot.position.set(0.28, 1.66, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), jacketMat);
  arm.position.y = 0.24;
  armPivot.add(arm);
  group.add(armPivot);

  group.userData.armPivot = armPivot;
  group.userData.baseY = y - 0.35;
  group.userData.phase = phase;
  return group;
}

export interface RadarBoardHandle {
  group: THREE.Group;
  gateId: number;
  updateSpeed: (kmh: number) => void;
}

export function createRadarBoardMesh(
  gateId: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
): RadarBoardHandle {
  const group = new THREE.Group();
  group.position.set(x, y - 0.45, z);
  group.rotation.y = -yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: 0.55, metalness: 0.65 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), postMat);
  post.position.y = 1.8;
  post.castShadow = true;
  group.add(post);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const paint = (text: string, color: string) => {
    ctx.fillStyle = '#141B19';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#E6B34B';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 152);
    ctx.fillStyle = '#CFC5B4';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RADAR', 128, 38);
    ctx.fillStyle = color;
    ctx.font = 'bold 64px monospace';
    ctx.fillText(text, 128, 108);
    ctx.fillStyle = '#CFC5B4';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('KM/H', 128, 140);
    tex.needsUpdate = true;
  };
  paint('--', '#E6B34B');

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.2, 0.14),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x111111 }),
  );
  board.position.y = 3.2;
  board.castShadow = true;
  group.add(board);

  return {
    group,
    gateId,
    updateSpeed: (kmh: number) => {
      paint(String(kmh), kmh >= 85 ? '#FF9D7A' : '#7ED99D');
    },
  };
}

export function createSummitChalet(
  x: number,
  y: number,
  z: number,
  yaw: number,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6c6d68, roughness: 0.94, flatShading: true });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.06,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2f2622, roughness: 0.92, flatShading: true });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffa63a,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe8632b, roughness: 0.55 });

  // Deep stone foundation plinth buried solidly into steep alpine slopes
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.0, 9.2, 6.6), stoneMat);
  base.position.y = -3.55;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // Main timber cabin body
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.3, 5.2), timberMat);
  body.position.y = 2.65;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Overhanging pitched alpine shingle roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-4.4, 0);
  roofShape.lineTo(4.4, 0);
  roofShape.lineTo(0, 2.35);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 6.4, bevelEnabled: false });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 5.25;
  roof.castShadow = true;
  group.add(roof);

  // Stone chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 0.95), stoneMat);
  chimney.position.set(2.1, 5.5, -1.1);
  chimney.castShadow = true;
  group.add(chimney);

  // Wooden front porch deck, timber stilts, guardrail & roof posts
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.24, 2.1), timberMat);
  deck.position.set(0, 1.02, 3.55);
  deck.receiveShadow = true;
  group.add(deck);
  for (const sx of [-3.4, -1.5, 1.5, 3.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.22), timberMat);
    post.position.set(sx, 2.47, 4.35);
    group.add(post);
    // Extra-deep stone foundation stilts buried firmly into steep hillside
    const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 9.4, 0.32), stoneMat);
    stilt.position.set(sx, -3.7, 4.35);
    group.add(stilt);
  }
  // Porch side railings
  for (const railSide of [-1, 1]) {
    const rLeft = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.14), timberMat);
    rLeft.position.set(railSide * 2.45, 1.9, 4.35);
    group.add(rLeft);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.1, 0.16), roofMat);
  door.position.set(0, 2.05, 2.62);
  group.add(door);

  // Glowing alpine windows with cream frames
  for (const wx of [-2.05, 2.05]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 0.18), trimMat);
    frame.position.set(wx, 2.95, 2.62);
    group.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.88, 0.2), windowMat);
    pane.position.set(wx, 2.95, 2.63);
    group.add(pane);
  }

  // Side orange trailhead pennant flag mounted on the front-left porch corner
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.4, 6), trimMat);
  flagPole.position.set(-3.55, 3.22, 4.35);
  group.add(flagPole);
  const flagCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.65), accentMat);
  flagCloth.position.set(-4.23, 4.92, 4.35);
  flagCloth.material.side = THREE.DoubleSide;
  group.add(flagCloth);

  return group;
}

let cachedChevronLeftTex: THREE.CanvasTexture | null = null;
let cachedChevronRightTex: THREE.CanvasTexture | null = null;

function getChevronTexture(turnDir: -1 | 1): THREE.CanvasTexture {
  if (turnDir < 0 && cachedChevronLeftTex) return cachedChevronLeftTex;
  if (turnDir > 0 && cachedChevronRightTex) return cachedChevronRightTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#E8632B';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#18231E';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 118);

  // Bold white alpine chevron arrow
  ctx.fillStyle = '#F6F1E7';
  const dir = turnDir > 0 ? 1 : -1;
  for (const offset of [-58, 22]) {
    ctx.beginPath();
    const cx = 128 + offset * dir;
    ctx.moveTo(cx - 28 * dir, 22);
    ctx.lineTo(cx + 2 * dir, 22);
    ctx.lineTo(cx + 38 * dir, 64);
    ctx.lineTo(cx + 2 * dir, 106);
    ctx.lineTo(cx - 28 * dir, 106);
    ctx.lineTo(cx + 8 * dir, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (turnDir < 0) cachedChevronLeftTex = tex;
  else cachedChevronRightTex = tex;
  return tex;
}

export function createChevronSignMesh(def: ChevronSignDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = -def.yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c432e, roughness: 0.9 });
  const boardMat = new THREE.MeshStandardMaterial({
    map: getChevronTexture(def.turnDir),
    roughness: 0.55,
  });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), postMat);
  post.position.y = 1.0;
  post.castShadow = true;
  group.add(post);

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.78, 0.08), boardMat);
  board.position.y = 1.85;
  board.castShadow = true;
  group.add(board);

  return group;
}

export function createRampMesh(def: RampDef, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = -def.yaw;

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.05,
    roughness: 0.86,
    metalness: 0.02,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.5,
    metalness: 0.08,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1d,
    roughness: 0.92,
  });

  const shape = new THREE.Shape();
  shape.moveTo(-def.length / 2, 0);
  shape.lineTo(def.length / 2, 0);
  shape.lineTo(def.length / 2, def.height);
  shape.quadraticCurveTo(0, def.height * 0.28, -def.length / 2, 0);

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: def.width,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 10,
  });
  extrudeGeo.center();
  extrudeGeo.rotateY(Math.PI / 2);

  const rampMesh = new THREE.Mesh(extrudeGeo, woodMat);
  rampMesh.position.y = def.height * 0.5;
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // Side timber gusset struts + orange launch guide rails
  const railGeo = new THREE.BoxGeometry(0.15, 0.15, def.length * 0.98);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(side * (def.width * 0.49), def.height * 0.5, 0);
    rail.rotation.x = Math.atan2(def.height, def.length) * 0.92;
    group.add(rail);

    const lipPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, def.height * 1.15, 0.18), darkWoodMat);
    lipPost.position.set(side * (def.width * 0.46), def.height * 0.55, -def.length * 0.45);
    group.add(lipPost);
  }

  // Painted orange chevron edge lip right at takeoff
  const lipStrip = new THREE.Mesh(new THREE.BoxGeometry(def.width + 0.08, 0.12, 0.22), railMat);
  lipStrip.position.set(0, def.height + 0.02, -def.length * 0.46);
  group.add(lipStrip);

  return group;
}

export function createCheckpointArch(def: CheckpointDef, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = -def.yaw;

  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    roughness: 0.88,
    metalness: 0.02,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.checkpointBanner,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const braceMat = new THREE.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 0.92 });

  const postH = 4.8;
  const span = def.halfWidth * 1.9;
  const postGeo = new THREE.CylinderGeometry(0.19, 0.26, postH, 8);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, timberMat);
    post.position.set(side * span * 0.5, postH * 0.5 - 0.1, 0);
    post.castShadow = true;
    group.add(post);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.75), braceMat);
    base.position.set(side * span * 0.5, 0.18, 0);
    group.add(base);

    // Diagonal alpine knee brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), braceMat);
    brace.position.set(side * (span * 0.5 - 0.45), postH - 0.55, 0);
    brace.rotation.z = side * 0.75;
    group.add(brace);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.0, 0.28, 0.28), timberMat);
  beam.position.y = postH - 0.12;
  beam.castShadow = true;
  group.add(beam);

  const banner = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.5, 1.0), bannerMat);
  banner.position.y = postH - 0.78;
  group.add(banner);

  return group;
}

export function createFinishArch(
  x: number,
  y: number,
  z: number,
  yaw: number,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = -yaw;

  const timberMat = new THREE.MeshStandardMaterial({ map: textures.woodAlbedo, roughness: 0.86 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b2c23, roughness: 0.9 });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.finishBanner,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e7,
    roughness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const span = 12.6;
  const h = 5.8;

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, h, 8), timberMat);
    post.position.set(side * span * 0.5, h * 0.5, 0);
    post.castShadow = true;
    group.add(post);

    const hut = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 4.4), timberMat);
    hut.position.set(side * (span * 0.5 + 2.6), 1.4, 0);
    hut.castShadow = true;
    hut.receiveShadow = true;
    group.add(hut);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.8, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(side * (span * 0.5 + 2.6), 3.65, 0);
    roof.castShadow = true;
    group.add(roof);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 0.42, 0.42), timberMat);
  beam.position.y = h - 0.1;
  beam.castShadow = true;
  group.add(beam);

  const banner = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.8, 1.75), bannerMat);
  banner.position.y = h - 1.15;
  group.add(banner);

  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.6, 1.1), lineMat);
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.y = 0.04;
  group.add(stripe);

  return group;
}

export function createFlagMeshes(flags: TrailFlagDef[]): THREE.Group {
  const group = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.85, 5);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.9 });
  const clothGeo = new THREE.PlaneGeometry(0.82, 0.46);
  clothGeo.translate(0.41, 0, 0);

  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e7,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });

  flags.forEach((f) => {
    const fg = new THREE.Group();
    fg.position.set(f.x, f.y, f.z);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.9;
    fg.add(pole);

    const cloth = new THREE.Mesh(clothGeo, f.colorIndex === 0 ? orangeMat : creamMat);
    cloth.position.y = 1.56;
    cloth.rotation.y = f.side > 0 ? 0.35 : Math.PI - 0.35;
    fg.add(cloth);
    group.add(fg);
  });

  return group;
}

export function createDisplacedBoulderGeometry(seed = 1): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      0.86 +
      0.16 * Math.sin(x * 3.1 + seed) +
      0.12 * Math.cos(y * 2.7 - seed * 0.5) +
      0.1 * Math.sin(z * 3.5 + seed * 1.2);
    pos.setXYZ(i, x * n, Math.max(-0.55, y * n * 0.82), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createMountainSkyDome(
  zenithHex: string,
  midHex: string,
  horizonHex: string,
  overcast = false,
): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(900, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(zenithHex) },
      midColor: { value: new THREE.Color(midHex) },
      bottomColor: { value: new THREE.Color(horizonHex) },
      sunDir: { value: new THREE.Vector3(0.42, 0.24, -0.88).normalize() },
      sunStrength: { value: overcast ? 0.08 : 1.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform float sunStrength;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.36, h));
        col = mix(col, topColor, smoothstep(0.24, 0.90, h));
        float sunDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 16.0) * 0.28 * sunStrength;
        col += vec3(1.0, 0.96, 0.85) * pow(sunDot, 180.0) * 0.55 * sunStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Authentic red/white & blue/white DH course tape strung between wooden stakes along the trail. */
export function createCourseTapeRibbon(
  pointsLeft: THREE.Vector3[],
  pointsRight: THREE.Vector3[],
  tapeTextureRed: THREE.CanvasTexture,
  tapeTextureBlue: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  const buildSide = (pts: THREE.Vector3[], tex: THREE.CanvasTexture) => {
    if (pts.length < 2) return;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92 });
    const stakeGeo = new THREE.CylinderGeometry(0.04, 0.052, 1.32, 5);
    const h = 0.072;
    let dist = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) dist += p.distanceTo(pts[i - 1]);
      // Ribbon top/bottom verts
      positions.push(p.x, p.y + 0.88 + h, p.z);
      positions.push(p.x, p.y + 0.88 - h, p.z);
      const u = dist * 0.42;
      uvs.push(u, 1, u, 0);

      if (i > 0) {
        const b = (i - 1) * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }

      const stake = new THREE.Mesh(stakeGeo, stakeMat);
      stake.position.set(p.x, p.y + 0.42, p.z);
      group.add(stake);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(geo, mat));
  };

  buildSide(pointsLeft, tapeTextureRed);
  buildSide(pointsRight, tapeTextureBlue);
  return group;
}

export function createCourseTapeTexture(colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f2ec';
  ctx.fillRect(0, 0, 128, 16);
  ctx.fillStyle = colorHex;
  for (let x = -16; x < 144; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 16, 16);
    ctx.lineTo(x + 26, 0);
    ctx.lineTo(x + 10, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Low-poly stylized alpine deer for living mountain forest edges. */
export function createDeerMesh(phase = 0): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x8b623c, roughness: 0.88 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xcab08a, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 1.05), coatMat);
  body.position.set(0, 0.96, 0);
  body.castShadow = true;
  g.add(body);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.84), bellyMat);
  belly.position.set(0, 0.74, 0);
  g.add(belly);

  for (const [lx, lz] of [[-0.15, 0.36], [0.15, 0.36], [-0.15, -0.36], [0.15, -0.36]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.76, 0.09), coatMat);
    leg.position.set(lx, 0.38, lz);
    g.add(leg);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.15, 0.44);
  headPivot.name = 'deerHead';
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.22), coatMat);
  neck.position.set(0, 0.18, 0.1);
  neck.rotation.x = 0.35;
  headPivot.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.19, 0.34), coatMat);
  head.position.set(0, 0.38, 0.26);
  headPivot.add(head);
  for (const sx of [-0.08, 0.08]) {
    const antler = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.03), darkMat);
    antler.position.set(sx, 0.56, 0.18);
    antler.rotation.z = sx > 0 ? -0.35 : 0.35;
    headPivot.add(antler);
  }
  g.add(headPivot);
  g.userData.phase = phase;
  return g;
}

/** Mountain creek crossing the trail with animated shimmer. */
export function createStreamRibbon(
  x: number,
  y: number,
  z: number,
  width: number,
  yaw: number,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, 4.2, 4, 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3b8fb8,
    roughness: 0.14,
    metalness: 0.32,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = yaw;
  mesh.position.set(x, y + 0.06, z);
  return mesh;
}

