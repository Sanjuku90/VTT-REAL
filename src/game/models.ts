import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { getRiverChannelFactor, getTerrainHeight, getTrackCenterX, getTrackElevation, smoothstep } from './tracks';
import type {
  BikeCustomization,
  BonusGateDef,
  BridgeDef,
  CheckpointDef,
  ChevronSignDef,
  ForkDef,
  PuddleDef,
  RampDef,
  RiderId,
  RiverDef,
  SkinnyDef,
  SurfaceZoneDef,
  TrackId,
  TrailFlagDef,
  WarningSignDef,
  WaterfallDef,
} from './types';

export interface LimbRig {
  thigh: THREE.Mesh;
  knee: THREE.Mesh;
  shin: THREE.Mesh;
  shoe: THREE.Group;
  hipOffsetX: number;
  side: -1 | 1;
}

export interface ArmIKRig {
  upper: THREE.Mesh;
  elbow: THREE.Mesh;
  forearm: THREE.Mesh;
  glove: THREE.Group;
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
  leftGripMarker: THREE.Object3D;
  rightGripMarker: THREE.Object3D;
  pelvis: THREE.Group;
  riderTorso: THREE.Group;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
  leftArmIK: ArmIKRig;
  rightArmIK: ArmIKRig;
  shadowMesh: THREE.Mesh;
  frameMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshPhysicalMaterial;
  jerseyMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  goggleLensMat: THREE.MeshPhysicalMaterial;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  decalStripe: THREE.Mesh;
  decalChevron: THREE.Mesh;
  riderHead: THREE.Group;
  headlampBeam: THREE.Mesh;
  riderGroups: Record<RiderId, THREE.Object3D[]>;
  dhForkGroup: THREE.Object3D[];
  scForkGroup: THREE.Object3D[];
  dhNumberPlate: THREE.Object3D;
  coilMesh: THREE.Mesh;
  baseFrameColor: THREE.Color;
  baseJerseyColor: THREE.Color;
  basePantsColor: THREE.Color;
  baseTireColor: THREE.Color;
  bodyBaseY: number;
}

// Bottom bracket center in bodyPivot local space (bike faces -Z)
const BB_Y = 0.37;
const BB_Z = 0.04;
const CRANK_LENGTH = 0.175;
const THIGH_LEN = 0.43;
const SHIN_LEN = 0.42;
const UPPER_ARM_LEN = 0.31;
const FOREARM_LEN = 0.30;
const TIRE_OUTER_RADIUS = 0.39;

// Zero-GC scratch objects for IK updates
const _ikStart = new THREE.Vector3();
const _ikEnd = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikUp = new THREE.Vector3(0, 1, 0);
const _shoulderLocal = new THREE.Vector3();
const _gripLocal = new THREE.Vector3();
const _gripWorld = new THREE.Vector3();
const _armVec = new THREE.Vector3();
const _armOrtho = new THREE.Vector3();
const _armElbow = new THREE.Vector3();
const _noHandTarget = new THREE.Vector3();
const _mudTintColor = new THREE.Color(0x5c422c);
const _wetTireColor = new THREE.Color(0x2d241b);

function orientLimb(
  mesh: THREE.Mesh,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): void {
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

function makeCurvedTube(
  points: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  tubularSegments = 14,
  radialSegments = 10,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeStraightTube(
  a: [number, number, number],
  b: [number, number, number],
  rA: number,
  rB: number,
  mat: THREE.Material,
  radialSegments = 10,
): THREE.Mesh {
  const vA = new THREE.Vector3(...a);
  const vB = new THREE.Vector3(...b);
  const len = vA.distanceTo(vB);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, len, radialSegments), mat);
  mesh.position.copy(vA).add(vB).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vB.clone().sub(vA).normalize());
  mesh.castShadow = true;
  return mesh;
}

/** Sculpted enduro MTB + articulated athletic rider with full 2-bone leg & arm IK. */
export function createBikeRiderRig(textures: ProceduralTextureSet): BikeRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Calibrated PBR material palette (distinct roughness & metalness contrast)
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8632b,
    roughness: 0.2,
    metalness: 0.62,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });
  const frameDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1b2023,
    roughness: 0.4,
    metalness: 0.68,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x1c2123,
    roughness: 0.3,
    metalness: 0.78,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0x707980,
    roughness: 0.22,
    metalness: 0.92,
    anisotropy: 0.65,
    clearcoat: 0.25,
  });
  const kashimaGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xdca944,
    roughness: 0.14,
    metalness: 0.95,
    anisotropy: 0.8,
    clearcoat: 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17191b,
    roughness: 0.95,
    metalness: 0.02,
  });
  const sidewallMat = new THREE.MeshStandardMaterial({
    color: 0x262523,
    roughness: 0.88,
    metalness: 0.02,
  });
  const rotorMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9d0d6,
    roughness: 0.18,
    metalness: 0.96,
    anisotropy: 0.75,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2a7,
    roughness: 0.3,
    metalness: 0.92,
  });
  const hoseMat = new THREE.MeshStandardMaterial({
    color: 0x111415,
    roughness: 0.62,
    metalness: 0.15,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: 0x1d3b37,
    roughness: 0.82,
    metalness: 0.0,
  });
  const jerseyAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e7,
    roughness: 0.74,
    metalness: 0.0,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x383a36,
    roughness: 0.88,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x23262a,
    roughness: 0.88,
    metalness: 0.0,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x131517,
    roughness: 0.48,
    metalness: 0.18,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x2d3632,
    roughness: 0.84,
    metalness: 0.04,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1f2326,
    roughness: 0.78,
    metalness: 0.05,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f1e7,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c4a64,
    roughness: 0.06,
    metalness: 0.94,
    clearcoat: 1.0,
  });

  // Sculpted 29" MTB wheel with rounded tire profile (Lathe), side/center tread knobs,
  // deep-section rim, 16 crossed spokes, hub flanges, slotted brake rotor & cassette
  const tireProfile: THREE.Vector2[] = [];
  const profileSteps = 12;
  for (let i = 0; i <= profileSteps; i++) {
    const a = (i / profileSteps) * Math.PI * 2;
    const r = 0.315 + Math.cos(a) * 0.068;
    const y = Math.sin(a) * 0.056;
    tireProfile.push(new THREE.Vector2(r, y));
  }
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 28);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const centerLugGeo = new THREE.BoxGeometry(0.046, 0.018, 0.036);
  const sideLugGeo = new THREE.BoxGeometry(0.022, 0.022, 0.044);

  const makeWheel = (withCassette: boolean) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(tireLatheGeo, tireMat);
    tire.castShadow = true;
    wg.add(tire);

    // Aggressive center + shoulder knobby tread blocks
    const lugCount = 20;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const cLug = new THREE.Mesh(centerLugGeo, tireMat);
      cLug.position.set(0, cos * 0.382, sin * 0.382);
      cLug.rotation.x = -a;
      wg.add(cLug);

      for (const sx of [-0.038, 0.038]) {
        const sLug = new THREE.Mesh(sideLugGeo, sidewallMat);
        sLug.position.set(sx, cos * 0.372, sin * 0.372);
        sLug.rotation.x = -a;
        sLug.rotation.z = sx > 0 ? -0.35 : 0.35;
        wg.add(sLug);
      }
    }

    // Deep-section rim + painted accent ring
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.254, 0.021, 10, 28), rimMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);

    const rimAccent = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.008, 6, 28), frameMat);
    rimAccent.rotation.y = Math.PI / 2;
    wg.add(rimAccent);

    // Machined hub shell + anodized flanges + end caps
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.148, 14), metalMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    for (const sx of [-0.052, 0.052]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.012, 14), kashimaGoldMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = sx;
      wg.add(flange);
    }

    // 16 crossed tangential spokes
    const spokeGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.50, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spL = new THREE.Mesh(spokeGeo, metalMat);
      spL.position.set(-0.024, 0, 0);
      spL.rotation.x = a;
      spL.rotation.z = 0.07;
      wg.add(spL);

      const spR = new THREE.Mesh(spokeGeo, metalMat);
      spR.position.set(0.024, 0, 0);
      spR.rotation.x = a + Math.PI / 16;
      spR.rotation.z = -0.07;
      wg.add(spR);
    }

    // Slotted floating brake rotor + 6-bolt spider carrier
    const rotorOuter = new THREE.Mesh(new THREE.RingGeometry(0.088, 0.118, 20), rotorMat);
    rotorOuter.material.side = THREE.DoubleSide;
    rotorOuter.rotation.y = Math.PI / 2;
    rotorOuter.position.x = -0.068;
    wg.add(rotorOuter);

    const carrier = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.01, 6), frameDarkMat);
    carrier.rotation.z = Math.PI / 2;
    carrier.position.x = -0.068;
    wg.add(carrier);

    // 7-speed rear cassette stack (right side)
    if (withCassette) {
      const cogRadii = [0.096, 0.082, 0.069, 0.058, 0.048, 0.04];
      cogRadii.forEach((r, idx) => {
        const cog = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, 0.007, 16),
          idx === 0 ? kashimaGoldMat : metalMat,
        );
        cog.rotation.z = Math.PI / 2;
        cog.position.x = 0.052 + idx * 0.01;
        wg.add(cog);
      });
    }
    return wg;
  };

  // Wheels positioned along Z axis (bike faces -Z)
  const rearWheel = makeWheel(true);
  rearWheel.position.set(0, TIRE_OUTER_RADIUS, 0.59);
  bodyPivot.add(rearWheel);

  // Fork & cockpit steering assembly
  const forkPivot = new THREE.Group();
  forkPivot.position.set(0, 0.9, -0.44);
  bodyPivot.add(forkPivot);

  const frontWheel = makeWheel(false);
  frontWheel.position.set(0, TIRE_OUTER_RADIUS - 0.9, -0.2); // world Y = 0.39!
  forkPivot.add(frontWheel);

  // Fork stanchions & lowers (upper extensions swapped cleanly per bike category!)
  const dhForkGroup: THREE.Object3D[] = [];
  const scForkGroup: THREE.Object3D[] = [];
  for (const side of [-0.084, 0.084]) {
    const scStanchion = makeStraightTube([side, -0.08, -0.045], [side, -0.26, -0.11], 0.021, 0.021, kashimaGoldMat, 12);
    forkPivot.add(scStanchion);
    const dhUpperExt = makeStraightTube([side, 0.08, 0.01], [side, -0.08, -0.045], 0.022, 0.022, kashimaGoldMat, 12);
    forkPivot.add(dhUpperExt);
    dhForkGroup.push(dhUpperExt);
    forkPivot.add(makeStraightTube([side, -0.2, -0.088], [side, -0.52, -0.205], 0.032, 0.028, frameDarkMat, 12));
    // Colored fork leg sticker sleeve
    const sleeve = makeStraightTube([side, -0.27, -0.113], [side, -0.41, -0.165], 0.0335, 0.032, frameMat, 12);
    forkPivot.add(sleeve);
  }
  // Fork lower arch bridge & thru-axle caps
  const archCurve = makeCurvedTube(
    [
      [-0.084, -0.21, -0.095],
      [-0.05, -0.145, -0.13],
      [0, -0.135, -0.14],
      [0.05, -0.145, -0.13],
      [0.084, -0.21, -0.095],
    ],
    0.019,
    frameDarkMat,
    10,
    8,
  );
  forkPivot.add(archCurve);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.21, 10), kashimaGoldMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, -0.51, -0.2);
  forkPivot.add(axle);

  // Contoured front mudguard fender hugging tire arc
  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.415, 0.415, 0.125, 16, 1, true, -0.55, 1.15),
    frameDarkMat,
  );
  fender.rotation.z = Math.PI / 2;
  fender.position.set(0, -0.505, -0.2);
  fender.material.side = THREE.DoubleSide;
  forkPivot.add(fender);

  // Lower fork crown (always present) + upper DH crown (dual-crown bikes only)
  const lowerCrown = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.026, 0.072), metalMat);
  lowerCrown.position.set(0, -0.08, -0.05);
  forkPivot.add(lowerCrown);
  const upperCrown = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.024, 0.072), metalMat);
  upperCrown.position.set(0, 0.06, -0.01);
  forkPivot.add(upperCrown);
  dhForkGroup.push(upperCrown);

  // Single-crown sleek tapered steerer tube & rounded cap (XC / Trail / Enduro)
  const scSteerer = makeStraightTube([0, -0.08, -0.04], [0, 0.11, -0.01], 0.022, 0.019, frameDarkMat, 10);
  const scCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 10), kashimaGoldMat);
  scCap.position.set(0, 0.115, -0.01);
  scSteerer.visible = false;
  scCap.visible = false;
  forkPivot.add(scSteerer, scCap);
  scForkGroup.push(scSteerer, scCap);

  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.105, -0.09);
  plateShape.lineTo(0.105, -0.09);
  plateShape.lineTo(0.12, 0.07);
  plateShape.lineTo(0.06, 0.1);
  plateShape.lineTo(-0.06, 0.1);
  plateShape.lineTo(-0.12, 0.07);
  plateShape.closePath();
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.01, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2 });
  plateGeo.center();
  const numPlate = new THREE.Mesh(plateGeo, jerseyAccentMat);
  numPlate.position.set(0, 0.01, -0.098);
  numPlate.rotation.x = 0.25;
  forkPivot.add(numPlate);

  // Front brake caliper + curved hydraulic brake hose
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.075, 0.058), frameDarkMat);
  caliper.position.set(-0.072, -0.47, -0.085);
  forkPivot.add(caliper);
  forkPivot.add(
    makeCurvedTube(
      [
        [-0.08, -0.44, -0.08],
        [-0.1, -0.22, -0.05],
        [-0.095, 0.02, -0.09],
        [-0.22, 0.125, -0.105],
      ],
      0.0045,
      hoseMat,
      12,
      6,
    ),
  );

  // Direct-mount CNC stem, trail LED bar headlamp + volumetric cone & curved riser MTB handlebar
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.11), metalMat);
  stem.position.set(0, 0.105, -0.022);
  forkPivot.add(stem);

  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.036, 0.045), frameDarkMat);
  lampHousing.position.set(0, 0.145, -0.105);
  forkPivot.add(lampHousing);

  const beamGeo = new THREE.ConeGeometry(2.35, 11.5, 18, 1, true);
  beamGeo.translate(0, -5.75, 0);
  beamGeo.rotateX(Math.PI / 2 + 0.12);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffeec8,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlampBeam = new THREE.Mesh(beamGeo, beamMat);
  headlampBeam.position.set(0, 0.145, -0.12);
  headlampBeam.visible = false;
  forkPivot.add(headlampBeam);

  const handlebar = makeCurvedTube(
    [
      [-0.42, 0.15, -0.02],
      [-0.28, 0.145, -0.055],
      [-0.11, 0.12, -0.068],
      [0, 0.12, -0.07],
      [0.11, 0.12, -0.068],
      [0.28, 0.145, -0.055],
      [0.42, 0.15, -0.02],
    ],
    0.016,
    frameDarkMat,
    18,
    8,
  );
  forkPivot.add(handlebar);

  // Lock-on grips, brake levers & EXACT grip target markers for 2-bone ARM IK!
  const leftGripMarker = new THREE.Object3D();
  const rightGripMarker = new THREE.Object3D();
  for (const side of [-1, 1] as const) {
    const grip = makeStraightTube(
      [side * 0.29, 0.145, -0.052],
      [side * 0.43, 0.15, -0.016],
      0.022,
      0.022,
      frameMat,
      10,
    );
    forkPivot.add(grip);

    // Lock-on anodized end collar
    const collar = makeStraightTube(
      [side * 0.428, 0.15, -0.016],
      [side * 0.442, 0.15, -0.012],
      0.025,
      0.025,
      kashimaGoldMat,
      10,
    );
    forkPivot.add(collar);

    // Hydraulic lever body + blade
    const leverBody = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.052), frameDarkMat);
    leverBody.position.set(side * 0.24, 0.138, -0.078);
    forkPivot.add(leverBody);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.018), metalMat);
    lever.position.set(side * 0.29, 0.13, -0.115);
    lever.rotation.y = side * -0.32;
    forkPivot.add(lever);

    const marker = side < 0 ? leftGripMarker : rightGripMarker;
    marker.position.set(side * 0.36, 0.148, -0.035);
    forkPivot.add(marker);
  }

  // --- Hydroformed Full-Suspension Curved Frame Triangle ---
  bodyPivot.add(makeStraightTube([0, 0.81, -0.48], [0, 0.96, -0.42], 0.036, 0.034, frameDarkMat, 12)); // head tube
  bodyPivot.add(
    makeCurvedTube(
      [
        [0, BB_Y, BB_Z],
        [0, 0.45, -0.12],
        [0, 0.67, -0.31],
        [0, 0.84, -0.44],
      ],
      0.038,
      frameMat,
      14,
      10,
    ),
  ); // curved hydroformed down tube
  bodyPivot.add(
    makeCurvedTube(
      [
        [0, BB_Y - 0.025, BB_Z - 0.03],
        [0, 0.42, -0.13],
        [0, 0.62, -0.29],
      ],
      0.028,
      frameDarkMat,
      10,
      8,
    ),
  ); // downtube bash rock guard
  bodyPivot.add(
    makeCurvedTube(
      [
        [0, 0.78, 0.2],
        [0, 0.84, -0.08],
        [0, 0.93, -0.42],
      ],
      0.028,
      frameMat,
      12,
      10,
    ),
  ); // curved sloping top tube
  bodyPivot.add(makeStraightTube([0, BB_Y, BB_Z], [0, 0.88, 0.22], 0.028, 0.026, frameMat, 10)); // seat tube
  bodyPivot.add(makeStraightTube([0, 0.88, 0.22], [0, 1.01, 0.26], 0.02, 0.02, kashimaGoldMat, 10)); // dropper post

  // Bottom bracket shell + frame pivot bearings
  const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.12, 14), frameDarkMat);
  bbShell.rotation.z = Math.PI / 2;
  bbShell.position.set(0, BB_Y, BB_Z);
  bodyPivot.add(bbShell);

  // Rear shock absorber with TRUE helical coil spring (TubeGeometry helix!)
  bodyPivot.add(makeStraightTube([0, 0.56, 0.03], [0, 0.78, -0.13], 0.017, 0.017, kashimaGoldMat, 10));
  const coilPts: THREE.Vector3[] = [];
  const coilTurns = 5.5;
  const coilStart = new THREE.Vector3(0, 0.585, 0.01);
  const coilEnd = new THREE.Vector3(0, 0.745, -0.105);
  const coilAxis = coilEnd.clone().sub(coilStart).normalize();
  const coilRight = new THREE.Vector3(1, 0, 0);
  const coilPerp = new THREE.Vector3().crossVectors(coilAxis, coilRight).normalize();
  for (let i = 0; i <= 56; i++) {
    const t = i / 56;
    const ang = t * Math.PI * 2 * coilTurns;
    const p = coilStart.clone().lerp(coilEnd, t);
    p.addScaledVector(coilRight, Math.cos(ang) * 0.034);
    p.addScaledVector(coilPerp, Math.sin(ang) * 0.034);
    coilPts.push(p);
  }
  const coilMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 64, 0.0075, 6, false),
    frameMat,
  );
  bodyPivot.add(coilMesh);

  // Sculpted rocker linkage
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.042, 0.165), metalMat);
  rocker.position.set(0, 0.74, 0.14);
  rocker.rotation.x = 0.28;
  bodyPivot.add(rocker);

  // Rear swingarm (curved chainstays & seatstays)
  for (const side of [-1, 1]) {
    bodyPivot.add(
      makeCurvedTube(
        [
          [side * 0.056, BB_Y, BB_Z],
          [side * 0.072, 0.36, 0.3],
          [side * 0.074, TIRE_OUTER_RADIUS, 0.59],
        ],
        0.018,
        frameMat,
        10,
        8,
      ),
    );
    bodyPivot.add(makeStraightTube([side * 0.052, 0.74, 0.19], [side * 0.074, TIRE_OUTER_RADIUS, 0.59], 0.015, 0.017, frameDarkMat, 8));
  }

  // Visible chain & rear derailleur cage + pulley wheels
  bodyPivot.add(makeStraightTube([0.074, BB_Y + 0.085, BB_Z], [0.074, 0.455, 0.59], 0.0055, 0.0055, chainMat, 6));
  bodyPivot.add(makeStraightTube([0.074, BB_Y - 0.075, BB_Z], [0.074, 0.305, 0.59], 0.0055, 0.0055, chainMat, 6));
  const derailleur = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.12, 0.058), frameDarkMat);
  derailleur.position.set(0.078, 0.295, 0.6);
  bodyPivot.add(derailleur);
  for (const py of [0.335, 0.26]) {
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), kashimaGoldMat);
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(0.078, py, 0.595);
    bodyPivot.add(pulley);
  }

  // Sculpted Enduro Saddle (ExtrudeGeometry silhouette)
  const saddleShape = new THREE.Shape();
  saddleShape.moveTo(-0.068, -0.14);
  saddleShape.quadraticCurveTo(-0.075, -0.02, -0.024, 0.13);
  saddleShape.quadraticCurveTo(0, 0.155, 0.024, 0.13);
  saddleShape.quadraticCurveTo(0.075, -0.02, 0.068, -0.14);
  saddleShape.quadraticCurveTo(0, -0.165, -0.068, -0.14);
  const saddleGeo = new THREE.ExtrudeGeometry(saddleShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
  });
  saddleGeo.rotateX(Math.PI / 2);
  const saddle = new THREE.Mesh(saddleGeo, tireMat);
  saddle.position.set(0, 1.035, 0.26);
  saddle.rotation.x = -0.06;
  bodyPivot.add(saddle);

  // --- ANIMATED CRANKSET & PEDALS ---
  const crankPivot = new THREE.Group();
  crankPivot.position.set(0, BB_Y, BB_Z);
  bodyPivot.add(crankPivot);

  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.01, 20), frameDarkMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.072;
  crankPivot.add(chainring);

  const ringSpider = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 5), kashimaGoldMat);
  ringSpider.rotation.z = Math.PI / 2;
  ringSpider.position.x = 0.074;
  crankPivot.add(ringSpider);

  const makePedal = (side: -1 | 1) => {
    const pg = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.018, 0.105), metalMat);
    plate.castShadow = true;
    pg.add(plate);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.018), frameMat);
    edge.position.z = -0.044;
    pg.add(edge);
    pg.position.set(side * 0.145, 0, side > 0 ? -CRANK_LENGTH : CRANK_LENGTH);
    return pg;
  };

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, CRANK_LENGTH - 0.02, 4, 8), frameDarkMat);
  leftArm.rotation.x = Math.PI / 2;
  leftArm.position.set(-0.088, 0, CRANK_LENGTH * 0.5);
  crankPivot.add(leftArm);
  const leftPedal = makePedal(-1);
  crankPivot.add(leftPedal);

  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, CRANK_LENGTH - 0.02, 4, 8), frameDarkMat);
  rightArm.rotation.x = Math.PI / 2;
  rightArm.position.set(0.088, 0, -CRANK_LENGTH * 0.5);
  crankPivot.add(rightArm);
  const rightPedal = makePedal(1);
  crankPivot.add(rightPedal);

  // --- SCULPTED ARTICULATED RIDER ---
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.07, 0.22);
  bodyPivot.add(pelvis);

  const hipBlock = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 10), pantsMat);
  hipBlock.scale.set(1.22, 0.72, 0.94);
  hipBlock.position.set(0, -0.01, 0.01);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  // Helper to build one sculpted IK-driven leg (tapered capsule thigh, knee pad, calf, MTB shoe)
  const makeLeg = (side: -1 | 1): LimbRig => {
    // Total capsule height = length + 2*radius = 1.0 so orientLimb scale.y = exact joint-to-joint distance
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.872, 6, 12), pantsMat);
    thigh.castShadow = true;
    bodyPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), padMat);
    knee.scale.set(0.95, 1.08, 1.08);
    knee.castShadow = true;
    bodyPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.904, 6, 12), pantsMat);
    shin.castShadow = true;
    bodyPivot.add(shin);

    const shoe = new THREE.Group();
    const upperShoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.13, 6, 10), shoeMat);
    upperShoe.rotation.x = Math.PI / 2;
    upperShoe.scale.set(1.12, 1.0, 0.85);
    upperShoe.position.set(0, 0.046, -0.025);
    upperShoe.castShadow = true;
    shoe.add(upperShoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.022, 0.225), jerseyAccentMat);
    sole.position.set(0, 0.011, -0.025);
    shoe.add(sole);
    bodyPivot.add(shoe);

    return { thigh, knee, shin, shoe, hipOffsetX: side * 0.135, side };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Torso group pivoted at waist
  const riderTorso = new THREE.Group();
  riderTorso.position.set(0, 0.02, -0.01);
  pelvis.add(riderTorso);

  // Sculpted athletic torso (LatheGeometry silhouette: narrow waist -> broad chest -> collar)
  // Bike faces -Z, so NEGATIVE X-rotation tilts +Y FORWARD toward the handlebars!
  const TORSO_LEAN = -0.58;
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.125, 0.01),
    new THREE.Vector2(0.148, 0.12),
    new THREE.Vector2(0.188, 0.28),
    new THREE.Vector2(0.215, 0.42),
    new THREE.Vector2(0.165, 0.48),
    new THREE.Vector2(0.075, 0.51),
    new THREE.Vector2(0.0, 0.51),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.scale(1.06, 1.0, 0.68);
  const chest = new THREE.Mesh(torsoGeo, jerseyMat);
  chest.position.set(0, -0.02, -0.02);
  chest.rotation.x = TORSO_LEAN;
  chest.castShadow = true;
  riderTorso.add(chest);

  // Subtle racing back stripe on jersey so rider reads crisp from chase cam
  const jerseyPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.045), jerseyAccentMat);
  jerseyPanel.position.set(0, 0.275, -0.075);
  jerseyPanel.rotation.x = TORSO_LEAN;
  riderTorso.add(jerseyPanel);

  // Neck connecting collar seamlessly into helmet neck brace
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.084, 0.15, 10), frameDarkMat);
  neck.position.set(0, 0.44, -0.31);
  neck.rotation.x = -0.35;
  riderTorso.add(neck);

  // Natural athletic shoulder caps tucked seamlessly into torso
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), jerseyMat);
    sh.scale.set(0.95, 0.88, 1.12);
    sh.position.set(side * 0.178, 0.315, -0.22);
    sh.castShadow = true;
    riderTorso.add(sh);
  }

  // Distinct charcoal hydration backpack resting flat between shoulder blades
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.28, 0.085), packMat);
  pack.position.set(0, 0.295, -0.048);
  pack.rotation.x = TORSO_LEAN;
  pack.castShadow = true;
  riderTorso.add(pack);

  const packTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 8), packMat);
  packTop.rotation.z = Math.PI / 2;
  packTop.position.set(0, 0.405, -0.115);
  riderTorso.add(packTop);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.025), frameMat);
  stripe.position.set(0, 0.315, -0.004);
  stripe.rotation.x = TORSO_LEAN;
  riderTorso.add(stripe);

  // Hydropack shoulder straps wrapping cleanly over shoulders
  for (const sx of [-0.095, 0.095]) {
    const strap = makeCurvedTube(
      [
        [sx, 0.39, -0.11],
        [sx * 1.08, 0.36, -0.22],
        [sx * 0.85, 0.20, -0.21],
      ],
      0.013,
      packMat,
      8,
      6,
    );
    riderTorso.add(strap);
  }

  // Legacy pivot stubs kept for compatibility (actual arms are 2-bone IK directly in bodyPivot!)
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();

  const makeArmIK = (side: -1 | 1): ArmIKRig => {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.90, 6, 10), jerseyMat);
    upper.castShadow = true;
    bodyPivot.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), padMat);
    elbow.castShadow = true;
    bodyPivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.039, 0.922, 6, 10), jerseyMat);
    forearm.castShadow = true;
    bodyPivot.add(forearm);

    const glove = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.045, 5, 8), gloveMat);
    palm.rotation.x = Math.PI / 2;
    glove.add(palm);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.025, 0.032), frameMat);
    knuckle.position.set(0, 0.022, -0.01);
    glove.add(knuckle);
    bodyPivot.add(glove);

    return { upper, elbow, forearm, glove, side };
  };
  const leftArmIK = makeArmIK(-1);
  const rightArmIK = makeArmIK(1);

  // Switchable frame decal graphics
  const decalStripe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.052, 0.42), jerseyAccentMat);
  decalStripe.position.set(0, 0.65, -0.24);
  decalStripe.rotation.x = 0.74;
  bodyPivot.add(decalStripe);

  const decalChevron = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.086, 0.12), kashimaGoldMat);
  decalChevron.position.set(0, 0.87, -0.12);
  decalChevron.rotation.x = -0.18;
  bodyPivot.add(decalChevron);

  // Sculpted Full-Face Downhill Helmet + Curved Wrap-Around MX Goggles + Aero Visor Peak
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.51, -0.34);
  riderTorso.add(headGroup);

  const neckBrace = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 16), frameDarkMat);
  neckBrace.rotation.x = Math.PI / 2 + 0.15;
  neckBrace.position.set(0, -0.11, 0.03);
  headGroup.add(neckBrace);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.162, 20, 16), helmetMat);
  shell.scale.set(0.92, 0.96, 1.18);
  shell.castShadow = true;
  headGroup.add(shell);

  // Rear flared aero ducktail spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.038, 0.12), helmetMat);
  spoiler.position.set(0, 0.055, 0.165);
  spoiler.rotation.x = -0.3;
  headGroup.add(spoiler);

  // Painted racing center crest stripe
  const aeroStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.22, 4, 8), frameMat);
  aeroStripe.rotation.x = Math.PI / 2 - 0.12;
  aeroStripe.scale.set(1.0, 1.0, 0.48);
  aeroStripe.position.set(0, 0.145, -0.02);
  headGroup.add(aeroStripe);

  // Curved full-face chin bar (TubeGeometry arc!)
  const chinArc = makeCurvedTube(
    [
      [-0.125, -0.035, -0.02],
      [-0.095, -0.088, -0.15],
      [0, -0.092, -0.205],
      [0.095, -0.088, -0.15],
      [0.125, -0.035, -0.02],
    ],
    0.036,
    frameMat,
    14,
    8,
  );
  headGroup.add(chinArc);

  // Curved wrap-around MX goggles + mirror lens + strap
  const goggleFrame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.168, 0.168, 0.088, 16, 1, true, Math.PI * 0.72, Math.PI * 0.56),
    frameDarkMat,
  );
  goggleFrame.position.set(0, 0.015, -0.028);
  goggleFrame.material.side = THREE.DoubleSide;
  headGroup.add(goggleFrame);

  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.172, 0.172, 0.068, 16, 1, true, Math.PI * 0.75, Math.PI * 0.5),
    goggleLensMat,
  );
  lens.position.set(0, 0.015, -0.03);
  lens.material.side = THREE.DoubleSide;
  headGroup.add(lens);

  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.02, 8, 20), frameMat);
  strap.rotation.x = Math.PI / 2;
  strap.scale.set(0.97, 1.18, 1);
  strap.position.set(0, 0.02, -0.01);
  headGroup.add(strap);

  // Angled motocross visor peak (curved tapered shape)
  const visorShape = new THREE.Shape();
  visorShape.moveTo(-0.115, 0);
  visorShape.lineTo(0.115, 0);
  visorShape.quadraticCurveTo(0.095, 0.14, 0, 0.16);
  visorShape.quadraticCurveTo(-0.095, 0.14, -0.115, 0);
  const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  visorGeo.rotateX(-Math.PI / 2);
  const peak = new THREE.Mesh(visorGeo, helmetMat);
  peak.position.set(0, 0.115, -0.08);
  peak.rotation.x = 0.18;
  headGroup.add(peak);

  // --- 4 DISTINCT 3D RIDER ARCHETYPES (visibility-toggled, zero GC!) ---
  const riderGroups: Record<RiderId, THREE.Object3D[]> = {
    enduro: [pack, packTop, stripe, spoiler, aeroStripe, chinArc, goggleFrame, lens, strap, peak, neckBrace],
    freeride: [],
    dh_pro: [],
    explorer: [],
  };

  // Track straps from enduro hydropack so they swap cleanly
  riderTorso.children.forEach((child) => {
    if (child !== chest && child !== jerseyPanel && child !== neck && child !== pack && child !== packTop && child !== stripe && child !== headGroup) {
      // Straps are TubeGeometry meshes; keep shoulder spheres always visible
      if ((child as THREE.Mesh).geometry?.type === 'TubeGeometry') {
        riderGroups.enduro.push(child);
      }
    }
  });

  // 2. FREERIDE (Maya): open dirt-jump helmet + sport sunglasses + draped hoodie + hood collar + slim build (no backpack)
  const frHood = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.048, 8, 16), jerseyMat);
  frHood.rotation.x = Math.PI / 2 + 0.35;
  frHood.position.set(0, 0.395, -0.14);
  frHood.castShadow = true;
  frHood.visible = false;
  riderTorso.add(frHood);
  const frHoodFlap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), jerseyMat);
  frHoodFlap.scale.set(1.12, 0.72, 1.0);
  frHoodFlap.position.set(0, 0.36, -0.055);
  frHoodFlap.visible = false;
  riderTorso.add(frHoodFlap);
  const frHem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.16), jerseyAccentMat);
  frHem.position.set(0, 0.05, 0.02);
  frHem.rotation.x = TORSO_LEAN;
  frHem.visible = false;
  riderTorso.add(frHem);
  const frCordL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), frameMat);
  frCordL.position.set(-0.06, 0.25, -0.25);
  frCordL.rotation.x = TORSO_LEAN;
  frCordL.visible = false;
  riderTorso.add(frCordL);
  const frCordR = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), frameMat);
  frCordR.position.set(0.06, 0.25, -0.25);
  frCordR.rotation.x = TORSO_LEAN;
  frCordR.visible = false;
  riderTorso.add(frCordR);

  const frBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.032, 16), frameDarkMat);
  frBrim.position.set(0, 0.085, -0.075);
  frBrim.rotation.x = 0.22;
  frBrim.scale.set(0.98, 1.0, 1.2);
  frBrim.visible = false;
  headGroup.add(frBrim);
  const frSunglassLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.035), goggleLensMat);
  frSunglassLens.position.set(0, 0.012, -0.17);
  frSunglassLens.visible = false;
  headGroup.add(frSunglassLens);
  const frFaceMat = new THREE.MeshStandardMaterial({ color: 0xe3b893, roughness: 0.68 });
  const frJaw = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), frFaceMat);
  frJaw.scale.set(0.92, 0.85, 0.96);
  frJaw.position.set(0, -0.065, -0.055);
  frJaw.visible = false;
  headGroup.add(frJaw);
  const frPonytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 5, 8), new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.82 }));
  frPonytail.position.set(0, -0.06, 0.18);
  frPonytail.rotation.x = 0.68;
  frPonytail.visible = false;
  headGroup.add(frPonytail);
  riderGroups.freeride.push(frHood, frHoodFlap, frHem, frCordL, frCordR, frBrim, frSunglassLens, frJaw, frPonytail);

  // 3. DH PRO (Alex): heavy chest/shoulder armor plates, race tail hump, oversized moto goggles + big visor + neck brace
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x202629, roughness: 0.36, metalness: 0.35 });
  const dhSpine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.095), armorMat);
  dhSpine.position.set(0, 0.28, -0.038);
  dhSpine.rotation.x = TORSO_LEAN;
  dhSpine.castShadow = true;
  dhSpine.visible = false;
  riderTorso.add(dhSpine);
  const dhHump = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 10), jerseyMat);
  dhHump.scale.set(1.1, 1.0, 0.72);
  dhHump.position.set(0, 0.365, -0.095);
  dhHump.rotation.x = TORSO_LEAN - 0.12;
  dhHump.visible = false;
  riderTorso.add(dhHump);
  const dhChestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.06), armorMat);
  dhChestPlate.position.set(0, 0.275, -0.265);
  dhChestPlate.rotation.x = TORSO_LEAN;
  dhChestPlate.visible = false;
  riderTorso.add(dhChestPlate);
  const dhShoulderPlates: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), armorMat);
    sp.scale.set(1.08, 0.85, 1.24);
    sp.position.set(sx * 0.205, 0.335, -0.22);
    sp.castShadow = true;
    sp.visible = false;
    riderTorso.add(sp);
    dhShoulderPlates.push(sp);
  }
  const dhFin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.22), frameMat);
  dhFin.position.set(0, 0.145, 0.12);
  dhFin.rotation.x = -0.22;
  dhFin.visible = false;
  headGroup.add(dhFin);
  const dhNumberBadge = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.015), new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.4 }));
  dhNumberBadge.position.set(0, 0.26, -0.002);
  dhNumberBadge.rotation.x = TORSO_LEAN;
  dhNumberBadge.visible = false;
  riderTorso.add(dhNumberBadge);
  riderGroups.dh_pro.push(
    dhSpine, dhHump, dhChestPlate, ...dhShoulderPlates, dhFin, dhNumberBadge,
    spoiler, aeroStripe, chinArc, goggleFrame, lens, strap, peak, neckBrace,
  );

  // 4. EXPLORER (Sam): puffer vest + large alpine expedition pack with rolled sleeping mat + knit beanie brim + headlamp band
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.78 });
  const expPackMat = new THREE.MeshStandardMaterial({ color: 0x3b4d3e, roughness: 0.9 });
  const matRollMat = new THREE.MeshStandardMaterial({ color: 0xc94f35, roughness: 0.88 });
  const expVest = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.175, 0.38, 12), vestMat);
  expVest.scale.set(1.06, 1.0, 0.74);
  expVest.position.set(0, 0.23, -0.145);
  expVest.rotation.x = TORSO_LEAN;
  expVest.castShadow = true;
  expVest.visible = false;
  riderTorso.add(expVest);
  const expPack = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.36, 0.16), expPackMat);
  expPack.position.set(0, 0.275, -0.015);
  expPack.rotation.x = TORSO_LEAN;
  expPack.castShadow = true;
  expPack.visible = false;
  riderTorso.add(expPack);
  const expMatRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.36, 12), matRollMat);
  expMatRoll.rotation.z = Math.PI / 2;
  expMatRoll.position.set(0, 0.44, -0.065);
  expMatRoll.castShadow = true;
  expMatRoll.visible = false;
  riderTorso.add(expMatRoll);
  const expPocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.045), frameMat);
  expPocket.position.set(0, 0.18, 0.065);
  expPocket.rotation.x = TORSO_LEAN;
  expPocket.visible = false;
  riderTorso.add(expPocket);
  const expLampBand = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.016, 8, 20), frameDarkMat);
  expLampBand.rotation.x = Math.PI / 2;
  expLampBand.scale.set(0.95, 1.18, 1);
  expLampBand.position.set(0, 0.055, 0);
  expLampBand.visible = false;
  headGroup.add(expLampBand);
  const expLampHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.04, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xfff3cc, emissive: 0xffd27a, emissiveIntensity: 0.9, roughness: 0.2 }),
  );
  expLampHead.position.set(0, 0.062, -0.195);
  expLampHead.visible = false;
  headGroup.add(expLampHead);
  const expJaw = new THREE.Mesh(new THREE.SphereGeometry(0.106, 12, 10), frFaceMat);
  expJaw.scale.set(0.94, 0.86, 0.95);
  expJaw.position.set(0, -0.065, -0.055);
  expJaw.visible = false;
  headGroup.add(expJaw);
  const expBeard = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4b3220, roughness: 0.92 }));
  expBeard.scale.set(0.96, 0.72, 0.9);
  expBeard.position.set(0, -0.105, -0.075);
  expBeard.visible = false;
  headGroup.add(expBeard);
  const expGoggles = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.068, 0.032), goggleLensMat);
  expGoggles.position.set(0, 0.015, -0.168);
  expGoggles.visible = false;
  headGroup.add(expGoggles);
  riderGroups.explorer.push(expVest, expPack, expMatRoll, expPocket, expLampBand, expLampHead, expJaw, expBeard, expGoggles, peak);

  // Soft radial contact shadow disc grounded beneath the bike
  const shadowGeo = new THREE.PlaneGeometry(2.15, 2.95);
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
    leftGripMarker,
    rightGripMarker,
    pelvis,
    riderTorso,
    leftLeg,
    rightLeg,
    leftArmIK,
    rightArmIK,
    shadowMesh,
    frameMat,
    rimMat,
    helmetMat,
    jerseyMat,
    pantsMat,
    tireMat,
    goggleLensMat,
    leftArmPivot,
    rightArmPivot,
    decalStripe,
    decalChevron,
    riderHead: headGroup,
    headlampBeam,
    riderGroups,
    dhForkGroup,
    scForkGroup,
    dhNumberPlate: numPlate,
    coilMesh,
    baseFrameColor: frameMat.color.clone(),
    baseJerseyColor: jerseyMat.color.clone(),
    basePantsColor: pantsMat.color.clone(),
    baseTireColor: tireMat.color.clone(),
    bodyBaseY: 0,
  };

  // Initialize exact leg & arm IK pose immediately
  updateBikeRigPose(rig, 0.25, false, 0, false, 0.016, 0.08, 0.12, 0.14);
  return rig;
}

export function applyBikeCustomization(rig: BikeRig, custom: BikeCustomization): void {
  rig.baseFrameColor.set(custom.frameColor);
  rig.frameMat.color.copy(rig.baseFrameColor);
  rig.rimMat.color.set(custom.rimColor);
  rig.helmetMat.color.set(custom.helmetColor);
  if (custom.jerseyColor) {
    rig.baseJerseyColor.set(custom.jerseyColor);
    rig.jerseyMat.color.copy(rig.baseJerseyColor);
  }
  if (custom.goggleColor) rig.goggleLensMat.color.set(custom.goggleColor);
  const decal = custom.decalStyle ?? 'race';
  rig.decalStripe.visible = decal === 'race' || decal === 'alpine';
  rig.decalChevron.visible = decal === 'crest' || decal === 'alpine';

  // Category-specific 3D bike geometry: dual-crown + plate on DH, compact DC on Freeride, single-crown on XC/Trail/Enduro
  const cat = custom.category;
  const isDualCrown = cat === 'downhill' || cat === 'freeride';
  for (let i = 0; i < rig.dhForkGroup.length; i++) {
    rig.dhForkGroup[i].visible = isDualCrown;
  }
  for (let i = 0; i < rig.scForkGroup.length; i++) {
    rig.scForkGroup[i].visible = !isDualCrown;
  }
  rig.dhNumberPlate.visible = cat === 'downhill';
  rig.coilMesh.visible = cat !== 'xc';
  const tireWidthScale = cat === 'xc' ? 0.78 : cat === 'downhill' ? 1.18 : cat === 'freeride' ? 1.08 : 0.96;
  rig.frontWheel.scale.set(tireWidthScale, 1, 1);
  rig.rearWheel.scale.set(tireWidthScale, 1, 1);

  // Switch active 3D rider character archetype cleanly (zero reallocations)
  const activeRider: RiderId = custom.riderId ?? 'enduro';
  const allIds: RiderId[] = ['enduro', 'freeride', 'dh_pro', 'explorer'];
  for (const id of allIds) {
    const parts = rig.riderGroups[id];
    if (!parts) continue;
    for (let i = 0; i < parts.length; i++) {
      parts[i].visible = false;
    }
  }
  const show = rig.riderGroups[activeRider] ?? rig.riderGroups.enduro;
  for (let i = 0; i < show.length; i++) {
    show[i].visible = true;
  }
  // Distinct body build proportions per rider
  if (activeRider === 'freeride') {
    rig.riderTorso.scale.set(0.94, 0.96, 0.96);
  } else if (activeRider === 'dh_pro') {
    rig.riderTorso.scale.set(1.08, 1.02, 1.06);
  } else if (activeRider === 'explorer') {
    rig.riderTorso.scale.set(1.04, 1.01, 1.04);
  } else {
    rig.riderTorso.scale.set(1.0, 1.0, 1.0);
  }
}

/** Zero-GC visible mud & wetness coating across frame, tires, jersey, and pants. */
export function applyBikeMud(rig: BikeRig, mudAmount: number): void {
  const m = Math.max(0, Math.min(1, mudAmount));
  rig.frameMat.color.copy(rig.baseFrameColor).lerp(_mudTintColor, m * 0.42);
  rig.frameMat.roughness = 0.2 + m * 0.52;
  rig.frameMat.clearcoat = Math.max(0.18, 0.92 - m * 0.65);
  rig.jerseyMat.color.copy(rig.baseJerseyColor).lerp(_mudTintColor, m * 0.36);
  rig.pantsMat.color.copy(rig.basePantsColor).lerp(_mudTintColor, m * 0.55);
  rig.tireMat.color.copy(rig.baseTireColor).lerp(_wetTireColor, m * 0.72);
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

  for (const wz of [-0.62, 0.59]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18), ghostMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.39, wz);
    g.add(wheel);
  }
  const frame = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.9, 4, 8), ghostFrameMat);
  frame.rotation.x = Math.PI / 2;
  frame.position.set(0, 0.72, -0.02);
  g.add(frame);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 4, 8), ghostMat);
  torso.position.set(0, 1.24, 0.04);
  torso.rotation.x = -0.58;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), ghostFrameMat);
  head.position.set(0, 1.56, -0.18);
  g.add(head);

  return g;
}

/** Architectural continuous alpine timber trestle bridge with stone abutments, X-braced bents & creek underneath. */
export function createBridgeStructure(
  b: BridgeDef,
  trackId: TrackId,
  textures: ProceduralTextureSet,
  castShadow: boolean,
): { group: THREE.Group; streamMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const segs = 28;
  const dzTotal = b.startZ - b.endZ;
  const hw = b.width * 0.5;
  const deckThickness = 0.28;

  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.woodRoughness,
    roughness: 0.92,
    metalness: 0.03,
  });
  deckMat.name = 'bridgeDeckMat';
  const timberDarkMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    color: 0x6b503b,
    roughness: 0.92,
  });
  const railMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0x8f6b4b,
    roughness: 0.88,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x73756f,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.rockRoughness,
    roughness: 0.96,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.48,
    emissive: 0x451605,
    emissiveIntensity: 0.25,
  });

  // Precompute centerline stations matching EXACT physics height in tracks.ts!
  const stations: Array<{
    z: number;
    x: number;
    y: number;
    yaw: number;
    nx: number;
    nz: number;
    dist: number;
  }> = [];
  let accumDist = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = b.startZ - t * dzTotal;
    const x = getTrackCenterX(z, trackId);
    const blendIn = smoothstep(b.startZ + 0.5, b.startZ - 2.2, z);
    const blendOut = smoothstep(b.endZ - 0.5, b.endZ + 2.2, z);
    const y = getTrackElevation(z, trackId) + 0.18 * blendIn * blendOut;

    const xPrev = getTrackCenterX(z + 0.8, trackId);
    const xNext = getTrackCenterX(z - 0.8, trackId);
    const yaw = Math.atan2(xNext - xPrev, 1.6);
    const nx = Math.cos(yaw);
    const nz = Math.sin(yaw);

    if (i > 0) {
      const p = stations[i - 1];
      accumDist += Math.hypot(x - p.x, z - p.z);
    }
    stations.push({ z, x, y, yaw, nx, nz, dist: accumDist });
  }

  // 1. Continuous curved deck slab (zero seams, zero gaps!)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // 4 cross-section vertices per station: top-left, top-right, bottom-right, bottom-left
  for (let i = 0; i <= segs; i++) {
    const s = stations[i];
    const lx = s.x - s.nx * hw;
    const lz = s.z - s.nz * hw;
    const rx = s.x + s.nx * hw;
    const rz = s.z + s.nz * hw;
    const vCoord = s.dist * 0.42;

    positions.push(
      lx, s.y, lz,                       // 0: top-left
      rx, s.y, rz,                       // 1: top-right
      rx, s.y - deckThickness, rz,       // 2: bottom-right
      lx, s.y - deckThickness, lz,       // 3: bottom-left
    );
    uvs.push(
      0, vCoord,
      1, vCoord,
      1, vCoord,
      0, vCoord,
    );

    if (i > 0) {
      const a = (i - 1) * 4;
      const c = i * 4;
      // Top deck (normal +Y)
      indices.push(a + 0, c + 0, a + 1, a + 1, c + 0, c + 1);
      // Right side
      indices.push(a + 1, c + 1, a + 2, a + 2, c + 1, c + 2);
      // Left side
      indices.push(a + 3, c + 3, a + 0, a + 0, c + 3, c + 0);
      // Underside
      indices.push(a + 2, c + 2, a + 3, a + 3, c + 2, c + 3);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deckGeo.setIndex(indices);
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = castShadow;
  group.add(deckMesh);

  // 2. Heavy longitudinal underside stringers + continuous side curbs & handrails
  const addBeamBetween = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    thickX: number,
    thickY: number,
    mat: THREE.Material,
  ) => {
    const len = p0.distanceTo(p1);
    if (len < 0.01) return;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(thickX, thickY, len + 0.08), mat);
    beam.position.copy(p0).add(p1).multiplyScalar(0.5);
    beam.lookAt(p1);
    beam.castShadow = castShadow;
    group.add(beam);
  };

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < segs; i++) {
      const a = stations[i];
      const c = stations[i + 1];

      // Under-deck structural stringer
      addBeamBetween(
        new THREE.Vector3(a.x + side * (hw - 0.55) * a.nx, a.y - 0.44, a.z + side * (hw - 0.55) * a.nz),
        new THREE.Vector3(c.x + side * (hw - 0.55) * c.nx, c.y - 0.44, c.z + side * (hw - 0.55) * c.nz),
        0.28,
        0.34,
        timberDarkMat,
      );

      // Raised wooden wheel curb
      addBeamBetween(
        new THREE.Vector3(a.x + side * (hw - 0.14) * a.nx, a.y + 0.1, a.z + side * (hw - 0.14) * a.nz),
        new THREE.Vector3(c.x + side * (hw - 0.14) * c.nx, c.y + 0.1, c.z + side * (hw - 0.14) * c.nz),
        0.22,
        0.2,
        timberDarkMat,
      );

      // Mid safety rail & top handrail
      addBeamBetween(
        new THREE.Vector3(a.x + side * (hw - 0.08) * a.nx, a.y + 0.5, a.z + side * (hw - 0.08) * a.nz),
        new THREE.Vector3(c.x + side * (hw - 0.08) * c.nx, c.y + 0.5, c.z + side * (hw - 0.08) * c.nz),
        0.1,
        0.1,
        railMat,
      );
      addBeamBetween(
        new THREE.Vector3(a.x + side * (hw - 0.08) * a.nx, a.y + 0.9, a.z + side * (hw - 0.08) * a.nz),
        new THREE.Vector3(c.x + side * (hw - 0.08) * c.nx, c.y + 0.9, c.z + side * (hw - 0.08) * c.nz),
        0.16,
        0.11,
        railMat,
      );
    }

    // Vertical railing posts spaced evenly
    for (let i = 0; i <= segs; i += 2) {
      const s = stations[i];
      const px = s.x + side * (hw - 0.08) * s.nx;
      const pz = s.z + side * (hw - 0.08) * s.nz;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.14), timberDarkMat);
      post.position.set(px, s.y + 0.36, pz);
      post.rotation.y = -s.yaw;
      post.castShadow = castShadow;
      group.add(post);

      // Reflective orange cap on bridge entry/exit posts for crisp readability
      if (i === 0 || i === segs) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), accentMat);
        cap.position.set(px, s.y + 0.95, pz);
        cap.rotation.y = -s.yaw;
        group.add(cap);
      }
    }
  }

  // 3. Masonry stone abutments at both ends tucked cleanly beneath the deck
  for (const idx of [0, segs]) {
    const s = stations[idx];
    const abut = new THREE.Mesh(new THREE.BoxGeometry(b.width + 1.2, 4.4, 2.4), stoneMat);
    abut.position.set(s.x, s.y - 2.38, s.z);
    abut.rotation.y = -s.yaw;
    abut.receiveShadow = true;
    group.add(abut);
  }

  // 4. Timber trestle bents (battered angled legs + cap beam + X-bracing down into the gorge!)
  const bentIndices = [5, 10, 14, 18, 23];
  for (const idx of bentIndices) {
    const s = stations[idx];
    const capY = s.y - 0.56;
    const capBeam = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.3, 0.28, 0.32), timberDarkMat);
    capBeam.position.set(s.x, capY, s.z);
    capBeam.rotation.y = -s.yaw;
    group.add(capBeam);

    const lxTop = s.x - (hw - 0.55) * s.nx;
    const lzTop = s.z - (hw - 0.55) * s.nz;
    const rxTop = s.x + (hw - 0.55) * s.nx;
    const rzTop = s.z + (hw - 0.55) * s.nz;

    const footSpread = hw + 0.9;
    const lxBot = s.x - footSpread * s.nx;
    const lzBot = s.z - footSpread * s.nz;
    const rxBot = s.x + footSpread * s.nx;
    const rzBot = s.z + footSpread * s.nz;

    const groundL = getTerrainHeight(lxBot, lzBot, trackId).height - 1.6;
    const groundR = getTerrainHeight(rxBot, rzBot, trackId).height - 1.6;
    const minFootY = Math.min(groundL, groundR, capY - 3.5);

    const topL = new THREE.Vector3(lxTop, capY, lzTop);
    const topR = new THREE.Vector3(rxTop, capY, rzTop);
    const botL = new THREE.Vector3(lxBot, minFootY, lzBot);
    const botR = new THREE.Vector3(rxBot, minFootY, rzBot);

    addBeamBetween(topL, botL, 0.26, 0.26, timberDarkMat);
    addBeamBetween(topR, botR, 0.26, 0.26, timberDarkMat);

    // X-bracing diagonal struts between legs (strictly beneath the deck!)
    const braceL = topL.clone().lerp(botL, 0.65);
    const braceR = topR.clone().lerp(botR, 0.65);
    addBeamBetween(topL, braceR, 0.14, 0.14, railMat);
    addBeamBetween(topR, braceL, 0.14, 0.14, railMat);
    // Horizontal cross tie positioned cleanly halfway down the trestle legs
    const tieL = topL.clone().lerp(botL, 0.5);
    const tieR = topR.clone().lerp(botR, 0.5);
    addBeamBetween(tieL, tieR, 0.16, 0.16, timberDarkMat);
  }

  // 5. Mountain creek flowing right down the gorge bed underneath the center of the bridge!
  const mid = stations[Math.floor(segs / 2)];
  const creekBedY = getTerrainHeight(mid.x, mid.z, trackId).height;
  const streamMesh = createStreamRibbon(mid.x, creekBedY + 0.85, mid.z, 54, -mid.yaw, textures.waterNormal);
  group.add(streamMesh);

  return { group, streamMesh };
}

export function createBonusGateMesh(def: BonusGateDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = -def.yaw;

  const isRadar = def.kind === 'radar';
  const poleColor = isRadar ? 0xe6b34b : 0x3fa35c;
  const poleMat = new THREE.MeshStandardMaterial({
    color: poleColor,
    roughness: 0.4,
    metalness: 0.25,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x262f2b, roughness: 0.85 });

  const span = def.halfWidth * 2;
  const h = isRadar ? 4.4 : 3.0;

  for (const side of [-1, 1]) {
    // Deep anchored poles extending 1.6m underground so slopes never float a post!
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, h + 1.6, 8), poleMat);
    pole.position.set(side * span * 0.5, (h - 1.6) * 0.5, 0);
    pole.castShadow = true;
    group.add(pole);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.8, 8), baseMat);
    base.position.set(side * span * 0.5, -0.65, 0);
    group.add(base);
  }

  if (isRadar) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(span + 0.4, 0.3, 0.22), poleMat);
    bar.position.y = h - 0.15;
    group.add(bar);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x16201c,
      emissive: 0xe6b34b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 0.26), panelMat);
    sign.position.y = h - 0.15;
    group.add(sign);
  } else {
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0x52c77c,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.2, 0.42), ribbonMat);
    ribbon.position.y = h - 0.45;
    group.add(ribbon);
  }

  return group;
}

/** Overhead alpine timber fork gantry (ride cleanly underneath without colliding with a center post!). */
export function createForkSignMesh(def: ForkDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.startZ);
  group.rotation.y = -def.yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x676963, roughness: 0.94, flatShading: true });

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18231E';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#E8632B';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 150);

  const leftIsRisk = def.riskSide < 0;
  ctx.font = 'bold 30px sans-serif';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = leftIsRisk ? '#E8632B' : '#52C77C';
  ctx.textAlign = 'left';
  ctx.fillText(`◄ ${leftIsRisk ? def.riskLabel.toUpperCase() : def.safeLabel.toUpperCase()}`, 24, 52);

  ctx.fillStyle = leftIsRisk ? '#52C77C' : '#E8632B';
  ctx.textAlign = 'right';
  ctx.fillText(`${leftIsRisk ? def.safeLabel.toUpperCase() : def.riskLabel.toUpperCase()} ►`, 488, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 });

  const halfSpan = 5.4;
  const archH = 4.6;
  for (const sx of [-halfSpan, halfSpan]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, archH + 2.2, 8), postMat);
    post.position.set(sx, (archH - 2.2) * 0.5, 0);
    post.castShadow = true;
    group.add(post);

    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 0.65), stoneMat);
    footing.position.set(sx, -0.9, 0);
    group.add(footing);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), postMat);
    brace.position.set(sx - Math.sign(sx) * 0.45, archH - 0.55, 0);
    brace.rotation.z = Math.sign(sx) * 0.72;
    group.add(brace);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.8, 0.24, 0.24), postMat);
  beam.position.y = archH - 0.12;
  group.add(beam);

  const board = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.35, 0.12), boardMat);
  board.position.y = archH - 0.82;
  board.castShadow = true;
  group.add(board);

  return group;
}

export function createPuddleMesh(def: PuddleDef): THREE.Mesh {
  const geo = new THREE.CircleGeometry(1, 18);
  geo.rotateX(-Math.PI / 2);
  geo.scale(def.radiusX, 1, def.radiusZ);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x3b5868,
    roughness: 0.08,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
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
  hipOffsetXShift: number,
  hipY: number,
  hipZ: number,
  pedalX: number,
  pedalY: number,
  pedalZ: number,
): void {
  const hipX = leg.hipOffsetX + hipOffsetXShift;
  const footY = pedalY + 0.02;
  const footZ = pedalZ;

  const dy = footY - hipY;
  const dz = footZ - hipZ;
  const maxReach = THIGH_LEN + SHIN_LEN - 0.025;
  const minReach = 0.28;
  const dist = Math.max(minReach, Math.min(maxReach, Math.hypot(dy, dz)));

  const baseAngle = Math.atan2(dy, dz);
  const cosHip = (THIGH_LEN * THIGH_LEN + dist * dist - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * dist);
  const hipFlex = Math.acos(Math.max(-1, Math.min(1, cosHip)));

  const kneeAngle = baseAngle - hipFlex;
  const kneeY = hipY + Math.sin(kneeAngle) * THIGH_LEN;
  const kneeZ = hipZ + Math.cos(kneeAngle) * THIGH_LEN;
  const kneeX = hipX * 1.1;

  orientLimb(leg.thigh, hipX, hipY, hipZ, kneeX, kneeY, kneeZ);
  leg.knee.position.set(kneeX, kneeY, kneeZ);
  orientLimb(leg.shin, kneeX, kneeY, kneeZ, pedalX, footY + 0.02, footZ);
  leg.shoe.position.set(pedalX, pedalY, pedalZ);
}

/** 2-bone analytical arm IK keeping rider's gloved hands physically locked to moving handlebar grips! */
function solveArmIK(
  arm: ArmIKRig,
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
): void {
  _armVec.subVectors(target, shoulder);
  const rawDist = _armVec.length();
  const maxReach = UPPER_ARM_LEN + FOREARM_LEN - 0.015;
  const minReach = 0.16;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  if (rawDist > 0.0001) {
    _armVec.multiplyScalar(1 / rawDist);
  } else {
    _armVec.set(0, -1, 0);
  }

  const cosA = (UPPER_ARM_LEN * UPPER_ARM_LEN + d * d - FOREARM_LEN * FOREARM_LEN) / (2 * UPPER_ARM_LEN * d);
  const clampedCos = Math.max(-1, Math.min(1, cosA));
  const along = UPPER_ARM_LEN * clampedCos;
  const out = UPPER_ARM_LEN * Math.sqrt(Math.max(0, 1 - clampedCos * clampedCos));

  // Elbows flare slightly outward and slightly back (authentic aggressive MTB attack stance!)
  _armOrtho.set(arm.side * 0.85, -0.15, 0.5).normalize();
  const dot = _armOrtho.dot(_armVec);
  _armOrtho.addScaledVector(_armVec, -dot);
  if (_armOrtho.lengthSq() > 0.0001) _armOrtho.normalize();
  else _armOrtho.set(arm.side, 0, 0);

  _armElbow
    .copy(shoulder)
    .addScaledVector(_armVec, along)
    .addScaledVector(_armOrtho, out);

  orientLimb(arm.upper, shoulder.x, shoulder.y, shoulder.z, _armElbow.x, _armElbow.y, _armElbow.z);
  arm.elbow.position.copy(_armElbow);
  orientLimb(arm.forearm, _armElbow.x, _armElbow.y, _armElbow.z, target.x, target.y, target.z);
  arm.glove.position.copy(target);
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
  crashed = false,
  crashTimer = 0,
): void {
  rig.frontWheel.rotation.x = -wheelAngle;
  rig.rearWheel.rotation.x = -wheelAngle;

  const avgComp = (suspFront + suspRear) * 0.5;
  rig.bodyPivot.position.y = -avgComp * 0.13;
  rig.frontWheel.position.y = TIRE_OUTER_RADIUS - 0.9 + suspFront * 0.12;
  rig.rearWheel.position.y = TIRE_OUTER_RADIUS + suspRear * 0.11;

  rig.crankPivot.rotation.x = pedalPhase;
  rig.leftPedal.rotation.x = -pedalPhase;
  rig.rightPedal.rotation.x = -pedalPhase;

  const s = Math.sin(pedalPhase);
  const c = Math.cos(pedalPhase);

  const leftPedalY = BB_Y - CRANK_LENGTH * s;
  const leftPedalZ = BB_Z + CRANK_LENGTH * c;

  const rightPedalY = BB_Y + CRANK_LENGTH * s;
  const rightPedalZ = BB_Z - CRANK_LENGTH * c;

  const bobAmp = pedaling ? (sprinting ? 0.05 : 0.032) : 0;
  const swayAmp = pedaling ? (sprinting ? 0.04 : 0.02) : 0;
  const crouchDrop = targetTorsoTuck > 0.28 ? 0.08 : 0;
  const landingDrop = Math.max(0, avgComp - 0.32) * 0.14;
  const manualShiftZ = manualActive ? 0.14 : airborne ? 0.04 : 0;
  const cornerLeanX = -steerAngle * 0.2;
  const tailwhipLift = Math.sin(tailwhipAngle * 0.5) * 0.32;

  const alpha = 1 - Math.exp(-10 * dt);
  if (crashed) {
    const tumble = Math.min(1, (1.15 - crashTimer) * 2.8);
    const bounce = Math.sin(tumble * Math.PI * 2.2) * Math.exp(-tumble * 2.4) * 0.12;
    rig.pelvis.position.set(0.18 * tumble, 0.94 - 0.22 * tumble + bounce, 0.28 + 0.12 * tumble);
    rig.pelvis.rotation.z = 0.72 * tumble;
    rig.riderTorso.rotation.x += (-0.42 * tumble - rig.riderTorso.rotation.x) * alpha;
    rig.riderTorso.rotation.z += (0.55 * tumble - rig.riderTorso.rotation.z) * alpha;
    rig.riderTorso.rotation.y += (-0.45 * tumble - rig.riderTorso.rotation.y) * alpha;
    rig.riderHead.rotation.x += (0.38 * tumble - rig.riderHead.rotation.x) * alpha;
    rig.riderHead.rotation.y += (0.4 * tumble - rig.riderHead.rotation.y) * alpha;

    rig.bodyPivot.updateMatrixWorld(true);
    for (const arm of [rig.leftArmIK, rig.rightArmIK]) {
      _shoulderLocal.set(arm.side * 0.21, 0.32, -0.24);
      rig.riderTorso.localToWorld(_shoulderLocal);
      rig.bodyPivot.worldToLocal(_shoulderLocal);
      _noHandTarget.set(
        _shoulderLocal.x + arm.side * (0.48 + tumble * 0.18),
        _shoulderLocal.y + 0.08 + bounce,
        _shoulderLocal.z - 0.22,
      );
      solveArmIK(arm, _shoulderLocal, _noHandTarget);
    }
    solveLegIK(rig.leftLeg, 0.18 * tumble, 0.92 - 0.2 * tumble, 0.32, -0.22, leftPedalY + 0.08 * tumble, leftPedalZ + 0.14 * tumble);
    solveLegIK(rig.rightLeg, 0.18 * tumble, 0.92 - 0.2 * tumble, 0.32, 0.24, rightPedalY + 0.05 * tumble, rightPedalZ + 0.1 * tumble);
    return;
  }

  const hipY = 1.04 + Math.abs(s) * bobAmp - (sprinting ? 0.045 : crouchDrop) - landingDrop + tailwhipLift;
  const hipZ = 0.21 + (sprinting ? -0.04 : crouchDrop * 0.4) + manualShiftZ;
  rig.pelvis.position.set(s * swayAmp + cornerLeanX * 0.42, hipY, hipZ);
  rig.pelvis.rotation.z =
    (pedaling ? -s * (sprinting ? 0.08 : 0.04) : 0) +
    cornerLeanX * 0.5 -
    tabletopAngle * 0.24;

  const effTuck = noHanderActive ? -0.28 : manualActive ? -0.24 : targetTorsoTuck + landingDrop * 0.65;
  // Negative X-rotation leans forward (-Z) when pumping/sprinting; positive leans back for manual/no-hander!
  rig.riderTorso.rotation.x += (-effTuck - rig.riderTorso.rotation.x) * alpha;
  const targetTorsoZ =
    (pedaling ? s * (sprinting ? 0.07 : 0.035) : 0) +
    cornerLeanX * 0.78 -
    tabletopAngle * 0.36;
  rig.riderTorso.rotation.z += (targetTorsoZ - rig.riderTorso.rotation.z) * alpha;
  const targetTorsoY = whipAngle * 0.44 - steerAngle * 0.14 - tailwhipAngle * 0.18;
  rig.riderTorso.rotation.y += (targetTorsoY - rig.riderTorso.rotation.y) * alpha;

  // Dynamic head counter-pitch so rider ALWAYS looks ahead down the trail!
  const targetHeadPitch = -rig.riderTorso.rotation.x * 0.78 + 0.1;
  rig.riderHead.rotation.x += (targetHeadPitch - rig.riderHead.rotation.x) * alpha;
  rig.riderHead.rotation.y += (-steerAngle * 0.25 - rig.riderHead.rotation.y) * alpha;

  // Update bodyPivot matrix tree so 2-bone arm IK samples EXACT grip & shoulder world coords
  rig.bodyPivot.updateMatrixWorld(true);

  const solveOneArm = (arm: ArmIKRig, gripMarker: THREE.Object3D) => {
    _shoulderLocal.set(arm.side * 0.21, 0.32, -0.24);
    rig.riderTorso.localToWorld(_shoulderLocal);
    rig.bodyPivot.worldToLocal(_shoulderLocal);

    if (noHanderActive) {
      _noHandTarget.set(arm.side * 0.68, _shoulderLocal.y + 0.12, _shoulderLocal.z - 0.16);
      solveArmIK(arm, _shoulderLocal, _noHandTarget);
    } else {
      gripMarker.getWorldPosition(_gripWorld);
      _gripLocal.copy(_gripWorld);
      rig.bodyPivot.worldToLocal(_gripLocal);
      solveArmIK(arm, _shoulderLocal, _gripLocal);
    }
  };

  solveOneArm(rig.leftArmIK, rig.leftGripMarker);
  solveOneArm(rig.rightArmIK, rig.rightGripMarker);

  const pelvisShiftX = s * swayAmp + cornerLeanX * 0.42;
  solveLegIK(rig.leftLeg, pelvisShiftX, hipY - 0.02, hipZ, -0.145, leftPedalY + 0.01, leftPedalZ);
  solveLegIK(rig.rightLeg, pelvisShiftX, hipY - 0.02, hipZ, 0.145, rightPedalY + 0.01, rightPedalZ);
}

/** Articulated alpine spectator grounded cleanly at exact terrain height (zero box-people or floating feet!). */
export function createSpectatorMesh(
  x: number,
  y: number,
  z: number,
  yaw: number,
  jacketHex: number,
  phase = 0,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y - 0.22, z); // Slightly embedded base so boots never float on slopes
  group.rotation.y = yaw;

  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6be9a, roughness: 0.65 });
  const beanieMat = new THREE.MeshStandardMaterial({ color: phase > 3 ? 0xe8632b : 0xf6f1e7, roughness: 0.86 });

  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.66, 5, 8), pantsMat);
    leg.position.set(sx, 0.45, 0);
    leg.castShadow = true;
    group.add(leg);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.12, 4, 8), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(sx, 0.08, 0.04);
    group.add(boot);
  }

  // Sculpted alpine parka torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 6, 12), jacketMat);
  torso.scale.set(1.18, 1.0, 0.78);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  // Small backpack
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.22, 4, 8), pantsMat);
  pack.scale.set(1.1, 1.0, 0.55);
  pack.position.set(0, 1.2, -0.17);
  group.add(pack);

  // Head + knit beanie + pom-pom
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  head.position.y = 1.66;
  group.add(head);
  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    beanieMat,
  );
  beanie.position.y = 1.68;
  group.add(beanie);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), beanieMat);
  pom.position.y = 1.84;
  group.add(pom);

  // Resting left arm
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.36, 4, 8), jacketMat);
  leftArm.position.set(-0.27, 1.18, 0.02);
  leftArm.rotation.z = 0.22;
  group.add(leftArm);

  // Waving cheering right arm pivot
  const armPivot = new THREE.Group();
  armPivot.position.set(0.26, 1.38, 0);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.38, 4, 8), jacketMat);
  arm.position.y = 0.22;
  armPivot.add(arm);
  group.add(armPivot);

  group.userData.armPivot = armPivot;
  group.userData.baseY = y - 0.22;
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
  group.position.set(x, y, z);
  group.rotation.y = -yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: 0.5, metalness: 0.72 });
  // Deeply anchored steel post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8), postMat);
  post.position.y = 1.2;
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
  board.position.y = 3.0;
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

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x73756f,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.rockRoughness,
    roughness: 0.94,
    flatShading: true,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.woodRoughness,
    roughness: 0.92,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2f2622, roughness: 0.92, flatShading: true });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffa63a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe8632b, roughness: 0.55 });

  // Deep stone foundation plinth buried solidly into steep alpine slopes
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.0, 10.0, 6.6), stoneMat);
  base.position.y = -3.95;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.3, 5.2), timberMat);
  body.position.y = 2.65;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Overhanging pitched alpine shingle roof + ridge beam
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-4.5, 0);
  roofShape.lineTo(4.5, 0);
  roofShape.lineTo(0, 2.45);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 6.7, bevelEnabled: false });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 5.3;
  roof.castShadow = true;
  group.add(roof);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 6.95), timberMat);
  ridge.position.y = 6.5;
  group.add(ridge);

  // Stone chimney + cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.95), stoneMat);
  chimney.position.set(2.1, 5.5, -1.1);
  chimney.castShadow = true;
  group.add(chimney);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 1.22), roofMat);
  cap.position.set(2.1, 6.66, -1.1);
  group.add(cap);

  // Wooden front porch deck, stilts, balusters, handrail & posts
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.24, 2.15), timberMat);
  deck.position.set(0, 1.02, 3.55);
  deck.receiveShadow = true;
  group.add(deck);
  for (const sx of [-3.4, -1.5, 1.5, 3.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.95, 0.22), timberMat);
    post.position.set(sx, 2.49, 4.35);
    group.add(post);
    const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 10.2, 0.34), stoneMat);
    stilt.position.set(sx, -4.1, 4.35);
    group.add(stilt);
  }
  for (const railSide of [-1, 1]) {
    const rLeft = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.14), timberMat);
    rLeft.position.set(railSide * 2.45, 1.9, 4.35);
    group.add(rLeft);
    for (let b = -0.6; b <= 0.61; b += 0.4) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), timberMat);
      bal.position.set(railSide * 2.45 + b, 1.48, 4.35);
      group.add(bal);
    }
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.1, 0.16), roofMat);
  door.position.set(0, 2.05, 2.62);
  group.add(door);

  for (const wx of [-2.05, 2.05]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.18, 0.18), trimMat);
    frame.position.set(wx, 2.95, 2.62);
    group.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.88, 0.2), windowMat);
    pane.position.set(wx, 2.95, 2.63);
    group.add(pane);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.22), trimMat);
    mullionV.position.set(wx, 2.95, 2.64);
    group.add(mullionV);
  }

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

  // Buried base extending -1.2m into steep embankments
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), postMat);
  post.position.y = 0.5;
  post.castShadow = true;
  group.add(post);

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.78, 0.08), boardMat);
  board.position.y = 1.85;
  board.castShadow = true;
  group.add(board);

  return group;
}

/** Slope-conforming timber jump kicker matching EXACT physics curve (backY -> frontY + u^1.32 * height). */
export function createRampMesh(def: RampDef, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);
  group.rotation.y = -def.yaw;

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.woodRoughness,
    roughness: 0.9,
    metalness: 0.03,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.44,
    metalness: 0.1,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1d,
    roughness: 0.92,
  });

  const backY = def.backY ?? def.y;
  const frontY = def.frontY ?? def.y;
  const halfL = def.length * 0.5;
  const skirtDepth = 2.6; // Deeply buried skirt so ramp NEVER floats on downhill slopes!

  // Shape coordinates: X goes from -halfL (entry/back -> maps to +Z local) to +halfL (lip/front -> maps to -Z local)
  const shape = new THREE.Shape();
  const entryGround = backY - skirtDepth;
  const frontGround = frontY - skirtDepth;
  shape.moveTo(-halfL, entryGround);
  shape.lineTo(halfL, frontGround);
  shape.lineTo(halfL, frontY + def.height);
  const curveSteps = 14;
  for (let i = curveSteps - 1; i >= 0; i--) {
    const u = i / curveSteps;
    const sx = -halfL + u * def.length;
    const sy = backY + (frontY - backY) * u + Math.pow(u, 1.32) * def.height;
    shape.lineTo(sx, sy);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: def.width,
    bevelEnabled: false,
  });
  extrudeGeo.translate(0, 0, -def.width * 0.5);
  extrudeGeo.rotateY(Math.PI / 2); // +X -> -Z (forward downhill!)

  const rampMesh = new THREE.Mesh(extrudeGeo, woodMat);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // Side timber curb rails matching the exact launch curve
  for (const side of [-1, 1]) {
    const railPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const lz = halfL - u * def.length;
      const ly = backY + (frontY - backY) * u + Math.pow(u, 1.32) * def.height + 0.05;
      railPts.push([side * (def.width * 0.49), ly, lz]);
    }
    group.add(makeCurvedTube(railPts, 0.075, railMat, 12, 6));

    // Heavy buried vertical lip corner post
    const postH = def.height + skirtDepth + 0.1;
    const lipPost = new THREE.Mesh(new THREE.BoxGeometry(0.2, postH, 0.2), darkWoodMat);
    lipPost.position.set(side * (def.width * 0.47), frontY + def.height - postH * 0.5, -halfL + 0.14);
    group.add(lipPost);
  }

  // Painted orange chevron edge lip right at takeoff
  const lipStrip = new THREE.Mesh(new THREE.BoxGeometry(def.width + 0.1, 0.11, 0.24), railMat);
  lipStrip.position.set(0, frontY + def.height - 0.01, -halfL + 0.1);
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
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x676963, roughness: 0.95, flatShading: true });

  const postH = 4.9;
  const bury = 3.2; // Deeply buried footings so sloped terrain never floats a post!
  const span = def.halfWidth * 1.9;
  const postGeo = new THREE.CylinderGeometry(0.19, 0.26, postH + bury, 8);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, timberMat);
    post.position.set(side * span * 0.5, (postH - bury) * 0.5, 0);
    post.castShadow = true;
    group.add(post);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 3.6, 0.84), stoneMat);
    base.position.set(side * span * 0.5, -1.45, 0);
    group.add(base);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.16), braceMat);
    brace.position.set(side * (span * 0.5 - 0.48), postH - 0.58, 0);
    brace.rotation.z = side * 0.75;
    group.add(brace);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 0.3, 0.3), timberMat);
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
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x676963, roughness: 0.95, flatShading: true });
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
  const h = 5.9;

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, h + 3.0, 8), timberMat);
    post.position.set(side * span * 0.5, (h - 3.0) * 0.5, 0);
    post.castShadow = true;
    group.add(post);

    // Deep stone plinth beneath each hut so they never float on downhill terrain
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.0, 4.8), stoneMat);
    plinth.position.set(side * (span * 0.5 + 2.6), -1.8, 0);
    group.add(plinth);

    const hut = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 4.4), timberMat);
    hut.position.set(side * (span * 0.5 + 2.6), 1.4, 0);
    hut.castShadow = true;
    hut.receiveShadow = true;
    group.add(hut);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.85, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(side * (span * 0.5 + 2.6), 3.68, 0);
    roof.castShadow = true;
    group.add(roof);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.6, 0.44, 0.44), timberMat);
  beam.position.y = h - 0.1;
  beam.castShadow = true;
  group.add(beam);

  const banner = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.8, 1.75), bannerMat);
  banner.position.y = h - 1.15;
  group.add(banner);

  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.6, 1.1), lineMat);
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.y = 0.05;
  group.add(stripe);

  return group;
}

export function createFlagMeshes(flags: TrailFlagDef[]): THREE.Group {
  const group = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.042, 0.055, 2.3, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.9 });
  const clothGeo = new THREE.PlaneGeometry(0.84, 0.46);
  clothGeo.translate(0.42, 0, 0);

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

  flags.forEach((f, idx) => {
    const fg = new THREE.Group();
    fg.position.set(f.x, f.y, f.z);
    // Pole buried -0.6m into ground
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.55;
    fg.add(pole);

    const baseRotY = f.side > 0 ? 0.35 : Math.PI - 0.35;
    const cloth = new THREE.Mesh(clothGeo, f.colorIndex === 0 ? orangeMat : creamMat);
    cloth.position.y = 1.48;
    cloth.rotation.y = baseRotY;
    fg.add(cloth);

    fg.userData.baseRotY = baseRotY;
    fg.userData.phase = idx * 0.7;
    group.add(fg);
  });

  return group;
}

/** Sculpted stratified alpine granite boulder with beveled ridge planes and flat planted base. */
export function createDisplacedBoulderGeometry(seed = 1): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Layered geological strata + angular crag ridges (sculpting look)
    const strata = 0.08 * Math.sin(y * 7.5 + seed * 0.9);
    const ridgeA = 0.14 * (1 - Math.abs(Math.sin(x * 2.4 + z * 1.9 + seed)));
    const ridgeB = 0.11 * Math.cos(y * 2.9 - x * 2.1 - seed * 0.6);
    const n = 0.84 + strata + ridgeA + ridgeB;
    const ny = Math.max(-0.56, y * n * 0.86);
    pos.setXYZ(i, x * n, ny, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Procedural multi-blade alpine grass tuft for GPU wind-swayed meadow edge instancing. */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const blades = 4;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI + (b % 2) * 0.25;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const ox = (b - 1.5) * 0.09;
    const oz = ((b % 2) - 0.5) * 0.09;
    const w = 0.075;
    const h = 0.42 + (b % 3) * 0.11;
    const bend = 0.16 * (b % 2 === 0 ? 1 : -1);
    const base = b * 4;
    // Root pair
    positions.push(ox - cos * w, 0, oz - sin * w);
    positions.push(ox + cos * w, 0, oz + sin * w);
    // Tip pair (tapered & curved outward)
    positions.push(ox - cos * w * 0.18 + sin * bend, h, oz - sin * w * 0.18 - cos * bend);
    positions.push(ox + cos * w * 0.18 + sin * bend, h, oz + sin * w * 0.18 - cos * bend);
    uvs.push(0, 0, 1, 0, 0.2, 1, 0.8, 1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface WindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
}

/** GPU vertex wind-sway shader anchored strictly at roots (zero CPU cost, zero floating!). */
export function applyWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: WindUniforms,
  amplitude: number,
  baseY: number,
  heightSpan: number,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWindStrength;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float windH = clamp((position.y - ${baseY.toFixed(2)}) / ${heightSpan.toFixed(2)}, 0.0, 1.0);
      windH = windH * windH;
      vec3 instSeed = vec3(0.0);
      #ifdef USE_INSTANCING
        instSeed = instanceMatrix[3].xyz;
      #endif
      float phase = uTime * 1.65 + instSeed.x * 0.17 + instSeed.z * 0.13;
      float gust = sin(phase) + 0.45 * sin(phase * 2.3 + 1.1);
      transformed.x += gust * windH * ${amplitude.toFixed(3)} * uWindStrength;
      transformed.z += cos(phase * 0.85) * windH * ${(amplitude * 0.55).toFixed(3)} * uWindStrength;
      `,
    );
  };
}

/** Stacked alpine trail cairn (4 granite stones + painted orange trail blaze stone). */
export function createAlpineCairnMesh(
  x: number,
  y: number,
  z: number,
  yaw: number,
  textures: ProceduralTextureSet,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y - 0.12, z);
  g.rotation.y = yaw;
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x7e807b,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.rockRoughness,
    roughness: 0.94,
    flatShading: true,
  });
  const blazeMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.58,
  });
  const layers: Array<[number, number, number]> = [
    [0.52, 0.24, 0.12],
    [0.39, 0.2, 0.34],
    [0.28, 0.16, 0.52],
    [0.19, 0.13, 0.67],
    [0.12, 0.1, 0.79],
  ];
  layers.forEach(([r, h, ly], i) => {
    const stone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      i === 3 ? blazeMat : rockMat,
    );
    stone.scale.set(1.08, h / r, 0.96);
    stone.position.set((i % 2 === 0 ? 1 : -1) * 0.03, ly, 0);
    stone.rotation.y = i * 1.1;
    stone.castShadow = true;
    stone.receiveShadow = true;
    g.add(stone);
  });
  return g;
}

/** Stacked alpine cut spruce log pile beside chalet/checkpoints. */
export function createWoodpileMesh(
  x: number,
  y: number,
  z: number,
  yaw: number,
  textures: ProceduralTextureSet,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y - 0.08, z);
  g.rotation.y = yaw;
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    normalMap: textures.barkNormal,
    roughness: 0.94,
  });
  const endMat = new THREE.MeshStandardMaterial({ color: 0xc29a6c, roughness: 0.88 });
  const logGeo = new THREE.CylinderGeometry(0.14, 0.15, 2.2, 8);
  logGeo.rotateZ(Math.PI / 2);
  const rows: Array<[number, number[]]> = [
    [0.14, [-0.32, 0, 0.32]],
    [0.37, [-0.16, 0.16]],
    [0.59, [0]],
  ];
  rows.forEach(([ly, zs]) => {
    zs.forEach((lz) => {
      const m = new THREE.Mesh(logGeo, [barkMat, endMat, endMat]);
      m.position.set(0, ly, lz);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    });
  });
  // Side wooden retaining stakes
  for (const sx of [-0.9, 0.9]) {
    for (const sz of [-0.52, 0.52]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 5), barkMat);
      st.position.set(sx, 0.38, sz);
      g.add(st);
    }
  }
  return g;
}

export function createMountainSkyDome(
  zenithHex: string,
  midHex: string,
  horizonHex: string,
  overcast = false,
  nightMode = false,
): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(900, 32, 20);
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
      cloudCoverage: { value: nightMode ? 0.22 : overcast ? 0.72 : 0.42 },
      starStrength: { value: nightMode ? 1.0 : 0.0 },
      uTime: { value: 0 },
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
      uniform float cloudCoverage;
      uniform float starStrength;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.07;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.34, h));
        col = mix(col, topColor, smoothstep(0.22, 0.88, h));

        // Layered procedural drifting alpine cumulus clouds
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.4 + vec2(uTime * 0.012, uTime * 0.005);
          float c = fbm(cloudUv);
          float mask = smoothstep(0.84 - cloudCoverage * 0.45, 0.96 - cloudCoverage * 0.25, c);
          mask *= smoothstep(0.03, 0.24, dir.y);
          vec3 cloudLit = mix(vec3(0.76, 0.80, 0.85), vec3(1.0, 0.95, 0.88), sunStrength);
          if (starStrength > 0.5) cloudLit = vec3(0.16, 0.22, 0.32);
          col = mix(col, cloudLit, mask * 0.62);
        }

        // Crisp twinkling alpine night stars
        if (starStrength > 0.01 && dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 140.0);
          float sr = hash21(starUv);
          if (sr > 0.992) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.5 + sr * 600.0);
            col += vec3(0.85, 0.92, 1.0) * twinkle * starStrength * smoothstep(0.08, 0.38, dir.y);
          }
        }

        // Mie atmospheric sun halo + solar disc
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.84, 0.62) * pow(sunDot, 12.0) * 0.34 * sunStrength;
        col += vec3(1.0, 0.96, 0.85) * pow(sunDot, 220.0) * 0.85 * sunStrength;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Discontinuous red/white & blue/white DH race course tape stopping cleanly at bridges! */
export function createCourseTapeRibbon(
  segmentsLeft: THREE.Vector3[][],
  segmentsRight: THREE.Vector3[][],
  tapeTextureRed: THREE.CanvasTexture,
  tapeTextureBlue: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  const stakeMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92 });
  const stakeGeo = new THREE.CylinderGeometry(0.04, 0.052, 1.9, 5);

  const buildSegs = (segs: THREE.Vector3[][], tex: THREE.CanvasTexture) => {
    const tapeMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    for (const pts of segs) {
      if (pts.length < 2) continue;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const h = 0.072;
      let dist = 0;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i > 0) dist += p.distanceTo(pts[i - 1]);
        positions.push(p.x, p.y + 0.86 + h, p.z);
        positions.push(p.x, p.y + 0.86 - h, p.z);
        const u = dist * 0.42;
        uvs.push(u, 1, u, 0);

        if (i > 0) {
          const b = (i - 1) * 2;
          indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }

        // Stake buried -0.6m underground so it never floats on slopes
        const stake = new THREE.Mesh(stakeGeo, stakeMat);
        stake.position.set(p.x, p.y + 0.1, p.z);
        group.add(stake);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, tapeMat));
    }
  };

  buildSegs(segmentsLeft, tapeTextureRed);
  buildSegs(segmentsRight, tapeTextureBlue);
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

/** Graceful sculpted alpine stag (zero boxy cubes!). */
export function createDeerMesh(phase = 0): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x8b623c, roughness: 0.86 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xd0b892, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2f2116, roughness: 0.82 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xf2ebe0, roughness: 0.9 });

  // Organic rounded torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.72, 6, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.95, 1.0, 0.92);
  body.position.set(0, 0.94, 0);
  body.castShadow = true;
  g.add(body);

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.56, 5, 10), bellyMat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 0.82, 0);
  g.add(belly);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), tailMat);
  tail.rotation.x = -Math.PI * 0.65;
  tail.position.set(0, 0.96, -0.56);
  g.add(tail);

  // Tapered legs with dark hooves anchored below origin to stay planted on slopes
  for (const [lx, lz] of [[-0.14, 0.34], [0.14, 0.34], [-0.14, -0.34], [0.14, -0.34]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.026, 0.96, 8), coatMat);
    leg.position.set(lx, 0.34, lz);
    leg.castShadow = true;
    g.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.08, 6), darkMat);
    hoof.position.set(lx, -0.1, lz);
    g.add(hoof);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.08, 0.4);
  headPivot.name = 'deerHead';

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.52, 10), coatMat);
  neck.position.set(0, 0.2, 0.1);
  neck.rotation.x = 0.42;
  headPivot.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), coatMat);
  skull.scale.set(0.88, 0.92, 1.15);
  skull.position.set(0, 0.42, 0.24);
  headPivot.add(skull);

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 4, 8), coatMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.39, 0.36);
  headPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), darkMat);
  nose.position.set(0, 0.4, 0.46);
  headPivot.add(nose);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.11, 4, 6), coatMat);
    ear.position.set(sx * 0.11, 0.5, 0.19);
    ear.rotation.z = sx * -0.65;
    headPivot.add(ear);

    // Branched curved stag antlers
    headPivot.add(
      makeCurvedTube(
        [
          [sx * 0.06, 0.5, 0.2],
          [sx * 0.14, 0.65, 0.14],
          [sx * 0.22, 0.78, 0.18],
        ],
        0.015,
        darkMat,
        6,
        5,
      ),
    );
    headPivot.add(
      makeStraightTube([sx * 0.13, 0.63, 0.15], [sx * 0.17, 0.72, 0.28], 0.012, 0.008, darkMat, 5),
    );
  }
  g.add(headPivot);
  g.userData.phase = phase;
  return g;
}

/** Mountain creek flowing right underneath a bridge gorge bed with animated normal-mapped ripples & foam banks. */
export function createStreamRibbon(
  x: number,
  y: number,
  z: number,
  width: number,
  yaw: number,
  waterNormal?: THREE.Texture,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, 6.4, 12, 4);
  const pos = geo.attributes.position;
  const colors: number[] = [];
  const deepCol = new THREE.Color(0x286f94);
  const foamCol = new THREE.Color(0xbce4f2);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const edge = Math.min(1, Math.abs(py) / 2.65);
    tmp.copy(deepCol).lerp(foamCol, edge * edge * 0.72);
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    normalMap: waterNormal ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    transparent: true,
    opacity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = yaw;
  mesh.position.set(x, y, z);
  return mesh;
}

/** Winding alpine side river ribbon OR shallow fordable stream crossing across the dirt trail. */
export function createRiverRibbon(
  rv: RiverDef,
  trackId: TrackId,
  waterNormal?: THREE.Texture,
): THREE.Mesh {
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.09,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    normalMap: waterNormal ?? null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    transparent: true,
    opacity: rv.isCrossing ? 0.72 : 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  if (rv.isCrossing) {
    const midZ = (rv.startZ + rv.endZ) * 0.5;
    const lenZ = Math.abs(rv.startZ - rv.endZ);
    const segX = 12;
    const segZ = 5;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const deep = new THREE.Color(0x2d7ba0);
    const foam = new THREE.Color(0xd2eef7);
    const tmp = new THREE.Color();

    for (let zi = 0; zi <= segZ; zi++) {
      const v = zi / segZ;
      const z = rv.startZ - v * lenZ;
      const cx = getTrackCenterX(z, trackId);
      const bankFade = Math.sin(v * Math.PI);
      for (let xi = 0; xi <= segX; xi++) {
        const u = xi / segX;
        const ox = (u - 0.5) * rv.width * 2.2;
        const x = cx + ox;
        const h = getTerrainHeight(x, z, trackId).height;
        positions.push(x, h + 0.06, z);
        uvs.push(u * 2.2, v * 1.4);
        tmp.copy(deep).lerp(foam, (1 - bankFade) * 0.82);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
    const stride = segX + 1;
    for (let zi = 0; zi < segZ; zi++) {
      for (let xi = 0; xi < segX; xi++) {
        const a = zi * stride + xi;
        const b = a + 1;
        const c = (zi + 1) * stride + xi;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.isRiver = true;
    mesh.userData.midZ = midZ;
    return mesh;
  }

  // Long meandering valley river hugging the sculpted riverbed beside the trail
  const totalLen = Math.abs(rv.startZ - rv.endZ);
  const segZ = Math.max(12, Math.round(totalLen / 7.5));
  const segX = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const deep = new THREE.Color(0x1f6d94);
  const midCol = new THREE.Color(0x3a95ba);
  const foam = new THREE.Color(0xcdeaf6);
  const tmp = new THREE.Color();

  for (let zi = 0; zi <= segZ; zi++) {
    const v = zi / segZ;
    const z = rv.startZ - v * totalLen;
    const cx = getTrackCenterX(z, trackId);
    const meander = Math.sin(z * 0.045 + rv.id * 1.9) * 1.25;
    const riverCenter = cx + rv.side * (rv.sideOffset + meander);
    const edgeTaper = Math.sin(v * Math.PI);
    const waterLevel = getTerrainHeight(riverCenter, z, trackId).height + 0.56;
    const chF = getRiverChannelFactor(riverCenter, z, trackId);
    const finalLevel = chF > 0.05 ? waterLevel : waterLevel - 0.35;
    const halfW = rv.width * (0.48 + 0.14 * edgeTaper);

    for (let xi = 0; xi <= segX; xi++) {
      const u = xi / segX;
      const dx = (u - 0.5) * 2 * halfW;
      const x = riverCenter + dx;
      positions.push(x, finalLevel, z);
      uvs.push(u * 1.5, v * (totalLen / 18));
      const edge = Math.abs(u - 0.5) * 2;
      tmp.copy(deep).lerp(midCol, edge * 0.65).lerp(foam, Math.pow(edge, 2.2) * 0.8);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }
  const stride = segX + 1;
  for (let zi = 0; zi < segZ; zi++) {
    for (let xi = 0; xi < segX; xi++) {
      const a = zi * stride + xi;
      const b = a + 1;
      const c = (zi + 1) * stride + xi;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.isRiver = true;
  return mesh;
}

/** Sunlit alpine bike workshop / interactive 3D Garage turntable showroom stage. */
export function createGarageStageMesh(textures: ProceduralTextureSet): {
  group: THREE.Group;
  turntable: THREE.Group;
} {
  const group = new THREE.Group();
  const turntable = new THREE.Group();
  group.add(turntable);

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x262c2b,
    roughness: 0.78,
    metalness: 0.14,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.woodRoughness,
    roughness: 0.84,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2123,
    roughness: 0.42,
    metalness: 0.82,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe8632b,
    roughness: 0.45,
    metalness: 0.2,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xe8e0d2,
    roughness: 0.75,
  });

  // Wide matte workshop concrete floor
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.14;
  floor.receiveShadow = true;
  group.add(floor);

  // Slatted timber circular showroom turntable pedestal
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.52, 0.14, 48), darkMetalMat);
  baseRing.position.y = -0.07;
  baseRing.receiveShadow = true;
  turntable.add(baseRing);

  const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.26, 0.03, 48), woodMat);
  topDeck.position.y = -0.005;
  topDeck.receiveShadow = true;
  turntable.add(topDeck);

  // Accent rim ring + rear wheel showroom chock stand cradling the tire
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.032, 10, 64), accentMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.012;
  turntable.add(rimRing);

  const matCarpet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.018, 2.45), new THREE.MeshStandardMaterial({ color: 0x1a201e, roughness: 0.96 }));
  matCarpet.position.set(0, 0.012, 0);
  matCarpet.receiveShadow = true;
  turntable.add(matCarpet);

  // Wheel chock stand holding rear wheel cleanly
  for (const sx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.56), darkMetalMat);
    leg.position.set(sx, 0.035, 0.62);
    turntable.add(leg);
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 0.04), darkMetalMat);
    upright.position.set(sx, 0.19, 0.88);
    upright.rotation.x = 0.18;
    turntable.add(upright);
  }
  const chockBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), accentMat);
  chockBar.position.set(0, 0.34, 0.85);
  turntable.add(chockBar);

  // Curved timber workshop backdrop wall (leaves front/sides wide open for 360° orbit!)
  const wallGeo = new THREE.CylinderGeometry(7.2, 7.2, 5.2, 32, 1, true, Math.PI * 0.68, Math.PI * 0.64);
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    roughness: 0.9,
    color: 0x7e6a56,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.set(0, 2.46, 0);
  group.add(wall);

  // Painted atelier horizontal stripe along the backdrop wall
  const stripeGeo = new THREE.CylinderGeometry(7.14, 7.14, 0.22, 32, 1, true, Math.PI * 0.72, Math.PI * 0.56);
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8632b, roughness: 0.65, side: THREE.BackSide });
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.position.set(0, 1.55, 0);
  group.add(stripe);

  // Workshop props behind the turntable: workbench table, spare MTB tires, tool chest
  const bench = new THREE.Group();
  bench.position.set(-2.9, -0.14, -4.1);
  bench.rotation.y = 0.42;
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.75), woodMat);
  benchTop.position.y = 0.92;
  benchTop.castShadow = true;
  bench.add(benchTop);
  for (const [lx, lz] of [[-0.98, -0.3], [0.98, -0.3], [-0.98, 0.3], [0.98, 0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.92, 0.07), darkMetalMat);
    leg.position.set(lx, 0.46, lz);
    bench.add(leg);
  }
  const toolBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.34), accentMat);
  toolBox.position.set(-0.55, 1.13, -0.12);
  bench.add(toolBox);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), creamMat);
  bottle.position.set(0.35, 1.08, -0.1);
  bench.add(bottle);
  const helmetDisplay = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf4c94e, roughness: 0.25 }));
  helmetDisplay.position.set(0.75, 1.12, -0.08);
  bench.add(helmetDisplay);
  group.add(bench);

  // Stacked spare MTB tires on the right side
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: 0.92 });
  for (let i = 0; i < 3; i++) {
    const spare = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.068, 10, 22), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(3.2 + i * 0.04, -0.07 + i * 0.145, -3.5);
    spare.castShadow = true;
    group.add(spare);
  }
  const leanWheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.068, 10, 24), tireMat);
  leanWheel.position.set(3.9, 0.22, -3.2);
  leanWheel.rotation.y = -0.5;
  leanWheel.rotation.x = -0.22;
  group.add(leanWheel);

  // Overhead studio gantry light bar framing the bike cleanly
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x171c1d, roughness: 0.4, metalness: 0.85 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 0.12), gantryMat);
  bar.position.set(0, 3.85, -1.2);
  group.add(bar);
  const lampStrip = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.05, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xfff0d4 }),
  );
  lampStrip.position.set(0, 3.78, -1.2);
  group.add(lampStrip);

  // Dedicated showroom studio lighting reflecting off bike clearcoat frame
  const keySpot = new THREE.SpotLight(0xfff1d8, 22, 16, Math.PI * 0.32, 0.55, 1.35);
  keySpot.position.set(1.8, 4.6, 3.2);
  keySpot.target.position.set(0, 0.85, 0);
  group.add(keySpot, keySpot.target);

  const rimLight = new THREE.PointLight(0x7cc4ff, 9.5, 12, 1.6);
  rimLight.position.set(-2.8, 2.2, -2.8);
  group.add(rimLight);

  const fillLight = new THREE.PointLight(0xffcb94, 5.5, 11, 1.6);
  fillLight.position.set(2.9, 1.3, 1.8);
  group.add(fillLight);

  return { group, turntable };
}

/** Narrow elevated wooden plank catwalk (skinny) hugging exact terrain height + height blend. */
export function createSkinnyMesh(
  sk: SkinnyDef,
  trackId: TrackId,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.woodRoughness,
    roughness: 0.9,
  });
  const postMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    color: 0x5c4430,
    roughness: 0.94,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8632b, roughness: 0.65 });

  const totalLen = Math.abs(sk.startZ - sk.endZ);
  const segs = Math.max(18, Math.round(totalLen / 1.4));
  const hw = sk.width * 0.5;
  const slatGeo = new THREE.BoxGeometry(sk.width, 0.08, totalLen / segs + 0.04);
  const postGeo = new THREE.CylinderGeometry(0.06, 0.075, 1.15, 7);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = sk.startZ - t * totalLen;
    const cx = getTrackCenterX(z, trackId);
    const slopeDxDz = (getTrackCenterX(z - 1.0, trackId) - getTrackCenterX(z + 1.0, trackId)) * 0.5;
    const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));
    const sx = cx + sk.sideOffset * perpScale;
    const baseY = getTerrainHeight(sx, z, trackId).height;
    const blendIn = smoothstep(sk.startZ, sk.startZ - 2.6, z);
    const blendOut = smoothstep(sk.endZ, sk.endZ + 2.6, z);
    const deckY = baseY + sk.height * blendIn * blendOut;

    const zAhead = z - 0.8;
    const cxA = getTrackCenterX(zAhead, trackId);
    const yaw = Math.atan2(cxA - cx, 0.8);

    const slat = new THREE.Mesh(slatGeo, i === 0 || i === segs ? trimMat : deckMat);
    slat.position.set(sx, deckY - 0.03, z);
    slat.rotation.y = -yaw;
    slat.castShadow = true;
    slat.receiveShadow = true;
    group.add(slat);

    if (i > 1 && i < segs - 1 && i % 4 === 0) {
      for (const side of [-1, 1] as const) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(sx + side * (hw - 0.14) * Math.cos(yaw), deckY - 0.55, z + side * (hw - 0.14) * Math.sin(yaw));
        group.add(post);
      }
    }
  }
  return group;
}

/** 3D gnarled bark roots protruding subtly across root-garden trail sections. */
export function createRootGardenMeshes(
  zone: SurfaceZoneDef,
  trackId: TrackId,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const rootMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    normalMap: textures.barkNormal,
    color: 0x5c422c,
    roughness: 0.94,
  });

  const step = 4.6;
  let idx = 0;
  for (let z = zone.startZ - 2; z >= zone.endZ + 2; z -= step) {
    idx++;
    const cx = getTrackCenterX(z, trackId);
    const skew = Math.sin(idx * 2.13) * 1.3;
    const halfSpan = 2.6 + (idx % 3) * 0.55;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 6; s++) {
      const u = s / 6;
      const rx = cx + (u - 0.5) * halfSpan * 2;
      const rz = z + (u - 0.5) * skew + Math.sin(u * Math.PI * 2 + idx) * 0.35;
      const ry = getTerrainHeight(rx, rz, trackId).height;
      const arch = Math.sin(u * Math.PI) * (0.055 + (idx % 2) * 0.025);
      pts.push(new THREE.Vector3(rx, ry + arch - 0.02, rz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 12, 0.055 + (idx % 2) * 0.015, 6, false);
    const mesh = new THREE.Mesh(geo, rootMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Cascading alpine waterfall ribbon with cliff rock lip & rising base mist planes. */
export function createWaterfallMesh(
  wf: WaterfallDef,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(wf.x, wf.y, wf.z);
  group.rotation.y = wf.yaw;

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x626660,
    roughness: 0.94,
    flatShading: true,
  });
  const cliff = new THREE.Mesh(new THREE.BoxGeometry(wf.width + 3.2, wf.height + 2.4, 2.8), rockMat);
  cliff.position.set(0, wf.height * 0.5 - 0.5, -1.65);
  group.add(cliff);

  const wfNorm = textures.waterNormal.clone();
  wfNorm.needsUpdate = true;
  wfNorm.wrapS = THREE.RepeatWrapping;
  wfNorm.wrapT = THREE.RepeatWrapping;
  wfNorm.repeat.set(1.4, 3.2);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x93d6ee,
    normalMap: wfNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const sheetGeo = new THREE.PlaneGeometry(wf.width, wf.height, 4, 10);
  const pos = sheetGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const t = (py + wf.height * 0.5) / wf.height; // 0 bottom, 1 top
    pos.setZ(i, Math.sin(t * Math.PI * 0.5) * -0.45 + (1 - t) * 0.65);
  }
  sheetGeo.computeVertexNormals();
  const sheet = new THREE.Mesh(sheetGeo, waterMat);
  sheet.position.set(0, wf.height * 0.5, 0);
  sheet.userData.isWaterfall = true;
  group.add(sheet);

  // Rising mist cloud at waterfall plunge pool
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xedf8fc,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const mist = new THREE.Mesh(new THREE.CircleGeometry(wf.width * (0.65 + i * 0.18), 14), mistMat);
    mist.position.set((i - 1) * wf.width * 0.3, 1.3 + i * 0.45, 0.9 + i * 0.35);
    mist.userData.isMist = true;
    mist.userData.mistPhase = i * 1.8;
    group.add(mist);
  }

  return group;
}

/** Alpine wooden warning sign posted ~34m upstream before bridges, fords, and forks. */
export function createWarningSignMesh(def: WarningSignDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y - 0.15, def.z);
  group.rotation.y = -def.yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x563f2a, roughness: 0.92 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.2, 8), postMat);
  post.position.y = 1.05;
  post.castShadow = true;
  group.add(post);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const isFord = def.kind === 'ford';
  const isFork = def.kind === 'fork';
  ctx.fillStyle = isFord ? '#1A5E82' : isFork ? '#20312A' : '#B86A1E';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#F6F1E7';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#F6F1E7';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = isFord ? '≈ GUÉ' : isFork ? 'Y FOURCHE' : 'PONT';
  ctx.fillText(label, 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.74, 0.08),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
  );
  board.position.y = 1.98;
  board.castShadow = true;
  group.add(board);

  return group;
}
