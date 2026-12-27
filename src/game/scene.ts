import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AlpineAudioEngine } from './audio';
import { BIKE_PRESETS, DEFAULT_BIKE_CUSTOMIZATION } from './bikes';
import {
  DEFAULT_GAMEPAD_SETTINGS,
  GamepadMapper,
} from './gamepad';
import {
  applyBikeCustomization,
  applyBikeMud,
  applyWindSwayShader,
  createAlpineCairnMesh,
  createBikeRiderRig,
  createBonusGateMesh,
  createBridgeStructure,
  createCheckpointArch,
  createChevronSignMesh,
  createCourseTapeRibbon,
  createCourseTapeTexture,
  createDeerMesh,
  createDisplacedBoulderGeometry,
  createFinishArch,
  createFlagMeshes,
  createForkSignMesh,
  createGarageStageMesh,
  createGhostRiderMesh,
  createGrassTuftGeometry,
  createMountainSkyDome,
  createPuddleMesh,
  createRadarBoardMesh,
  createRampMesh,
  createRiverRibbon,
  createRootGardenMeshes,
  createSkinnyMesh,
  createSpectatorMesh,
  createSummitChalet,
  createWarningSignMesh,
  createWaterfallMesh,
  createWoodpileMesh,
  updateBikeRigPose,
  type BikeRig,
  type RadarBoardHandle,
  type WindUniforms,
} from './models';
import { createInitialBikeState, FLOW_WINDOW, respawnAtCheckpoint, stepBikePhysics } from './physics';
import { DEFAULT_GRAPHICS_SETTINGS } from './settings';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  buildTrackData,
  calculateMedal,
  formatDelta,
  generateGoldPaceGhost,
  getBridgeAtZ,
  getBridgeGorgeFactor,
  getGroundInfo,
  getRiverChannelFactor,
  getSurfaceZoneAtZ,
  getTerrainHeight,
  getTrackCenterX,
  getTrackElevation,
  getTrackTangentYaw,
  getTrailHalfWidth,
  SUMMIT_CHALET_POS,
} from './tracks';
import type {
  BikeCustomization,
  BikeState,
  CameraViewMode,
  GamePhase,
  GamepadSettings,
  GamepadStatus,
  GhostSample,
  GraphicsSettings,
  InputState,
  LiveHudState,
  RunSnapshot,
  SavedTrackRecord,
  SimEvent,
  ToastMessage,
  TrackData,
  TrackId,
  WeatherMode,
} from './types';

export interface SceneCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onRunEnd: (snapshot: RunSnapshot) => void;
  onHudUpdate: (hud: LiveHudState) => void;
  onDiscreteUpdate: (payload: {
    crashes: number;
    checkpointIndex: number;
    cameraMode: CameraViewMode;
    weather: WeatherMode;
  }) => void;
  onToast: (toast: ToastMessage) => void;
  onContextError: () => void;
  onGamepadStatusChange: (status: GamepadStatus) => void;
  onToggleGarage?: () => void;
  onCloseModals?: () => boolean;
  onConfirmModal?: () => void;
  onGamepadNav?: (dir: 'up' | 'down' | 'left' | 'right') => void;
  onGamepadConfirm?: () => boolean;
  getTrackRecord: (trackId: TrackId) => SavedTrackRecord | null;
  saveTrackRecord: (trackId: TrackId, record: SavedTrackRecord) => boolean;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_COUNT = 110;
const RIPPLE_COUNT = 16;
const RAIN_COUNT = 180;
const LEAF_COUNT = 75;
const TIRE_MARK_COUNT = 220;
const BIRD_COUNT = 5;
const WEATHER_ORDER: WeatherMode[] = ['clear', 'mist', 'dusk', 'rain', 'night'];

export class DownhillGameEngine {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private skyDome: THREE.Mesh | null = null;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private worldGroup = new THREE.Group();
  private textures!: ProceduralTextureSet;
  private bikeRig!: BikeRig;
  private ghostMesh!: THREE.Group;
  private audio = new AlpineAudioEngine();
  private gamepad = new GamepadMapper();
  private gamepadSettings: GamepadSettings = { ...DEFAULT_GAMEPAD_SETTINGS };
  private graphicsSettings: GraphicsSettings = { ...DEFAULT_GRAPHICS_SETTINGS };
  private lastGamepadConnected = false;
  private lastGamepadName = '';
  private gamepadRebinding = false;
  private bikeCustom: BikeCustomization = { ...DEFAULT_BIKE_CUSTOMIZATION };

  private trackId: TrackId = 'pins';
  private track!: TrackData;
  private bike!: BikeState;
  private phase: GamePhase = 'title';
  private freeRideMode = false;
  private photoMode = false;
  private photoYaw = 0.65;
  private photoPitch = 0.25;
  private photoDist = 6.2;
  private cameraMode: CameraViewMode = 'tps';
  private weather: WeatherMode = 'clear';
  private isSoftwareGl = false;
  private modalOpen = false;
  private garageMode = false;
  private garageStageGroup: THREE.Group | null = null;
  private garageTurntable: THREE.Group | null = null;
  private garageTurntableAngle = 0;
  private garageYaw = 0.62;
  private garagePitch = 0.2;
  private garageDist = 3.85;
  private garageTargetY = 0.96;
  private garageAutoSpin = true;
  private garageLastDragMs = 0;
  private garageSavedBg: THREE.Color | null = null;
  private garageSavedFog: THREE.Fog | THREE.FogExp2 | null = null;
  private garageSavedSunPos = new THREE.Vector3();
  private garageSavedSunInt = 2.3;
  private garageSavedHemiInt = 0.95;
  private garageSavedCamFov = 58;
  private flagsGroup: THREE.Group | null = null;
  private birdsGroup = new THREE.Group();
  private spectators: THREE.Group[] = [];
  private deerList: THREE.Group[] = [];
  private aiRiders: Array<{ rig: BikeRig; z: number; laneOffset: number; speed: number; phase: number }> = [];
  private streamMeshes: THREE.Mesh[] = [];
  private waterfallSheets: THREE.Mesh[] = [];
  private waterfallMists: THREE.Mesh[] = [];
  private leafMesh!: THREE.InstancedMesh;
  private leafData: Float32Array = new Float32Array(LEAF_COUNT * 4);
  private headlamp!: THREE.PointLight;
  private dayClock = 0;
  private radarBoards: RadarBoardHandle[] = [];
  private racingLineGroup: THREE.Group | null = null;
  private terrainMat: THREE.MeshStandardMaterial | null = null;
  private bridgeDeckMats: THREE.MeshStandardMaterial[] = [];
  private fogWisps: THREE.Mesh[] = [];
  private windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };
  private wetness = 0;
  private mudAmount = 0;
  private touchSteer: number | undefined = undefined;
  private rippleSpawnCooldown = 0;

  // Ghost replay recording & playback
  private activeGhostSamples: GhostSample[] = [];
  private usingGoldGhost = false;
  private currentGhostProgress: number | null = null;
  private recordGhostSamples: GhostSample[] = [];
  private lastGhostSampleTime = -1;
  private targetSplits: number[] | null = null;

  // Persistent tire marks ring buffer
  private tireMarkMesh!: THREE.InstancedMesh;
  private tireMarkCursor = 0;
  private lastTireMarkZ = 0;

  // Pooled particles (dirt, mud, water, sparks), ripples & rain streaks
  private particleMesh!: THREE.InstancedMesh;
  private particles: DustParticle[] = [];
  private particleCursor = 0;
  private rippleMesh!: THREE.InstancedMesh;
  private ripples: Array<{ active: boolean; x: number; y: number; z: number; age: number; maxAge: number }> = [];
  private rippleCursor = 0;
  private rainMesh!: THREE.InstancedMesh;
  private rainPositions: Float32Array = new Float32Array(RAIN_COUNT * 3);

  private input: InputState = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    frontBrake: false,
    sprint: false,
    pump: false,
    manual: false,
    tabletop: false,
    barspinPressed: false,
    jumpHeld: false,
    jumpPressed: false,
  };
  private mergedInput: InputState = { ...this.input };

  private keySet = new Set<string>();
  private frameId = 0;
  private lastTimeMs = 0;
  private tourTime = 0;
  private toastId = 0;
  private lastHudPushMs = 0;
  private lastCrashReported = -1;
  private lastCpReported = -1;
  private disposed = false;

  // Zero-GC scratch math objects
  private readonly _camPos = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _desiredCamPos = new THREE.Vector3();
  private readonly _desiredCamTarget = new THREE.Vector3();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _vec3 = new THREE.Vector3();
  private readonly _scale3 = new THREE.Vector3();
  private readonly _quat = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler();
  private readonly _color = new THREE.Color();
  private readonly _mudColor = new THREE.Color(0x523724);
  private readonly _dirtColor = new THREE.Color(0xd9b38c);
  private readonly _waterColor = new THREE.Color(0x9fd3e8);
  private readonly _sparkColor = new THREE.Color(0xffe19c);
  private readonly _events: SimEvent[] = [];

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialTrack: TrackId,
    initialBike: BikeCustomization,
    initialGamepad: GamepadSettings,
    callbacks: SceneCallbacks,
  ) {
    this.container = container;
    this.trackId = initialTrack;
    this.bikeCustom = { ...initialBike };
    this.gamepadSettings = { ...initialGamepad };
    this.callbacks = callbacks;

    try {
      this.initRenderer();
      this.initScene();
      applyBikeCustomization(this.bikeRig, this.bikeCustom);
      this.loadTrack(initialTrack);
      this.bindEvents();
      this.lastTimeMs = performance.now();
      this.scheduleNextFrame();
    } catch {
      callbacks.onContextError();
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextError();
    });
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, w / Math.max(1, h), 0.16, 1100);

    this.hemiLight = new THREE.HemisphereLight('#9DC0DE', '#5A4A35', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE0B0', 2.3);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.radius = 2.6;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#A9CBEB', 0.65);
    this.rimLight.position.set(-18, 22, 24);
    this.scene.add(this.rimLight);

    this.scene.add(this.worldGroup);

    this.bikeRig = createBikeRiderRig(this.textures);
    this.scene.add(this.bikeRig.root);

    this.ghostMesh = createGhostRiderMesh();
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    // Pooled InstancedMesh for dirt/mud/spark particles
    const partGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._mat4.makeScale(0, 0, 0);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particleMesh.setMatrixAt(i, this._mat4);
      this.particleMesh.setColorAt(i, this._dirtColor);
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        color: this._dirtColor.clone(),
      });
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Pooled InstancedMesh tire tracks laid into dirt/mud
    const markGeo = new THREE.PlaneGeometry(0.28, 0.95);
    markGeo.rotateX(-Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    this.tireMarkMesh = new THREE.InstancedMesh(markGeo, markMat, TIRE_MARK_COUNT);
    this.tireMarkMesh.frustumCulled = false;
    this._mat4.makeScale(0, 0, 0);
    for (let i = 0; i < TIRE_MARK_COUNT; i++) {
      this.tireMarkMesh.setMatrixAt(i, this._mat4);
      this.tireMarkMesh.setColorAt(i, this._mudColor);
    }
    this.tireMarkMesh.instanceMatrix.needsUpdate = true;
    if (this.tireMarkMesh.instanceColor) this.tireMarkMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.tireMarkMesh);

    // Pooled expanding surface ripple rings for shallow river crossings & puddles
    const rippleGeo = new THREE.RingGeometry(0.32, 0.48, 22);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xe6f6fc,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.rippleMesh = new THREE.InstancedMesh(rippleGeo, rippleMat, RIPPLE_COUNT);
    this.rippleMesh.frustumCulled = false;
    this._mat4.makeScale(0, 0, 0);
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      this.rippleMesh.setMatrixAt(i, this._mat4);
      this.ripples.push({ active: false, x: 0, y: -100, z: 0, age: 0, maxAge: 0.72 });
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rippleMesh);

    // Ambient circling alpine birds high above the valley
    const birdGeo = new THREE.BufferGeometry();
    const birdVerts = new Float32Array([
      -0.9, 0.1, 0,  0, 0, -0.25,  0, 0, 0.2,
      0.9, 0.1, 0,   0, 0, 0.2,    0, 0, -0.25,
    ]);
    birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1c2420, side: THREE.DoubleSide });
    for (let i = 0; i < BIRD_COUNT; i++) {
      const m = new THREE.Mesh(birdGeo, birdMat);
      m.scale.setScalar(1.1 + (i % 3) * 0.25);
      this.birdsGroup.add(m);
    }
    this.scene.add(this.birdsGroup);

    // Pooled InstancedMesh rain streaks
    const rainGeo = new THREE.BoxGeometry(0.025, 0.88, 0.025);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xd0e2f0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.rainPositions[i * 3 + 1] = Math.random() * 18;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    this.scene.add(this.rainMesh);

    // Subtle rider headlamp for night/dusk descents
    this.headlamp = new THREE.PointLight(0xfff0cc, 0, 26, 1.4);
    this.scene.add(this.headlamp);

    // Drifting forest leaves / pine needles
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.08);
    const leafMat = new THREE.MeshBasicMaterial({
      color: 0xd4b65c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_COUNT);
    this.leafMesh.frustumCulled = false;
    for (let i = 0; i < LEAF_COUNT; i++) {
      this.leafData[i * 4] = (Math.random() - 0.5) * 34;
      this.leafData[i * 4 + 1] = Math.random() * 11;
      this.leafData[i * 4 + 2] = (Math.random() - 0.5) * 36;
      this.leafData[i * 4 + 3] = Math.random() * Math.PI * 2;
    }
    this.scene.add(this.leafMesh);
  }

  private applyWeatherLighting(): void {
    const p = this.track.config.palette;
    let zenith = p.skyZenith;
    let mid = p.skyMid;
    let horizon = p.skyHorizon;
    let fogColor = p.fogColor;
    let fogDensity = p.fogDensity;
    let sunCol = p.sunColor;
    let sunInt = p.sunIntensity;
    let hemiSky = p.hemiSky;
    let hemiGround = p.hemiGround;
    let hemiInt = p.hemiIntensity;

    if (this.weather === 'mist') {
      zenith = '#3B4F61';
      mid = '#8DA2B2';
      horizon = '#DCE4EB';
      fogColor = '#CED8E0';
      fogDensity = Math.max(fogDensity, 0.0085);
      sunCol = '#FFF1DC';
      sunInt = 1.65;
      hemiSky = '#B8CBD9';
      hemiInt = 1.05;
    } else if (this.weather === 'dusk') {
      zenith = '#1F2640';
      mid = '#6E5066';
      horizon = '#EB9860';
      fogColor = '#C98463';
      fogDensity = Math.max(fogDensity, 0.0052);
      sunCol = '#FFAE6B';
      sunInt = 2.05;
      hemiSky = '#8E7FA0';
      hemiGround = '#423026';
      hemiInt = 0.85;
    } else if (this.weather === 'rain') {
      // Smooth misty overcast transition matching fogColor (avoids dark V-notch)
      zenith = '#6A7B89';
      mid = '#748593';
      horizon = '#8293A0';
      fogColor = '#798A96';
      fogDensity = Math.max(fogDensity, 0.0082);
      sunCol = '#CBD8E6';
      sunInt = 1.3;
      hemiSky = '#8296A8';
      hemiGround = '#3A3530';
      hemiInt = 0.94;
    } else if (this.weather === 'night') {
      zenith = '#0B1221';
      mid = '#162238';
      horizon = '#24324A';
      fogColor = '#172234';
      fogDensity = Math.max(fogDensity, 0.0072);
      sunCol = '#9DB8E6';
      sunInt = 0.65;
      hemiSky = '#334C73';
      hemiGround = '#14181F';
      hemiInt = 0.48;
    } else if (this.weather === 'clear' && this.track.config.defaultWeather === 'rain') {
      zenith = '#2E5378';
      mid = '#799BB5';
      horizon = '#F2C99A';
      fogColor = '#E2C4A4';
      fogDensity = 0.0044;
      sunCol = '#FFE0B0';
      sunInt = 2.3;
    }

    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      this.skyDome.geometry.dispose();
      (this.skyDome.material as THREE.Material).dispose();
    }
    this.skyDome = createMountainSkyDome(
      zenith,
      mid,
      horizon,
      this.weather === 'rain' || this.weather === 'mist' || this.weather === 'night',
      this.weather === 'night',
    );
    this.skyDome.position.copy(this.camera.position);
    this.scene.add(this.skyDome);

    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    this.sunLight.color.set(sunCol);
    this.sunLight.intensity = sunInt;
    this.hemiLight.color.set(hemiSky);
    this.hemiLight.groundColor.set(hemiGround);
    this.hemiLight.intensity = hemiInt;
    this.headlamp.intensity = this.weather === 'night' ? 9.5 : this.weather === 'dusk' ? 2.8 : 0;
    if (this.bikeRig?.headlampBeam) {
      const showBeam = this.weather === 'night' || this.weather === 'dusk' || this.weather === 'mist';
      this.bikeRig.headlampBeam.visible = showBeam;
      const bMat = this.bikeRig.headlampBeam.material as THREE.MeshBasicMaterial;
      bMat.opacity = this.weather === 'night' ? 0.14 : this.weather === 'dusk' ? 0.07 : 0.04;
    }
    this.windUniforms.uWindStrength.value =
      this.weather === 'rain' ? 1.85 : this.weather === 'mist' ? 1.15 : this.weather === 'dusk' ? 0.78 : 1.0;
    this.fogWisps.forEach((w) => {
      const wm = w.material as THREE.MeshBasicMaterial;
      wm.opacity = this.weather === 'mist' ? 0.42 : this.weather === 'rain' ? 0.36 : 0.16;
    });
    this.rainMesh.visible = this.weather === 'rain' && this.graphicsSettings.rainDensity !== 'off';
    const allowShadows = !this.isSoftwareGl && this.graphicsSettings.shadows;
    this.renderer.shadowMap.enabled = allowShadows;
    this.sunLight.castShadow = allowShadows;
  }

  public loadTrack(trackId: TrackId): void {
    this.trackId = trackId;
    this.track = buildTrackData(trackId);
    this.weather = this.track.config.defaultWeather;

    const record = this.callbacks.getTrackRecord(trackId);
    if (record?.ghost && record.ghost.length >= 2) {
      this.activeGhostSamples = record.ghost;
      this.usingGoldGhost = false;
    } else if (this.graphicsSettings.showGoldGhost) {
      this.activeGhostSamples = generateGoldPaceGhost(this.track, 120);
      this.usingGoldGhost = true;
    } else {
      this.activeGhostSamples = [];
      this.usingGoldGhost = false;
    }
    this.targetSplits = record?.splits ?? null;
    this.recordGhostSamples = [];
    this.lastGhostSampleTime = -1;
    this.currentGhostProgress = null;
    this.ghostMesh.visible = false;
    this.clearTireMarks();

    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children.pop()!;
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (mat) {
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }

    this.streamMeshes = [];
    this.waterfallSheets = [];
    this.waterfallMists = [];
    this.bridgeDeckMats = [];
    this.fogWisps = [];
    this.applyWeatherLighting();
    this.buildTerrainRibbon();
    this.buildBridges();
    this.buildRivers();
    this.buildDistantPeaks();
    this.buildPropsAndForest();

    this.bike = createInitialBikeState(this.track);
    this.syncBikeVisual(0.016);
    this.snapCameraForTitle();
    this.lastCrashReported = -1;
    this.lastCpReported = -1;
    this.reportDiscrete();
    this.pushHudNow();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildTerrainRibbon(): void {
    const cfg = this.track.config;
    const p = cfg.palette;
    const zStart = 32;
    const zEnd = -(cfg.length + 58);
    const zStep = 3.2;
    const zSegs = Math.ceil((zStart - zEnd) / zStep);
    const xOffsets = [
      -64, -42, -26, -16, -10.5, -7.2, -5.2, -3.8, -2.2, -1.0, 0,
      1.0, 2.2, 3.8, 5.2, 7.2, 10.5, 16, 26, 42, 64,
    ];
    const xCount = xOffsets.length;

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const trailCol = new THREE.Color(p.trailColor);
    const rutCol = new THREE.Color(p.trailColor).multiplyScalar(0.8);
    const mudCol = new THREE.Color(p.mudColor);
    const rootCol = new THREE.Color(p.trailColor).lerp(new THREE.Color('#6E4C32'), 0.65);
    const edgeCol = new THREE.Color(p.trailColor).lerp(new THREE.Color(p.grassColor), 0.52);
    const grassCol = new THREE.Color(p.grassColor);
    const grassAlt = new THREE.Color(p.grassAltColor);
    const rockCol = new THREE.Color(p.rockColor);
    const creekBedCol = new THREE.Color(p.rockColor).lerp(new THREE.Color('#344144'), 0.58);
    const tmp = new THREE.Color();

    for (let zi = 0; zi <= zSegs; zi++) {
      const z = zStart - (zi / zSegs) * (zStart - zEnd);
      const cx = getTrackCenterX(z, this.trackId);
      const zone = getSurfaceZoneAtZ(z, this.trackId);
      const slopeDxDz = (getTrackCenterX(z - 1.0, this.trackId) - getTrackCenterX(z + 1.0, this.trackId)) * 0.5;
      const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));

      for (let xi = 0; xi < xCount; xi++) {
        const ox = xOffsets[xi];
        // Scale cross-section slightly wider in sharp hairpins so dirt width stays uniform
        const x = cx + ox * (Math.abs(ox) <= 9 ? perpScale : 1 + (perpScale - 1) * 0.45);
        const info = getTerrainHeight(x, z, this.trackId);
        const y = info.height;
        const gorgeFactor = getBridgeGorgeFactor(x, z, this.trackId).factor;

        positions.push(x, y, z);
        uvs.push(ox * 0.14, -z * 0.14);

        const absDx = info.distFromCenter;
        const noise = 0.5 + 0.5 * Math.sin(x * 0.18 + z * 0.14);
        const riverF = getRiverChannelFactor(x, z, this.trackId);

        if (gorgeFactor > 0.25) {
          // Carved rocky wet river gorge underneath timber trestle bridges
          tmp.copy(creekBedCol).lerp(rockCol, noise * 0.45);
          if (gorgeFactor < 0.6) {
            tmp.lerp(grassCol, (0.6 - gorgeFactor) / 0.35 * 0.5);
          }
        } else if (riverF > 0.22) {
          // Damp mossy stone riverbed flanking winding alpine rivers
          tmp.copy(creekBedCol).lerp(grassAlt, (1 - riverF) * 0.45);
        } else if (absDx <= info.halfWidth) {
          if (zone?.kind === 'mud') {
            tmp.copy(mudCol).multiplyScalar(0.82 + noise * 0.25);
          } else if (zone?.kind === 'roots') {
            const stripe = 0.5 + 0.5 * Math.sin(z * 1.9 + ox * 0.45);
            tmp.copy(trailCol).lerp(rootCol, 0.4 + stripe * 0.45);
          } else {
            const rutFactor = Math.exp(-Math.pow((absDx - 0.85) / 0.58, 2));
            if (absDx > info.halfWidth - 0.72) {
              tmp.copy(trailCol).lerp(edgeCol, 0.78);
            } else {
              tmp.copy(trailCol).lerp(rutCol, 0.32 * noise + 0.65 * rutFactor);
            }
          }
        } else if (info.surface === 'rock' || absDx > 16) {
          tmp.copy(rockCol).multiplyScalar(0.84 + noise * 0.28);
        } else {
          tmp.copy(grassCol).lerp(grassAlt, noise);
        }

        // Baked vertex Ambient Occlusion (subtle darkening inside ruts, gorge beds, and steep slopes)
        const aoGorge = 1 - gorgeFactor * 0.28;
        const aoSlope = ox !== 0 ? 1 - Math.min(0.14, Math.abs(info.bankSlope) * 0.22) : 1;
        tmp.multiplyScalar(aoGorge * aoSlope);

        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    for (let zi = 0; zi < zSegs; zi++) {
      for (let xi = 0; xi < xCount - 1; xi++) {
        const a = zi * xCount + xi;
        const b = a + 1;
        const c = (zi + 1) * xCount + xi;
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

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: this.textures.groundNormal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: this.textures.groundRoughness,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
      side: THREE.FrontSide,
    });
    this.terrainMat = mat;

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.worldGroup.add(terrain);
  }

  private buildBridges(): void {
    const wispGeo = new THREE.PlaneGeometry(36, 18);
    wispGeo.rotateX(-Math.PI / 2);
    const wispOpacity = this.weather === 'mist' ? 0.42 : this.weather === 'rain' ? 0.36 : 0.16;

    this.track.bridges.forEach((b, idx) => {
      const { group, streamMesh } = createBridgeStructure(
        b,
        this.trackId,
        this.textures,
        !this.isSoftwareGl,
      );
      group.traverse((obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && m.name === 'bridgeDeckMat') {
          this.bridgeDeckMats.push(m);
        }
      });
      this.streamMeshes.push(streamMesh);
      this.worldGroup.add(group);

      // Drifting low valley mist wisps skimming above the creek gorge beneath every bridge
      const midZ = (b.startZ + b.endZ) * 0.5;
      const midX = getTrackCenterX(midZ, this.trackId);
      const creekY = getTerrainHeight(midX, midZ, this.trackId).height;
      const wispMat = new THREE.MeshBasicMaterial({
        map: this.textures.fogWisp,
        transparent: true,
        opacity: wispOpacity,
        depthWrite: false,
      });
      const wisp = new THREE.Mesh(wispGeo, wispMat);
      wisp.position.set(midX, creekY + 2.1, midZ);
      wisp.userData.baseX = midX;
      wisp.userData.phase = idx * 1.9;
      this.fogWisps.push(wisp);
      this.worldGroup.add(wisp);
    });
  }

  private buildRivers(): void {
    this.track.rivers.forEach((rv) => {
      const riverMesh = createRiverRibbon(rv, this.trackId, this.textures.waterNormal);
      this.streamMeshes.push(riverMesh);
      this.worldGroup.add(riverMesh);
    });
    this.track.waterfalls.forEach((wf) => {
      const wfGroup = createWaterfallMesh(wf, this.textures);
      wfGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).userData?.isWaterfall) this.waterfallSheets.push(obj as THREE.Mesh);
        if ((obj as THREE.Mesh).userData?.isMist) this.waterfallMists.push(obj as THREE.Mesh);
      });
      this.worldGroup.add(wfGroup);
    });
  }

  private buildDistantPeaks(): void {
    const p = this.track.config.palette;
    const baseRock = new THREE.Color(p.rockColor).lerp(new THREE.Color(p.fogColor), 0.28);
    const strataDark = new THREE.Color(p.rockColor).multiplyScalar(0.68).lerp(new THREE.Color(p.fogColor), 0.22);
    const snowCol = new THREE.Color('#F6F2EA').lerp(new THREE.Color(p.fogColor), 0.2);

    const makeRidgePeak = (radius: number, height: number, seed: number): THREE.Mesh => {
      const geo = new THREE.ConeGeometry(radius, height, 9, 5);
      const pos = geo.attributes.position;
      const colors: number[] = [];
      const col = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const hNorm = (y + height * 0.5) / height;
        if (hNorm < 0.96) {
          const j = 0.76 + 0.36 * Math.sin(x * 0.05 + seed) + 0.24 * Math.cos(z * 0.04 - seed * 1.4);
          x *= j * 1.5;
          z *= j * 0.9;
          y += Math.sin(x * 0.03 + seed) * height * 0.1 * (1 - hNorm * 0.5);
          pos.setXYZ(i, x, y, z);
        }
        const strataBand = 0.5 + 0.5 * Math.sin(hNorm * 18 + seed);
        const snowBlend = Math.max(0, Math.min(1, (hNorm - 0.58 + strataBand * 0.07) / 0.25));
        col.copy(baseRock).lerp(strataDark, strataBand * 0.35).lerp(snowCol, snowBlend);
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      });
      return new THREE.Mesh(geo, mat);
    };

    // Expansive panoramic alpine amphitheater spanning the full 3.2km valley
    const peaks: Array<[number, number, number, number, number]> = [
      [-185, 255, -260, 108, 220],
      [215, 248, -320, 118, 230],
      [-245, 200, -720, 138, 265],
      [225, 195, -840, 144, 275],
      [-265, 132, -1280, 165, 300],
      [265, 128, -1380, 170, 310],
      [-235, 62, -1860, 178, 325],
      [245, 58, -1960, 184, 335],
      [-240, -10, -2420, 190, 345],
      [250, -15, -2520, 195, 355],
      [-220, -68, -2960, 205, 365],
      [230, -72, -3060, 210, 375],
      [-280, -90, -3420, 225, 385],
      [290, -92, -3480, 235, 395],
      [0, -110, -3720, 265, 420],
      [12, 295, 180, 165, 260],
    ];
    peaks.forEach(([x, y, z, r, h], idx) => {
      const m = makeRidgePeak(r, h, idx * 2.3);
      m.position.set(x, y, z);
      m.rotation.y = (idx - 3) * 0.35;
      this.worldGroup.add(m);
    });
  }

  private buildPropsAndForest(): void {
    const p = this.track.config.palette;

    const chaletX = SUMMIT_CHALET_POS.x;
    const chaletZ = SUMMIT_CHALET_POS.z;
    const chaletY = getTerrainHeight(chaletX, chaletZ, this.trackId).height - 0.15;
    this.worldGroup.add(createSummitChalet(chaletX, chaletY, chaletZ, -1.08, this.textures));
    // Stacked firewood pile & trail marker cairn near start chalet
    const wpX = chaletX - 5.2;
    const wpZ = chaletZ + 2.6;
    const wpY = getTerrainHeight(wpX, wpZ, this.trackId).height;
    this.worldGroup.add(createWoodpileMesh(wpX, wpY, wpZ, 0.48, this.textures));
    const startCairnX = -7.6;
    const startCairnZ = -18;
    this.worldGroup.add(
      createAlpineCairnMesh(startCairnX, getTerrainHeight(startCairnX, startCairnZ, this.trackId).height, startCairnZ, 0.3, this.textures),
    );

    const startPostMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodAlbedo,
      roughness: 0.88,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xe8632b,
      roughness: 0.55,
    });
    for (const side of [-1, 1]) {
      const px = side * 5.9;
      const pz = -1.5;
      const py = getTerrainHeight(px, pz, this.trackId).height;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.0, 0.45), startPostMat);
      post.position.set(px, py + 0.8, pz);
      post.castShadow = !this.isSoftwareGl;
      this.worldGroup.add(post);

      const band = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.32, 0.49), capMat);
      band.position.set(px, py + 1.95, pz);
      this.worldGroup.add(band);

      for (let f = 0; f < 5; f++) {
        const fz = -4.5 - f * 4.2;
        const fx = side * 6.45;
        const fy = getTerrainHeight(fx, fz, this.trackId).height;
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.9, 6), startPostMat);
        fp.position.set(fx, fy + 0.28, fz);
        fp.castShadow = !this.isSoftwareGl;
        this.worldGroup.add(fp);

        if (f < 4) {
          const fzNext = fz - 4.2;
          const fyNext = getTerrainHeight(fx, fzNext, this.trackId).height;
          const dy = fyNext - fy;
          const railLen = Math.hypot(4.2, dy) + 0.18;
          const rz = fz - 2.1;
          const ry = (fy + fyNext) * 0.5;
          const slopePitch = Math.atan2(dy, 4.2);
          for (const hOff of [0.48, 0.92]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, railLen), startPostMat);
            rail.position.set(fx, ry + hOff, rz);
            rail.rotation.x = slopePitch;
            this.worldGroup.add(rail);
          }
        }
      }
    }

    this.track.ramps.forEach((r) => {
      this.worldGroup.add(createRampMesh(r, this.textures));
    });

    this.track.puddles.forEach((pd) => {
      this.worldGroup.add(createPuddleMesh(pd));
    });

    this.track.skinnies.forEach((sk) => {
      this.worldGroup.add(createSkinnyMesh(sk, this.trackId, this.textures));
    });

    this.track.surfaceZones.forEach((zn) => {
      if (zn.kind === 'roots') {
        this.worldGroup.add(createRootGardenMeshes(zn, this.trackId, this.textures));
      }
    });

    this.track.warningSigns.forEach((ws) => {
      this.worldGroup.add(createWarningSignMesh(ws));
    });

    this.track.forks.forEach((fk) => {
      this.worldGroup.add(createForkSignMesh(fk));
      const cx = fk.x + Math.cos(fk.yaw) * -6.4;
      const cz = fk.startZ + Math.sin(fk.yaw) * -6.4;
      this.worldGroup.add(
        createAlpineCairnMesh(cx, getTerrainHeight(cx, cz, this.trackId).height, cz, fk.yaw, this.textures),
      );
    });

    this.spectators = [];
    this.deerList = [];
    this.aiRiders = [];
    this.radarBoards = [];
    this.racingLineGroup = null;

    // Discontinuous red/white (left) & blue/white (right) DH race course tape stopping cleanly at bridges
    const segmentsLeft: THREE.Vector3[][] = [];
    const segmentsRight: THREE.Vector3[][] = [];
    let curLeft: THREE.Vector3[] = [];
    let curRight: THREE.Vector3[] = [];
    const flushTape = () => {
      if (curLeft.length >= 2) segmentsLeft.push(curLeft);
      if (curRight.length >= 2) segmentsRight.push(curRight);
      curLeft = [];
      curRight = [];
    };
    const tapeLen = Math.min(this.track.config.length - 40, 1100);
    for (let z = -26; z >= -tapeLen; z -= 7) {
      const nearBridge =
        getBridgeAtZ(z, this.trackId) !== null ||
        getBridgeAtZ(z + 2.5, this.trackId) !== null ||
        getBridgeAtZ(z - 2.5, this.trackId) !== null;
      if (nearBridge) {
        flushTape();
        continue;
      }
      const cx = getTrackCenterX(z, this.trackId);
      const yaw = getTrackTangentYaw(z, this.trackId);
      const hw = getTrailHalfWidth(z, this.trackId) + 0.85;
      const nx = Math.cos(yaw);
      const nz = Math.sin(yaw);
      const lx = cx - nx * hw;
      const lz = z - nz * hw;
      const rx = cx + nx * hw;
      const rz = z + nz * hw;
      curLeft.push(new THREE.Vector3(lx, getTerrainHeight(lx, lz, this.trackId).height, lz));
      curRight.push(new THREE.Vector3(rx, getTerrainHeight(rx, rz, this.trackId).height, rz));
    }
    flushTape();
    const tapeRedTex = createCourseTapeTexture('#d63628');
    const tapeBlueTex = createCourseTapeTexture('#2868c8');
    this.worldGroup.add(createCourseTapeRibbon(segmentsLeft, segmentsRight, tapeRedTex, tapeBlueTex));

    // Alpine deer grazing peacefully near forest edges (skipping bridge gorges)
    const deerOffsets = [-82, -240, -410, -680, -1040];
    deerOffsets.forEach((dz, idx) => {
      if (Math.abs(dz) > this.track.config.length - 100) return;
      const side = idx % 2 === 0 ? -1 : 1;
      const dx = getTrackCenterX(dz, this.trackId) + side * (11.5 + (idx % 3) * 2.2);
      if (getBridgeGorgeFactor(dx, dz, this.trackId).factor > 0.15) return;
      const dy = getTerrainHeight(dx, dz, this.trackId).height;
      const deer = createDeerMesh(idx * 1.7);
      deer.position.set(dx, dy - 0.04, dz);
      deer.rotation.y = side > 0 ? -Math.PI * 0.65 : Math.PI * 0.65;
      this.deerList.push(deer);
      this.worldGroup.add(deer);
    });

    // 2 Live AI rival cyclists riding further down the mountain trail
    const aiPalettes = [
      { frameColor: '#36B37E', rimColor: '#1C2123', helmetColor: '#F4C94E', jerseyColor: '#2F6F8F' },
      { frameColor: '#F4C94E', rimColor: '#E8632B', helmetColor: '#1D2224', jerseyColor: '#B83A3A' },
    ];
    aiPalettes.forEach((pal, idx) => {
      const rig = createBikeRiderRig(this.textures);
      rig.bodyPivot.rotation.order = 'YXZ';
      applyBikeCustomization(rig, {
        category: idx === 0 ? 'enduro' : 'downhill',
        tireCompound: 'mixed',
        suspensionPressure: 0.5,
        ...pal,
      });
      this.worldGroup.add(rig.root);
      this.aiRiders.push({
        rig,
        z: -52 - idx * 68,
        laneOffset: idx === 0 ? -1.45 : 1.5,
        speed: 13.5 + idx * 1.8,
        phase: idx * 2.1,
      });
    });

    const fanColors = [0xe8632b, 0x3b6e8c, 0xd9a845, 0x4b7f5a, 0xa8423c, 0x6f5a87];
    this.track.bonusGates.forEach((g) => {
      this.worldGroup.add(createBonusGateMesh(g));
      if (g.kind === 'radar') {
        const boardX = g.x + Math.cos(g.yaw) * (g.halfWidth + 2.2);
        const boardZ = g.z + Math.sin(g.yaw) * (g.halfWidth + 2.2);
        const boardY = getTerrainHeight(boardX, boardZ, this.trackId).height;
        const handle = createRadarBoardMesh(g.id, boardX, boardY, boardZ, g.yaw);
        this.radarBoards.push(handle);
        this.worldGroup.add(handle.group);
      }
    });

    this.track.checkpoints.forEach((cp, idx) => {
      this.worldGroup.add(createCheckpointArch(cp, this.textures));
      // Cluster cheering alpine spectators safely off-trail perpendicular to checkpoint arch
      const nx = Math.cos(cp.yaw);
      const nz = Math.sin(cp.yaw);
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        const distOut = cp.halfWidth + 2.4 + (idx % 2) * 0.7;
        const sx = cp.x + side * nx * distOut;
        const sz = cp.z + side * nz * distOut;
        if (getBridgeGorgeFactor(sx, sz, this.trackId).factor > 0.2) continue;
        const sy = getTerrainHeight(sx, sz, this.trackId).height;
        const fan = createSpectatorMesh(
          sx,
          sy,
          sz,
          side < 0 ? Math.PI * 0.5 - cp.yaw : -Math.PI * 0.5 - cp.yaw,
          fanColors[(idx * 2 + s) % fanColors.length],
          idx * 1.4 + s * 2.1,
        );
        this.spectators.push(fan);
        this.worldGroup.add(fan);
      }
    });
    this.worldGroup.add(
      createFinishArch(this.track.finishX, this.track.finishY, this.track.finishZ, this.track.finishYaw, this.textures),
    );
    // Cheering finish-line crowd
    for (let s = 0; s < 6; s++) {
      const side = s < 3 ? -1 : 1;
      const offset = s % 3;
      const sx = this.track.finishX + side * (6.2 + offset * 1.6);
      const sz = this.track.finishZ + 2.5 - offset * 2.2;
      const sy = getTerrainHeight(sx, sz, this.trackId).height;
      const fan = createSpectatorMesh(
        sx,
        sy,
        sz,
        side < 0 ? 1.45 : -1.45,
        fanColors[s % fanColors.length],
        s * 1.1,
      );
      this.spectators.push(fan);
      this.worldGroup.add(fan);
    }

    // Optional faint racing-line chevron guide
    const rlGroup = new THREE.Group();
    rlGroup.visible = this.graphicsSettings.showRacingLine;
    const rlMat = new THREE.MeshBasicMaterial({
      color: 0xe6b34b,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const rlGeo = new THREE.ConeGeometry(0.45, 1.3, 3);
    rlGeo.rotateX(-Math.PI / 2);
    rlGeo.scale(1.1, 0.08, 1.0);
    for (let rz = -18; rz > -(this.track.config.length - 12); rz -= 22) {
      const rx = getTrackCenterX(rz, this.trackId);
      const ry = getGroundInfo(rx, rz, this.trackId).height;
      const m = new THREE.Mesh(rlGeo, rlMat);
      m.position.set(rx, ry + 0.08, rz);
      rlGroup.add(m);
    }
    this.racingLineGroup = rlGroup;
    this.worldGroup.add(rlGroup);

    this.flagsGroup = createFlagMeshes(this.track.flags);
    this.worldGroup.add(this.flagsGroup);
    this.track.chevronSigns.forEach((cs) => {
      this.worldGroup.add(createChevronSignMesh(cs));
    });

    // Instanced sculpted 4-tier pine & golden larch forest (deeply anchored trunks prevent slope floating)
    const allTrees = this.track.scenicTrees;
    const trees =
      this.graphicsSettings.treeDensity === 'reduced'
        ? allTrees.filter((_, idx) => idx % 2 === 0)
        : allTrees;
    if (trees.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.34, 4.9, 7);
      trunkGeo.translate(0, 0.65, 0); // extends -1.8m underground below origin!
      const trunkMat = new THREE.MeshStandardMaterial({
        map: this.textures.barkAlbedo,
        normalMap: this.textures.barkNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.94,
      });

      // Staggered organic conifer crown tiers with drooping scalloped edges
      const buildCrownTier = (rBot: number, rTop: number, h: number, yCenter: number, rotOff: number, sides = 9) => {
        const g = new THREE.CylinderGeometry(rTop, rBot, h, sides, 1);
        const pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const vx = pos.getX(k);
          const vy = pos.getY(k);
          const vz = pos.getZ(k);
          if (vy < 0) {
            const ang = Math.atan2(vz, vx);
            const flare = 0.88 + 0.18 * Math.sin(ang * 4.5 + rotOff);
            pos.setXYZ(k, vx * flare, vy - Math.max(0, Math.sin(ang * 4.5 + rotOff)) * 0.24, vz * flare);
          }
        }
        g.computeVertexNormals();
        g.rotateY(rotOff);
        g.translate(0, yCenter, 0);
        return g;
      };

      const frondLowGeo = buildCrownTier(2.25, 0.55, 2.5, 2.65, 0.1, 9);
      const frondMidGeo = buildCrownTier(1.85, 0.42, 2.35, 4.15, 0.85, 9);
      const frondUpGeo = buildCrownTier(1.38, 0.26, 2.1, 5.55, 1.7, 8);
      const frondTopGeo = buildCrownTier(0.86, 0.03, 2.1, 6.95, 2.4, 7);

      const frondMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        flatShading: true,
      });
      // GPU wind-sway anchored strictly at tree base (zero CPU cost, zero floating!)
      applyWindSwayShader(frondMat, this.windUniforms, 0.18, 1.4, 6.6);

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
      const lowInst = new THREE.InstancedMesh(frondLowGeo, frondMat, trees.length);
      const midInst = new THREE.InstancedMesh(frondMidGeo, frondMat, trees.length);
      const upInst = new THREE.InstancedMesh(frondUpGeo, frondMat, trees.length);
      const topInst = new THREE.InstancedMesh(frondTopGeo, frondMat, trees.length);
      lowInst.castShadow = !this.isSoftwareGl;
      midInst.castShadow = !this.isSoftwareGl;
      upInst.castShadow = !this.isSoftwareGl;
      topInst.castShadow = !this.isSoftwareGl;

      const darkCol = new THREE.Color(p.pineDark);
      const lightCol = new THREE.Color(p.pineLight);
      const larchCol = new THREE.Color('#B5893B');

      trees.forEach((tr, i) => {
        this._vec3.set(tr.x, tr.y - 0.12, tr.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tr.yaw);
        this._scale3.setScalar(tr.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);

        trunkInst.setMatrixAt(i, this._mat4);
        lowInst.setMatrixAt(i, this._mat4);
        midInst.setMatrixAt(i, this._mat4);
        upInst.setMatrixAt(i, this._mat4);
        topInst.setMatrixAt(i, this._mat4);

        const isLarch = tr.tint > 0.84;
        if (isLarch) {
          this._color.copy(larchCol).multiplyScalar(0.86 + (tr.tint - 0.84) * 1.4);
        } else {
          this._color.copy(darkCol).lerp(lightCol, tr.tint);
        }
        lowInst.setColorAt(i, this._color);
        this._color.multiplyScalar(1.06);
        midInst.setColorAt(i, this._color);
        this._color.multiplyScalar(1.06);
        upInst.setColorAt(i, this._color);
        this._color.multiplyScalar(1.06);
        topInst.setColorAt(i, this._color);
      });

      trunkInst.computeBoundingSphere();
      lowInst.computeBoundingSphere();
      midInst.computeBoundingSphere();
      upInst.computeBoundingSphere();
      topInst.computeBoundingSphere();
      this.worldGroup.add(trunkInst, lowInst, midInst, upInst, topInst);
    }

    const shrubs = this.track.scenicShrubs;
    if (shrubs.length > 0) {
      const shrubGeo = new THREE.DodecahedronGeometry(0.62, 1);
      shrubGeo.scale(1.3, 0.72, 1.2);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        flatShading: true,
      });
      applyWindSwayShader(shrubMat, this.windUniforms, 0.055, -0.1, 0.65);
      const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubs.length);
      const shrubDark = new THREE.Color(p.grassAltColor).multiplyScalar(0.95);
      const shrubLight = new THREE.Color(p.pineLight).lerp(new THREE.Color('#7C9654'), 0.45);
      shrubs.forEach((sh, i) => {
        this._vec3.set(sh.x, sh.y - 0.15 * sh.scale, sh.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sh.yaw);
        this._scale3.setScalar(sh.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        shrubInst.setMatrixAt(i, this._mat4);
        this._color.copy(shrubDark).lerp(shrubLight, sh.tint);
        shrubInst.setColorAt(i, this._color);
      });
      shrubInst.computeBoundingSphere();
      this.worldGroup.add(shrubInst);
    }

    // Lush wind-swayed alpine grass tufts framing the dirt-to-meadow trail edge!
    const grassCount = this.graphicsSettings.treeDensity === 'reduced' ? 280 : 520;
    const grassGeo = createGrassTuftGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    applyWindSwayShader(grassMat, this.windUniforms, 0.09, 0.0, 0.55);
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const gBaseCol = new THREE.Color(p.grassColor);
    const gDryCol = new THREE.Color(p.trailColor).lerp(new THREE.Color(p.grassColor), 0.48);
    let gPlaced = 0;
    const gLen = this.track.config.length - 12;
    for (let i = 0; i < grassCount; i++) {
      const gz = -12 - (i / grassCount) * gLen;
      if (getBridgeAtZ(gz, this.trackId)) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const yaw = getTrackTangentYaw(gz, this.trackId);
      const hw = getTrailHalfWidth(gz, this.trackId) + 0.35 + ((i * 37) % 100) * 0.025;
      const gx = getTrackCenterX(gz, this.trackId) + side * Math.cos(yaw) * hw;
      const gzw = gz + side * Math.sin(yaw) * hw;
      if (getBridgeGorgeFactor(gx, gzw, this.trackId).factor > 0.25) continue;
      const gy = getTerrainHeight(gx, gzw, this.trackId).height;
      this._vec3.set(gx, gy - 0.06, gzw);
      this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (i * 2.13) % (Math.PI * 2));
      this._scale3.setScalar(0.85 + ((i * 19) % 10) * 0.06);
      this._mat4.compose(this._vec3, this._quat, this._scale3);
      grassInst.setMatrixAt(gPlaced, this._mat4);
      this._color.copy(gBaseCol).lerp(gDryCol, ((i * 13) % 10) / 14);
      grassInst.setColorAt(gPlaced, this._color);
      gPlaced++;
    }
    grassInst.count = gPlaced;
    grassInst.computeBoundingSphere();
    this.worldGroup.add(grassInst);

    const flowers = this.track.scenicFlowers;
    if (flowers.length > 0) {
      const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
      flowerGeo.scale(1.0, 1.25, 1.0);
      const flowerMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        flatShading: true,
      });
      applyWindSwayShader(flowerMat, this.windUniforms, 0.045, -0.05, 0.22);
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowers.length);
      const palette = [
        new THREE.Color('#F2D06B'),
        new THREE.Color('#F6F1E7'),
        new THREE.Color('#E88B5A'),
      ];
      flowers.forEach((fl, i) => {
        this._vec3.set(fl.x, fl.y + 0.05 * fl.scale, fl.z);
        this._quat.identity();
        this._scale3.setScalar(fl.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        flowerInst.setMatrixAt(i, this._mat4);
        flowerInst.setColorAt(i, palette[fl.colorIndex]);
      });
      flowerInst.computeBoundingSphere();
      this.worldGroup.add(flowerInst);
    }

    const pebbles = this.track.pebbles;
    if (pebbles.length > 0) {
      const pebGeo = new THREE.DodecahedronGeometry(0.18, 0);
      pebGeo.scale(1.2, 0.52, 0.9);
      const pebMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.rockColor).lerp(new THREE.Color(p.trailColor), 0.35),
        normalMap: this.textures.rockNormal,
        roughness: 0.95,
        flatShading: true,
      });
      const pebInst = new THREE.InstancedMesh(pebGeo, pebMat, pebbles.length);
      pebbles.forEach((pb, i) => {
        this._vec3.set(pb.x, pb.y, pb.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, pb.yaw);
        this._scale3.setScalar(pb.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        pebInst.setMatrixAt(i, this._mat4);
      });
      pebInst.computeBoundingSphere();
      this.worldGroup.add(pebInst);
    }

    const boulderGeo = createDisplacedBoulderGeometry(1.7);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: this.textures.rockNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.textures.rockRoughness,
      roughness: 0.94,
      flatShading: true,
    });
    const baseRockCol = new THREE.Color(p.rockColor);
    const rocks = this.track.scenicRocks;
    if (rocks.length > 0) {
      const rockInst = new THREE.InstancedMesh(boulderGeo, boulderMat, rocks.length);
      rockInst.receiveShadow = true;
      rocks.forEach((rk, i) => {
        this._vec3.set(rk.x, rk.y + rk.scale * 0.18, rk.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rk.yaw);
        this._scale3.set(rk.scale, rk.scale * 0.85, rk.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        rockInst.setMatrixAt(i, this._mat4);
        this._color.copy(baseRockCol).multiplyScalar(0.84 + rk.tint * 0.34);
        rockInst.setColorAt(i, this._color);
      });
      rockInst.computeBoundingSphere();
      this.worldGroup.add(rockInst);
    }

    const logGeo = new THREE.CylinderGeometry(0.32, 0.36, 2.9, 10);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = new THREE.MeshStandardMaterial({
      map: this.textures.barkAlbedo,
      normalMap: this.textures.barkNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
    });
    const logEndMat = new THREE.MeshStandardMaterial({
      color: 0xc29a6c,
      roughness: 0.88,
    });
    const obsBoulderMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.rockColor).multiplyScalar(0.95),
      normalMap: this.textures.rockNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.textures.rockRoughness,
      roughness: 0.9,
      flatShading: true,
    });

    this.track.obstacles.forEach((obs) => {
      if (obs.kind === 'log') {
        const m = new THREE.Mesh(logGeo, [logMat, logEndMat, logEndMat]);
        m.position.set(obs.x, obs.y + 0.24, obs.z);
        m.rotation.y = -obs.yaw;
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        this.worldGroup.add(m);
      } else {
        const m = new THREE.Mesh(boulderGeo, obsBoulderMat);
        m.position.set(obs.x, obs.y + obs.scale * 0.22, obs.z);
        m.rotation.y = obs.yaw;
        m.scale.set(obs.scale, obs.scale * 0.88, obs.scale * 0.96);
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        this.worldGroup.add(m);
      }
    });
  }

  public startRun(fromUserGesture = true, freeRide = this.freeRideMode): void {
    this.freeRideMode = freeRide;
    this.photoMode = false;
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playCowbell();
    }
    this.bike = createInitialBikeState(this.track, freeRide);
    this.recordGhostSamples = [];
    this.lastGhostSampleTime = -1;
    this.currentGhostProgress = null;
    this.lastCrashReported = 0;
    this.lastCpReported = 0;
    this.mudAmount = 0;
    applyBikeMud(this.bikeRig, 0);
    this.clearTireMarks();
    this.clearHeldInputs();
    this.setPhase('playing');
    this.syncBikeVisual(0.016);
    this.snapCameraBehindBike();
    this.reportDiscrete();
    this.pushHudNow();
  }

  public setFreeRideMode(enabled: boolean): void {
    this.freeRideMode = enabled;
  }

  public setPhotoMode(enabled: boolean): void {
    this.photoMode = enabled;
    if (enabled) {
      this.photoYaw = 0.72;
      this.photoPitch = 0.22;
      this.photoDist = 5.6;
    }
  }

  public orbitPhotoCamera(deltaYaw: number, deltaPitch: number, deltaZoom = 0): void {
    this.photoYaw += deltaYaw;
    this.photoPitch = Math.max(-0.18, Math.min(1.05, this.photoPitch + deltaPitch));
    this.photoDist = Math.max(2.6, Math.min(13.5, this.photoDist + deltaZoom));
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.photoMode = false;
      this.setPhase('paused');
      this.clearHeldInputs();
    } else if (this.phase === 'paused') {
      this.photoMode = false;
      this.setPhase('playing');
      this.clearHeldInputs();
    }
  }

  public returnToTitle(): void {
    this.clearHeldInputs();
    this.bike = createInitialBikeState(this.track);
    this.ghostMesh.visible = false;
    this.setCameraMode('tps');
    this.syncBikeVisual(0.016);
    this.snapCameraForTitle();
    this.setPhase('title');
  }

  public resetToCheckpoint(): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    if (this.bike.finished || this.bike.failed) return;
    respawnAtCheckpoint(this.bike, this.track);
    this.mudAmount *= 0.4;
    applyBikeMud(this.bikeRig, this.mudAmount);
    this.clearHeldInputs();
    this.snapCameraBehindBike();
    if (this.phase === 'paused') this.setPhase('playing');
    this.emitToast('Point de contrôle', 'spruce');
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    const isFps = mode === 'fps';
    this.bikeRig.riderHead.visible = !isFps;
    this.bikeRig.riderTorso.visible = !isFps;
    this.bikeRig.pelvis.visible = !isFps;
    this.reportDiscrete();
    this.pushHudNow();
  }

  public toggleCameraMode(): void {
    this.setCameraMode(this.cameraMode === 'tps' ? 'fps' : 'tps');
    this.emitToast(this.cameraMode === 'fps' ? 'Caméra guidon (FPS)' : 'Caméra poursuite (TPS)', 'spruce');
  }

  public cycleWeather(): void {
    const idx = WEATHER_ORDER.indexOf(this.weather);
    this.weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.applyWeatherLighting();
    const labels: Record<WeatherMode, string> = {
      clear: 'Météo : Soleil',
      mist: 'Météo : Brume',
      dusk: 'Météo : Crépuscule',
      rain: 'Météo : Pluie',
      night: 'Météo : Nuit',
    };
    this.emitToast(labels[this.weather], 'spruce');
    this.reportDiscrete();
    this.pushHudNow();
  }

  public setBikeCustomization(custom: BikeCustomization): void {
    this.bikeCustom = { ...custom };
    applyBikeCustomization(this.bikeRig, this.bikeCustom);
  }

  public setGamepadSettings(settings: GamepadSettings): void {
    this.gamepadSettings = { ...settings };
  }

  public setGraphicsSettings(settings: GraphicsSettings): void {
    const prevTree = this.graphicsSettings.treeDensity;
    this.graphicsSettings = { ...settings };
    this.applyWeatherLighting();
    if (this.racingLineGroup) {
      this.racingLineGroup.visible = settings.showRacingLine;
    }
    const record = this.callbacks.getTrackRecord(this.trackId);
    if (!record?.ghost?.length) {
      if (settings.showGoldGhost) {
        this.activeGhostSamples = generateGoldPaceGhost(this.track, 120);
        this.usingGoldGhost = true;
      } else {
        this.activeGhostSamples = [];
        this.usingGoldGhost = false;
        this.ghostMesh.visible = false;
        this.currentGhostProgress = null;
      }
    }
    if (prevTree !== settings.treeDensity && this.phase === 'title') {
      this.loadTrack(this.trackId);
    }
  }

  public setCustomGhost(samples: GhostSample[]): void {
    if (samples.length >= 2) {
      this.activeGhostSamples = samples;
      this.usingGoldGhost = false;
    }
  }

  public getTrackElevationsSample(samples = 42): {
    elevations: number[];
    ramps: number[];
    mudZones: Array<[number, number]>;
    forks: number[];
  } {
    const len = this.track.config.length;
    const elevations: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const z = -(i / samples) * len;
      elevations.push(getTrackElevation(z, this.trackId));
    }
    return {
      elevations,
      ramps: this.track.ramps.map((r) => Math.max(0, Math.min(1, -r.z / len))),
      mudZones: this.track.surfaceZones
        .filter((zn) => zn.kind === 'mud')
        .map((zn) => [Math.max(0, Math.min(1, -zn.startZ / len)), Math.max(0, Math.min(1, -zn.endZ / len))]),
      forks: this.track.forks.map((fk) => Math.max(0, Math.min(1, -fk.startZ / len))),
    };
  }

  public getTrackMinimapSample(samples = 72): {
    points: Array<{ x: number; y: number; progress: number }>;
    rivers: Array<{ points: Array<{ x: number; y: number }> }>;
    bridges: Array<{ x: number; y: number; progress: number }>;
    crossings: Array<{ x: number; y: number }>;
    checkpoints: Array<{ x: number; y: number }>;
  } {
    const len = this.track.config.length;
    const rawPts: Array<{ wx: number; wz: number; p: number }> = [];
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i <= samples; i++) {
      const p = i / samples;
      const wz = -p * len;
      const wx = getTrackCenterX(wz, this.trackId);
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      rawPts.push({ wx, wz, p });
    }
    const padX = 16;
    const spanX = Math.max(40, maxX - minX + padX * 2);
    const toNormX = (wx: number) => 10 + ((wx - minX + padX) / spanX) * 80;
    const toNormY = (wz: number) => 6 + (Math.max(0, Math.min(len, -wz)) / len) * 88;

    const points = rawPts.map((pt) => ({
      x: Number(toNormX(pt.wx).toFixed(1)),
      y: Number(toNormY(pt.wz).toFixed(1)),
      progress: pt.p,
    }));
    const rivers = this.track.rivers
      .filter((rv) => !rv.isCrossing)
      .map((rv) => {
        const rPts: Array<{ x: number; y: number }> = [];
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
          const z = rv.startZ + ((rv.endZ - rv.startZ) * i) / steps;
          const cx = getTrackCenterX(z, this.trackId) + rv.side * rv.sideOffset;
          rPts.push({ x: Number(toNormX(cx).toFixed(1)), y: Number(toNormY(z).toFixed(1)) });
        }
        return { points: rPts };
      });
    const bridges = this.track.bridges.map((b) => {
      const mz = (b.startZ + b.endZ) * 0.5;
      return {
        x: Number(toNormX(getTrackCenterX(mz, this.trackId)).toFixed(1)),
        y: Number(toNormY(mz).toFixed(1)),
        progress: -mz / len,
      };
    });
    const crossings = this.track.rivers
      .filter((rv) => rv.isCrossing)
      .map((rv) => {
        const mz = (rv.startZ + rv.endZ) * 0.5;
        return {
          x: Number(toNormX(getTrackCenterX(mz, this.trackId)).toFixed(1)),
          y: Number(toNormY(mz).toFixed(1)),
        };
      });
    const checkpoints = this.track.checkpoints.map((cp) => ({
      x: Number(toNormX(cp.x).toFixed(1)),
      y: Number(toNormY(cp.z).toFixed(1)),
    }));
    return { points, rivers, bridges, crossings, checkpoints };
  }

  private clearTireMarks(): void {
    if (!this.tireMarkMesh) return;
    this._mat4.makeScale(0, 0, 0);
    for (let i = 0; i < TIRE_MARK_COUNT; i++) {
      this.tireMarkMesh.setMatrixAt(i, this._mat4);
    }
    this.tireMarkMesh.instanceMatrix.needsUpdate = true;
    this.tireMarkCursor = 0;
    this.lastTireMarkZ = 0;
  }

  private stampTireMark(x: number, y: number, z: number, yaw: number, wide: boolean, isMud: boolean): void {
    const idx = this.tireMarkCursor;
    this.tireMarkCursor = (this.tireMarkCursor + 1) % TIRE_MARK_COUNT;
    this._vec3.set(x, y + 0.03, z);
    this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw);
    this._scale3.set(wide ? 1.8 : 1.0, 1, wide ? 1.25 : 1.0);
    this._mat4.compose(this._vec3, this._quat, this._scale3);
    this.tireMarkMesh.setMatrixAt(idx, this._mat4);
    this._color.setHex(isMud ? 0x2a1b10 : wide ? 0x4b3522 : 0x6b4b31);
    this.tireMarkMesh.setColorAt(idx, this._color);
    this.tireMarkMesh.instanceMatrix.needsUpdate = true;
    if (this.tireMarkMesh.instanceColor) this.tireMarkMesh.instanceColor.needsUpdate = true;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
  }

  public setGamepadRebinding(active: boolean): void {
    this.gamepadRebinding = active;
  }

  public setGarageMode(open: boolean): void {
    if (open === this.garageMode) return;
    this.garageMode = open;

    if (open) {
      if (!this.garageStageGroup) {
        const built = createGarageStageMesh(this.textures);
        this.garageStageGroup = built.group;
        this.garageTurntable = built.turntable;
        this.scene.add(this.garageStageGroup);
      }
      this.garageSavedBg = this.scene.background instanceof THREE.Color ? this.scene.background.clone() : null;
      this.garageSavedFog = this.scene.fog;
      this.garageSavedSunPos.copy(this.sunLight.position);
      this.garageSavedSunInt = this.sunLight.intensity;
      this.garageSavedHemiInt = this.hemiLight.intensity;
      this.garageSavedCamFov = this.camera.fov;

      this.worldGroup.visible = false;
      this.particleMesh.visible = false;
      this.rippleMesh.visible = false;
      this.tireMarkMesh.visible = false;
      this.birdsGroup.visible = false;
      this.rainMesh.visible = false;
      this.leafMesh.visible = false;
      this.ghostMesh.visible = false;
      if (this.skyDome) this.skyDome.visible = false;
      this.garageStageGroup.visible = true;

      this.scene.background = new THREE.Color('#19211f');
      this.scene.fog = new THREE.FogExp2('#19211f', 0.045);
      this.sunLight.intensity = 1.95;
      this.sunLight.position.set(4.5, 6.8, 5.2);
      this.sunLight.target.position.set(0, 0.8, 0);
      this.hemiLight.intensity = 0.85;
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();

      // Clean showroom bike (no residual trail mud)
      applyBikeMud(this.bikeRig, 0);
      // Ensure rider is fully visible in showroom even if entering from FPS mode
      this.bikeRig.riderHead.visible = true;
      this.bikeRig.riderTorso.visible = true;
      this.bikeRig.pelvis.visible = true;
      this.bikeRig.shadowMesh.position.y = 0.025;
      this.bikeRig.shadowMesh.scale.setScalar(1.0);
      (this.bikeRig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.58;

      this.garageYaw = 0.55;
      this.garagePitch = 0.2;
      this.garageDist = 3.85;
      this.garageTargetY = 0.96;
      this.garageTurntableAngle = 0.35;
      this.garageAutoSpin = true;
      this.garageLastDragMs = 0;
      if (this.garageTurntable) this.garageTurntable.rotation.y = this.garageTurntableAngle;
      this.syncBikeForGarage(0.016);
    } else {
      if (this.garageStageGroup) this.garageStageGroup.visible = false;
      this.worldGroup.visible = true;
      this.particleMesh.visible = true;
      this.rippleMesh.visible = true;
      this.tireMarkMesh.visible = true;
      this.birdsGroup.visible = true;
      this.leafMesh.visible = true;
      this.rainMesh.visible = this.weather === 'rain' && this.graphicsSettings.rainDensity !== 'off';
      if (this.skyDome) this.skyDome.visible = true;

      if (this.garageSavedBg) this.scene.background = this.garageSavedBg;
      this.scene.fog = this.garageSavedFog;
      this.sunLight.position.copy(this.garageSavedSunPos);
      this.sunLight.intensity = this.garageSavedSunInt;
      this.hemiLight.intensity = this.garageSavedHemiInt;
      this.camera.fov = this.garageSavedCamFov;
      this.camera.updateProjectionMatrix();

      applyBikeMud(this.bikeRig, this.mudAmount);
      this.setCameraMode(this.cameraMode);
      this.syncBikeVisual(0.016);
      if (this.phase === 'title') this.snapCameraForTitle();
      else this.snapCameraBehindBike();
    }
  }

  public orbitGarageCamera(deltaYaw: number, deltaPitch: number, deltaZoom = 0): void {
    // Rotate the physical showroom turntable + bike together under fixed studio lights!
    this.garageTurntableAngle -= deltaYaw;
    this.garagePitch = Math.max(0.04, Math.min(0.95, this.garagePitch + deltaPitch));
    this.garageDist = Math.max(2.15, Math.min(6.4, this.garageDist + deltaZoom));
    this.garageAutoSpin = false;
    this.garageLastDragMs = performance.now();
  }

  public setGarageCameraPreset(preset: 'hero' | 'profile' | 'rider' | 'wheels'): void {
    this.garageAutoSpin = false;
    this.garageLastDragMs = performance.now();
    if (preset === 'hero') {
      this.garageTurntableAngle = 0.35;
      this.garageYaw = 0.55;
      this.garagePitch = 0.2;
      this.garageDist = 3.85;
      this.garageTargetY = 0.96;
    } else if (preset === 'profile') {
      this.garageTurntableAngle = 1.02;
      this.garageYaw = 0.55;
      this.garagePitch = 0.09;
      this.garageDist = 3.7;
      this.garageTargetY = 0.92;
    } else if (preset === 'rider') {
      this.garageTurntableAngle = -0.14;
      this.garageYaw = 0.55;
      this.garagePitch = 0.14;
      this.garageDist = 2.45;
      this.garageTargetY = 1.42;
    } else if (preset === 'wheels') {
      this.garageTurntableAngle = 0.72;
      this.garageYaw = 0.55;
      this.garagePitch = 0.08;
      this.garageDist = 2.65;
      this.garageTargetY = 0.55;
    }
  }

  private syncBikeForGarage(dt: number): void {
    if (this.garageTurntable) {
      this.garageTurntable.rotation.y = this.garageTurntableAngle;
    }
    this.bikeRig.root.position.set(0, 0.02, 0);
    this.bikeRig.root.rotation.y = this.garageTurntableAngle;
    this.bikeRig.bodyPivot.rotation.set(0, 0, 0);
    this.bikeRig.bodyPivot.scale.set(1, 1, 1);
    this.bikeRig.forkPivot.rotation.y = 0.06;
    const breathe = Math.sin(this.dayClock * 1.4) * 0.015;
    updateBikeRigPose(
      this.bikeRig,
      0.35,
      false,
      0,
      false,
      dt,
      0.08 + breathe,
      0.08,
      0.1,
      0.06,
      0,
      0,
      false,
      false,
      false,
      0,
    );
  }

  public getLiveGamepadAxes(): {
    steer: number;
    throttle: number;
    brakeRear: number;
    brakeFront: number;
    lean: number;
    pressedButtons: number[];
  } {
    const f = this.gamepad.poll(this.gamepadSettings);
    return {
      steer: f.steer,
      throttle: f.throttle,
      brakeRear: f.brakeRear,
      brakeFront: f.brakeFront,
      lean: f.lean,
      pressedButtons: f.pressedButtons,
    };
  }

  public testGamepadVibration(): void {
    this.gamepad.triggerRumble(0.85, 0.55, 240, this.gamepadSettings, true);
  }

  public setMuted(muted: boolean): void {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public setTouchInput(key: keyof InputState, value: boolean): void {
    this.audio.unlock();
    if (key === 'jumpPressed' && value) {
      this.input.jumpPressed = true;
    } else if (key === 'barspinPressed' && value) {
      this.input.barspinPressed = true;
    } else if (key !== 'jumpPressed' && key !== 'barspinPressed' && typeof this.input[key] === 'boolean') {
      (this.input as unknown as Record<string, boolean>)[key] = value;
    }
  }

  public setTouchSteer(steer: number | undefined): void {
    this.audio.unlock();
    this.touchSteer =
      typeof steer === 'number' && Number.isFinite(steer)
        ? Math.max(-1, Math.min(1, steer))
        : undefined;
  }

  private reportDiscrete(): void {
    this.callbacks.onDiscreteUpdate({
      crashes: this.bike.crashes,
      checkpointIndex: this.bike.checkpointIndex,
      cameraMode: this.cameraMode,
      weather: this.weather,
    });
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    const bodyState = phase === 'victory' || phase === 'gameover' ? 'gameover' : phase;
    document.body.dataset.state = bodyState;
    this.callbacks.onPhaseChange(phase);
    if (phase !== 'playing') {
      this.audio.updateContinuous(false, 0, false, false, 'trail', false, this.weather, 0.016);
    }
  }

  private clearHeldInputs(): void {
    this.keySet.clear();
    this.input.left = false;
    this.input.right = false;
    this.input.accelerate = false;
    this.input.brake = false;
    this.input.frontBrake = false;
    this.input.sprint = false;
    this.input.pump = false;
    this.input.manual = false;
    this.input.tabletop = false;
    this.input.barspinPressed = false;
    this.input.jumpHeld = false;
    this.input.jumpPressed = false;
    this.touchSteer = undefined;
  }

  private emitToast(label: string, tone: ToastMessage['tone']): void {
    this.toastId += 1;
    this.callbacks.onToast({ id: this.toastId, label, tone });
  }

  private spawnDust(
    x: number,
    y: number,
    z: number,
    count: number,
    spread: number,
    lift = 1.6,
    color: THREE.Color = this._dirtColor,
  ): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      pt.active = true;
      pt.x = x + (Math.random() - 0.5) * 0.4;
      pt.y = y + 0.14;
      pt.z = z + (Math.random() - 0.5) * 0.4;
      pt.vx = (Math.random() - 0.5) * spread;
      pt.vy = 0.6 + Math.random() * lift;
      pt.vz = (Math.random() - 0.5) * spread + 1.2;
      pt.life = 0;
      pt.maxLife = 0.4 + Math.random() * 0.34;
      pt.scale = 0.65 + Math.random() * 0.95;
      pt.color.copy(color);
      this.particleMesh.setColorAt(this.particleCursor === 0 ? PARTICLE_COUNT - 1 : this.particleCursor - 1, pt.color);
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private spawnRipple(x: number, y: number, z: number): void {
    const rp = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % RIPPLE_COUNT;
    rp.active = true;
    rp.x = x;
    rp.y = y;
    rp.z = z;
    rp.age = 0;
    rp.maxAge = 0.72;
  }

  private computeRiverProximity(x: number, z: number): number {
    let best = 0;
    const rivers = this.track.rivers;
    for (let i = 0; i < rivers.length; i++) {
      const rv = rivers[i];
      if (z > rv.startZ + 28 || z < rv.endZ - 28) continue;
      if (rv.isCrossing) {
        const dz = Math.max(0, Math.max(z - rv.startZ, rv.endZ - z));
        const p = Math.max(0, 1 - dz / 28);
        if (p > best) best = p;
      } else {
        const cx = getTrackCenterX(z, this.trackId);
        const rx = cx + rv.side * rv.sideOffset;
        const dist = Math.hypot(x - rx, Math.max(0, Math.max(z - rv.startZ, rv.endZ - z)));
        const p = Math.max(0, 1 - dist / 26) * 0.65;
        if (p > best) best = p;
      }
    }
    const wfs = this.track.waterfalls;
    for (let i = 0; i < wfs.length; i++) {
      const wf = wfs[i];
      const dist = Math.hypot(x - wf.x, z - wf.z);
      const p = Math.max(0, 1 - dist / 52) * 0.95;
      if (p > best) best = p;
    }
    return best;
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      dirty = true;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.active = false;
        this._mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, this._mat4);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= 4.8 * dt;
      const t = pt.life / pt.maxLife;
      const s = pt.scale * (1 - t * 0.85) * (0.6 + t * 0.8);
      this._vec3.set(pt.x, pt.y, pt.z);
      this._scale3.setScalar(Math.max(0.01, s));
      this._quat.identity();
      this._mat4.compose(this._vec3, this._quat, this._scale3);
      this.particleMesh.setMatrixAt(i, this._mat4);
    }
    if (dirty) this.particleMesh.instanceMatrix.needsUpdate = true;

    // Update expanding water surface ripple rings
    let ripDirty = false;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const rp = this.ripples[i];
      if (!rp.active) continue;
      ripDirty = true;
      rp.age += dt;
      if (rp.age >= rp.maxAge) {
        rp.active = false;
        this._mat4.makeScale(0, 0, 0);
        this.rippleMesh.setMatrixAt(i, this._mat4);
        continue;
      }
      const u = rp.age / rp.maxAge;
      const sc = 0.65 + u * 2.85;
      this._vec3.set(rp.x, rp.y, rp.z);
      this._scale3.set(sc, 1, sc);
      this._quat.identity();
      this._mat4.compose(this._vec3, this._quat, this._scale3);
      this.rippleMesh.setMatrixAt(i, this._mat4);
    }
    if (ripDirty) this.rippleMesh.instanceMatrix.needsUpdate = true;

    // Update rain streaks following rider
    if (this.rainMesh.visible) {
      const activeCount =
        this.graphicsSettings.rainDensity === 'light' ? Math.floor(RAIN_COUNT * 0.45) : RAIN_COUNT;
      this.rainMesh.count = activeCount;
      this._quat.identity();
      this._scale3.set(1, 1, 1);
      for (let i = 0; i < activeCount; i++) {
        const idx = i * 3;
        this.rainPositions[idx + 1] -= 26 * dt;
        this.rainPositions[idx] -= 1.8 * dt;
        if (this.rainPositions[idx + 1] < -4) {
          this.rainPositions[idx] = (Math.random() - 0.5) * 32;
          this.rainPositions[idx + 1] = 14 + Math.random() * 8;
          this.rainPositions[idx + 2] = (Math.random() - 0.5) * 32;
        }
        this._vec3.set(
          this.bike.x + this.rainPositions[idx],
          this.bike.y + this.rainPositions[idx + 1],
          this.bike.z + this.rainPositions[idx + 2],
        );
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        this.rainMesh.setMatrixAt(i, this._mat4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Gentle wind flutter on ALL trail flags, cheering spectators & smooth circling alpine birds
    const t = this.tourTime + this.bike.elapsedTime;
    if (this.flagsGroup) {
      const children = this.flagsGroup.children;
      for (let i = 0; i < children.length; i++) {
        const fg = children[i];
        const cloth = fg.children[1];
        if (cloth) {
          const baseRotY = Number(fg.userData.baseRotY ?? 0.35);
          const phase = Number(fg.userData.phase ?? i * 0.7);
          cloth.rotation.y = baseRotY + Math.sin(t * 4.2 + phase) * 0.14;
        }
      }
    }
    for (let i = 0; i < this.spectators.length; i++) {
      const fan = this.spectators[i];
      const ph = Number(fan.userData.phase ?? 0);
      const baseY = Number(fan.userData.baseY ?? fan.position.y);
      const armPivot = fan.userData.armPivot as THREE.Group | undefined;
      if (armPivot) armPivot.rotation.z = -0.35 + Math.sin(t * 6.0 + ph) * 0.55;
      fan.position.y = baseY;
      fan.rotation.z = Math.sin(t * 2.4 + ph) * 0.03;
    }
    const birdLerp = 1 - Math.exp(-0.7 * dt);
    this.birdsGroup.position.x += (this.bike.x - this.birdsGroup.position.x) * birdLerp;
    this.birdsGroup.position.y += (this.bike.y + 42 - this.birdsGroup.position.y) * birdLerp;
    this.birdsGroup.position.z += (this.bike.z - 68 - this.birdsGroup.position.z) * birdLerp;
    this.birdsGroup.children.forEach((bird, idx) => {
      const ang = t * (0.22 + idx * 0.03) + idx * 1.3;
      const r = 24 + idx * 8;
      bird.position.set(Math.cos(ang) * r, Math.sin(ang * 1.5) * 2.5 + idx * 3, Math.sin(ang) * r);
      bird.rotation.y = -ang;
      bird.rotation.z = Math.sin(t * 4.5 + idx) * 0.25;
    });
  }

  private updateGhost(elapsedTime: number): void {
    const samples = this.activeGhostSamples;
    if (this.phase !== 'playing' || samples.length < 2) {
      this.ghostMesh.visible = false;
      this.currentGhostProgress = null;
      return;
    }
    const last = samples[samples.length - 1];
    if (elapsedTime > last.t) {
      this.ghostMesh.visible = false;
      this.currentGhostProgress = 1;
      return;
    }
    let idx = 0;
    while (idx < samples.length - 2 && samples[idx + 1].t < elapsedTime) idx += 1;
    const a = samples[idx];
    const b = samples[idx + 1];
    const span = Math.max(0.001, b.t - a.t);
    const t = Math.max(0, Math.min(1, (elapsedTime - a.t) / span));
    const gx = a.x + (b.x - a.x) * t;
    const gy = a.y + (b.y - a.y) * t;
    const gz = a.z + (b.z - a.z) * t;

    this.currentGhostProgress = Math.max(0, Math.min(1, -gz / this.track.config.length));
    this.ghostMesh.visible = true;
    this.ghostMesh.position.set(gx, gy, gz);
    this.ghostMesh.rotation.order = 'YXZ';
    this.ghostMesh.rotation.y = -(a.yaw + (b.yaw - a.yaw) * t);
    this.ghostMesh.rotation.x = a.pitch + (b.pitch - a.pitch) * t;
    this.ghostMesh.rotation.z = a.roll + (b.roll - a.roll) * t;
  }

  private syncBikeVisual(dt: number): void {
    const b = this.bike;
    this.bikeRig.root.position.set(b.x, b.y, b.z);
    this.bikeRig.root.rotation.y = -b.yaw;

    this.bikeRig.bodyPivot.rotation.order = 'YXZ';
    this.bikeRig.bodyPivot.rotation.y = b.grounded ? 0 : -b.whipAngle + b.tailwhipAngle;
    this.bikeRig.bodyPivot.rotation.x = b.pitch;
    this.bikeRig.bodyPivot.rotation.z = b.crashed ? 0.95 : b.roll;
    this.bikeRig.bodyPivot.scale.set(1 / Math.sqrt(b.squashY), b.squashY, 1 / Math.sqrt(b.squashY));

    this.bikeRig.forkPivot.rotation.y = -b.steerAngle + b.barspinAngle;

    const sprintingNow = this.mergedInput.sprint && b.stamina > 0.05 && b.grounded;
    const targetTuck = b.pumping ? 0.44 : sprintingNow ? 0.34 : b.grounded ? 0.08 : -0.14;
    updateBikeRigPose(
      this.bikeRig,
      b.pedalPhase,
      b.pedaling,
      b.wheelAngle,
      sprintingNow,
      dt,
      targetTuck,
      b.suspensionFront,
      b.suspensionRear,
      b.steerAngle,
      b.whipAngle,
      b.tabletopAngle,
      b.manualActive,
      !b.grounded,
      b.noHanderActive,
      b.tailwhipAngle,
      b.crashed,
      b.crashTimer,
    );

    if (this.headlamp) {
      this.headlamp.position.set(
        b.x - Math.sin(b.yaw) * 1.1,
        b.y + 1.65,
        b.z - Math.cos(b.yaw) * 1.1,
      );
    }

    const gInfo = getGroundInfo(b.x, b.z, this.trackId, this.track.ramps);
    const heightAboveGround = Math.max(0, b.y - gInfo.height);
    this.bikeRig.shadowMesh.position.y = -heightAboveGround + 0.04;
    const shadowScale = Math.max(0.35, 1 - heightAboveGround * 0.14);
    this.bikeRig.shadowMesh.scale.setScalar(shadowScale);
    (this.bikeRig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.12,
      0.62 - heightAboveGround * 0.14,
    );

    this.sunLight.position.set(b.x + 28, b.y + 38, b.z + 18);
    this.sunLight.target.position.set(b.x, b.y, b.z - 10);
  }

  private getMinCameraFloor(x: number, z: number, clearance: number): number {
    const pad = 0.65;
    let maxGround = getGroundInfo(x, z, this.trackId, this.track.ramps).height;
    const hL = getGroundInfo(x - pad, z, this.trackId, this.track.ramps).height;
    const hR = getGroundInfo(x + pad, z, this.trackId, this.track.ramps).height;
    const hF = getGroundInfo(x, z - pad, this.trackId, this.track.ramps).height;
    const hB = getGroundInfo(x, z + pad, this.trackId, this.track.ramps).height;
    if (hL > maxGround) maxGround = hL;
    if (hR > maxGround) maxGround = hR;
    if (hF > maxGround) maxGround = hF;
    if (hB > maxGround) maxGround = hB;
    return maxGround + clearance;
  }

  private clampCameraLineOfSight(
    camPos: THREE.Vector3,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    clearance: number,
  ): void {
    // Check terrain right under camera + radial footprint so near plane never clips embankments
    let minY = this.getMinCameraFloor(camPos.x, camPos.z, clearance);
    // Ray-march sightline from rider back to camera so crests/berms never occlude or put camera underground
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = anchorX + (camPos.x - anchorX) * t;
      const sz = anchorZ + (camPos.z - anchorZ) * t;
      const groundH = getGroundInfo(sx, sz, this.trackId, this.track.ramps).height;
      const neededY = groundH + clearance * (0.45 + 0.55 * t);
      const lineY = anchorY + (camPos.y - anchorY) * t;
      if (lineY < neededY) {
        const raisedCamY = anchorY + (neededY - anchorY) / t;
        if (raisedCamY > minY) minY = raisedCamY;
      }
    }
    if (camPos.y < minY) {
      camPos.y = minY;
    }
  }

  private getPortraitFovBonus(): number {
    return this.camera.aspect < 0.85 ? Math.min(18, (0.85 - this.camera.aspect) * 42) : 0;
  }

  private snapCameraForTitle(): void {
    this._camPos.set(4.1, this.bike.y + 3.0, this.bike.z + 6.4);
    this.clampCameraLineOfSight(this._camPos, this.bike.x, this.bike.y + 1.0, this.bike.z, 1.6);
    this._camTarget.set(0.6, this.bike.y - 0.6, this.bike.z - 14.5);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camTarget);
    this.camera.fov = 52 + this.getPortraitFovBonus();
    this.camera.updateProjectionMatrix();
  }

  private snapCameraBehindBike(): void {
    const b = this.bike;
    const fwdX = Math.sin(b.yaw);
    const fwdZ = -Math.cos(b.yaw);
    this._camPos.set(b.x - fwdX * 7.2, b.y + 4.1, b.z - fwdZ * 7.2);
    this.clampCameraLineOfSight(this._camPos, b.x, b.y + 1.0, b.z, 1.65);
    this._camTarget.set(b.x + fwdX * 9.5, b.y - 1.1, b.z + fwdZ * 9.5);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camTarget);
  }

  private updateCamera(dt: number): void {
    const b = this.bike;
    const fovBonus = this.getPortraitFovBonus();
    if (this.photoMode && this.phase === 'paused') {
      const horiz = Math.cos(this.photoPitch) * this.photoDist;
      const py = b.y + 1.0 + Math.sin(this.photoPitch) * this.photoDist;
      const px = b.x + Math.sin(this.photoYaw - b.yaw) * horiz;
      const pz = b.z + Math.cos(this.photoYaw - b.yaw) * horiz;
      this._desiredCamPos.set(px, py, pz);
      this.clampCameraLineOfSight(this._desiredCamPos, b.x, b.y + 0.9, b.z, 0.9);
      this.camera.position.copy(this._desiredCamPos);
      this.camera.lookAt(b.x, b.y + 0.85, b.z);
      const targetFov = 50 + fovBonus * 0.6;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-10 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    if (this.phase === 'title') {
      this.tourTime += dt;
      const sway = Math.sin(this.tourTime * 0.28) * 1.8;
      const lift = Math.cos(this.tourTime * 0.22) * 0.38;
      // Frame the bike & winding trail diving into the first alpine curve ahead
      const lookAheadX = getTrackCenterX(b.z - 34, this.trackId);
      const lookAheadY = getGroundInfo(lookAheadX, b.z - 34, this.trackId).height;
      this._desiredCamPos.set(b.x + 3.6 + sway, b.y + 3.4 + lift, b.z + 6.2);
      this.clampCameraLineOfSight(this._desiredCamPos, b.x, b.y + 1.0, b.z, 1.6);
      this._desiredCamTarget.set(lookAheadX * 0.65, lookAheadY + 0.8, b.z - 28);
      const damp = 1 - Math.exp(-2.8 * dt);
      this._camPos.lerp(this._desiredCamPos, damp);
      this.clampCameraLineOfSight(this._camPos, b.x, b.y + 1.0, b.z, 1.45);
      this._camTarget.lerp(this._desiredCamTarget, damp);
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camTarget);
      return;
    }

    const fwdX = Math.sin(b.yaw);
    const fwdZ = -Math.cos(b.yaw);

    if (this.cameraMode === 'fps') {
      const shakeAmt = b.trauma * b.trauma * 0.18;
      const sx = shakeAmt * (Math.random() - 0.5) * 2;
      const sy = shakeAmt * (Math.random() - 0.5) * 2;
      const headDrop = b.pumping ? -0.14 : -b.suspensionFront * 0.09;
      const fpsFloor = this.getMinCameraFloor(b.x - fwdX * 0.05, b.z - fwdZ * 0.05, 1.15);
      this.camera.position.set(
        b.x - fwdX * 0.05 + sx,
        Math.max(fpsFloor, b.y + 1.46 + headDrop + sy),
        b.z - fwdZ * 0.05,
      );
      this._camTarget.set(
        b.x + fwdX * 8.2,
        b.y + 0.12 + headDrop * 0.45,
        b.z + fwdZ * 8.2,
      );
      this.camera.lookAt(this._camTarget);
      const targetFov = 74 + fovBonus * 0.65 + Math.max(0, (b.speed - 12) * 0.6);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Tighter, visceral athletic chase camera that stays strictly above valley banks & crests
    const dist = 6.2 + Math.min(2.2, b.speed * 0.075);
    const height = 3.15 + Math.min(1.2, b.airTime * 0.55);

    this._desiredCamPos.set(b.x - fwdX * dist, b.y + height, b.z - fwdZ * dist);
    this.clampCameraLineOfSight(this._desiredCamPos, b.x, b.y + 1.1, b.z, 1.6);
    this._desiredCamTarget.set(b.x + fwdX * 10.5, b.y - 0.7, b.z + fwdZ * 10.5);

    const posAlpha = 1 - Math.exp(-8.5 * dt);
    const tgtAlpha = 1 - Math.exp(-11.5 * dt);
    this._camPos.lerp(this._desiredCamPos, posAlpha);
    this._camTarget.lerp(this._desiredCamTarget, tgtAlpha);

    // Hard safety clamp after interpolation so rapid hairpins/drops can NEVER push camera under the map
    this.clampCameraLineOfSight(this._camPos, b.x, b.y + 1.05, b.z, 1.35);

    const shakeAmt = b.trauma * b.trauma * 0.42;
    const shakeX = shakeAmt * (Math.random() - 0.5) * 2;
    const shakeY = shakeAmt * (Math.random() - 0.5) * 2;
    const finalY = Math.max(
      this.getMinCameraFloor(this._camPos.x + shakeX, this._camPos.z, 1.05),
      this._camPos.y + shakeY,
    );

    this.camera.position.set(this._camPos.x + shakeX, finalY, this._camPos.z);
    this.camera.lookAt(this._camTarget);
    // Very subtle horizon bank responding to the rider's actual lean
    this.camera.rotateZ(b.roll * -0.06);

    const targetFov = 58 + fovBonus + Math.max(0, (b.speed - 12) * 0.72) + (b.grounded ? 0 : 2.5);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private handleEvents(events: SimEvent[]): void {
    const surfaceCol =
      this.bike.surface === 'water'
        ? this._waterColor
        : this.bike.surface === 'mud'
          ? this._mudColor
          : this.bike.surface === 'rock'
            ? this._sparkColor
            : this._dirtColor;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'jump') {
        this.audio.playJump(ev.intensity);
        this.gamepad.triggerRumble(0.28, 0.4, 90, this.gamepadSettings);
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 7, 2.2, 1.4, surfaceCol);
      } else if (ev.type === 'ramp') {
        this.audio.playRamp();
        this.gamepad.triggerRumble(0.45, 0.55, 130, this.gamepadSettings);
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 10, 2.8, 2.0, surfaceCol);
      } else if (ev.type === 'trick') {
        this.audio.playTrick(Math.max(1, this.bike.flowCombo));
        if (ev.label) this.emitToast(ev.label, 'gold');
      } else if (ev.type === 'pump') {
        this.audio.playPump();
        this.gamepad.triggerRumble(0.18, 0.25, 65, this.gamepadSettings);
        this.emitToast('Pump +Vitesse', 'spruce');
      } else if (ev.type === 'berm_boost') {
        this.audio.playPump();
        this.gamepad.triggerRumble(0.22, 0.28, 70, this.gamepadSettings);
        if (ev.label) this.emitToast(ev.label, 'spruce');
      } else if (ev.type === 'splash') {
        this.wetness = Math.min(1, this.wetness + 0.65);
        this.audio.playSplash(ev.intensity);
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 16, 4.2, 2.8, this._waterColor);
        this.spawnRipple(this.bike.x, this.bike.y + 0.08, this.bike.z);
      } else if (ev.type === 'fork_risk') {
        this.audio.playGate();
        this.gamepad.triggerRumble(0.3, 0.45, 100, this.gamepadSettings);
        if (ev.label) this.emitToast(ev.label, 'gold');
      } else if (ev.type === 'fork_safe') {
        if (ev.label) this.emitToast(ev.label, 'spruce');
      } else if (ev.type === 'recovery_prompt') {
        this.gamepad.triggerRumble(0.55, 0.75, 140, this.gamepadSettings);
        this.emitToast('Rattrape ! (Espace / Direction)', 'danger');
      } else if (ev.type === 'recovery_save') {
        this.audio.playRecoverySave();
        this.gamepad.triggerRumble(0.25, 0.35, 90, this.gamepadSettings);
        if (ev.label) this.emitToast(ev.label, 'spruce');
      } else if (ev.type === 'gate') {
        this.audio.playGate();
        if (ev.label) this.emitToast(ev.label, 'spruce');
      } else if (ev.type === 'radar') {
        this.audio.playGate();
        const kmh = ev.speedKmh ?? Math.round(this.bike.speed * 3.1);
        for (let r = 0; r < this.radarBoards.length; r++) {
          const rb = this.radarBoards[r];
          if (Math.abs(rb.group.position.z - this.bike.z) < 20) {
            rb.updateSpeed(kmh);
          }
        }
        if (ev.label) this.emitToast(ev.label, 'gold');
      } else if (ev.type === 'land') {
        this.audio.playLand(ev.intensity);
        this.gamepad.triggerRumble(ev.intensity * 0.72, ev.intensity * 0.42, 140, this.gamepadSettings);
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 14, 3.8, 1.9, surfaceCol);
        if (ev.label) {
          this.emitToast(ev.label, 'gold');
        } else if (ev.airTime && ev.airTime >= 0.65) {
          this.emitToast(`Saut +${ev.airTime.toFixed(1)}s`, 'gold');
        }
      } else if (ev.type === 'bad_land') {
        this.emitToast(ev.label ?? 'Réception ratée !', 'danger');
      } else if (ev.type === 'crash') {
        this.audio.playCrash();
        this.gamepad.triggerRumble(0.95, 0.85, 320, this.gamepadSettings);
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 24, 6.4, 3.9, surfaceCol);
        this.emitToast('Chute !', 'danger');
      } else if (ev.type === 'checkpoint') {
        this.audio.playCheckpoint();
        const deltaStr =
          typeof ev.splitDelta === 'number' ? ` (${formatDelta(ev.splitDelta)})` : '';
        const tone =
          typeof ev.splitDelta === 'number' && ev.splitDelta <= 0 ? 'spruce' : 'accent';
        this.emitToast(`PC ${ev.checkpointIndex}/5${deltaStr}`, tone);
      } else if (ev.type === 'victory') {
        this.audio.playVictory();
        this.audio.playCowbell();
        const prev = this.callbacks.getTrackRecord(this.trackId);
        const isFaster = !this.bike.freeRide && (!prev || this.bike.elapsedTime < prev.bestTime);
        const bestScore = Math.max(prev?.bestScore ?? 0, this.bike.score);
        if (isFaster) {
          this.callbacks.saveTrackRecord(this.trackId, {
            bestTime: this.bike.elapsedTime,
            bestScore,
            splits: [...this.bike.checkpointSplits],
            ghost: this.recordGhostSamples.slice(0, 600),
          });
        } else if (prev && this.bike.score > prev.bestScore) {
          this.callbacks.saveTrackRecord(this.trackId, { ...prev, bestScore });
        }
        const medal = calculateMedal(this.track.config, this.bike.elapsedTime, false);
        const snapshot: RunSnapshot = {
          trackId: this.trackId,
          trackName: this.track.config.name,
          elapsedTime: this.bike.elapsedTime,
          bestTime: isFaster ? this.bike.elapsedTime : prev?.bestTime ?? null,
          bestScore,
          score: this.bike.score,
          crashes: this.bike.crashes,
          maxCrashes: this.bike.maxCrashes,
          freeRide: this.bike.freeRide,
          totalAirTime: this.bike.totalAirTime,
          totalTricks: this.bike.totalTricksLanded,
          bestCombo: this.bike.bestFlowCombo,
          maxSpeedKmh: this.bike.maxSpeedKmh,
          riskLinesTaken: this.bike.riskLinesTaken,
          recoverySaves: this.bike.recoverySaves,
          distance: this.track.config.length,
          trackLength: this.track.config.length,
          checkpointIndex: this.track.checkpoints.length,
          checkpointCount: this.track.checkpoints.length,
          medal,
          isNewBest: isFaster,
          usingGoldGhost: this.usingGoldGhost,
          newlyCompletedChallenges: [],
          victory: true,
        };
        this.setPhase('victory');
        this.callbacks.onRunEnd(snapshot);
      } else if (ev.type === 'gameover') {
        this.audio.playGameOver();
        const prev = this.callbacks.getTrackRecord(this.trackId);
        const snapshot: RunSnapshot = {
          trackId: this.trackId,
          trackName: this.track.config.name,
          elapsedTime: this.bike.elapsedTime,
          bestTime: prev?.bestTime ?? null,
          bestScore: prev?.bestScore ?? 0,
          score: this.bike.score,
          crashes: this.bike.crashes,
          maxCrashes: this.bike.maxCrashes,
          freeRide: this.bike.freeRide,
          totalAirTime: this.bike.totalAirTime,
          totalTricks: this.bike.totalTricksLanded,
          bestCombo: this.bike.bestFlowCombo,
          maxSpeedKmh: this.bike.maxSpeedKmh,
          riskLinesTaken: this.bike.riskLinesTaken,
          recoverySaves: this.bike.recoverySaves,
          distance: Math.round(this.bike.distance),
          trackLength: this.track.config.length,
          checkpointIndex: this.bike.checkpointIndex,
          checkpointCount: this.track.checkpoints.length,
          medal: 'aucune',
          isNewBest: false,
          usingGoldGhost: this.usingGoldGhost,
          newlyCompletedChallenges: [],
          victory: false,
        };
        this.setPhase('gameover');
        this.callbacks.onRunEnd(snapshot);
      }
    }

    if (
      this.bike.crashes !== this.lastCrashReported ||
      this.bike.checkpointIndex !== this.lastCpReported
    ) {
      this.lastCrashReported = this.bike.crashes;
      this.lastCpReported = this.bike.checkpointIndex;
      this.reportDiscrete();
    }
  }

  private pollGamepadAndMergeInputs(): void {
    const padFrame = this.gamepad.poll(this.gamepadSettings);
    const st = this.gamepad.getStatus();
    if (st.connected !== this.lastGamepadConnected || st.name !== this.lastGamepadName) {
      this.lastGamepadConnected = st.connected;
      this.lastGamepadName = st.name;
      this.callbacks.onGamepadStatusChange(st);
    }

    // While user is remapping a button in GamepadModal, suppress ALL actions & navigation
    if (this.gamepadRebinding) {
      this.clearHeldInputs();
      this.mergedInput.steerAnalog = undefined;
      this.mergedInput.throttleAnalog = undefined;
      this.mergedInput.brakeRearAnalog = undefined;
      this.mergedInput.brakeFrontAnalog = undefined;
      this.mergedInput.leanAnalog = undefined;
      return;
    }

    const inMenuOrModal = this.modalOpen || this.phase !== 'playing';
    if (inMenuOrModal) {
      // Dedicated UI navigation & selection (prevents D-Up/D-Down from toggling weather/garage in menus!)
      if (padFrame.navUpPressed) this.callbacks.onGamepadNav?.('up');
      if (padFrame.navDownPressed) this.callbacks.onGamepadNav?.('down');
      if (padFrame.navLeftPressed) this.callbacks.onGamepadNav?.('left');
      if (padFrame.navRightPressed) this.callbacks.onGamepadNav?.('right');

      if (padFrame.backPressed) {
        if (this.modalOpen && this.callbacks.onCloseModals?.()) return;
        if (this.phase === 'paused' && !this.photoMode) {
          this.togglePause();
          return;
        }
        if (this.phase === 'paused' && this.photoMode) {
          this.callbacks.onCloseModals?.();
          return;
        }
      }

      if (padFrame.pausePressed) {
        if (this.modalOpen && this.callbacks.onCloseModals?.()) return;
        if (this.phase === 'paused') {
          this.togglePause();
          return;
        }
      }

      if (padFrame.confirmPressed) {
        // First try activating whatever UI control is focused via D-Pad / Stick
        if (this.callbacks.onGamepadConfirm?.()) {
          return;
        }
        if (!this.modalOpen) {
          if (this.phase === 'title') {
            this.startRun();
            return;
          }
          if (this.phase === 'paused') {
            this.togglePause();
            return;
          }
          if (this.phase === 'victory' || this.phase === 'gameover') {
            this.callbacks.onConfirmModal?.();
            return;
          }
        }
      }

      // Never leak menu navigation or trigger holds into the bike physics
      this.mergedInput.left = this.input.left;
      this.mergedInput.right = this.input.right;
      this.mergedInput.accelerate = this.input.accelerate;
      this.mergedInput.brake = this.input.brake;
      this.mergedInput.frontBrake = this.input.frontBrake;
      this.mergedInput.sprint = this.input.sprint;
      this.mergedInput.pump = this.input.pump;
      this.mergedInput.manual = this.input.manual;
      this.mergedInput.tabletop = this.input.tabletop;
      this.mergedInput.barspinPressed = this.input.barspinPressed;
      this.mergedInput.nohanderHeld = this.input.nohanderHeld;
      this.mergedInput.tailwhipPressed = this.input.tailwhipPressed;
      this.mergedInput.jumpHeld = this.input.jumpHeld;
      this.mergedInput.jumpPressed = this.input.jumpPressed;
      this.mergedInput.steerAnalog = undefined;
      this.mergedInput.throttleAnalog = undefined;
      this.mergedInput.brakeRearAnalog = undefined;
      this.mergedInput.brakeFrontAnalog = undefined;
      this.mergedInput.leanAnalog = undefined;
      return;
    }

    // Active gameplay controller triggers
    if (padFrame.weatherTogglePressed) {
      this.cycleWeather();
    }
    if (padFrame.cameraTogglePressed) {
      this.toggleCameraMode();
    }
    if (padFrame.pausePressed) {
      this.togglePause();
      return;
    }
    if (padFrame.respawnPressed) {
      this.resetToCheckpoint();
    }

    // Merge keyboard/touch + analog gamepad channels cleanly (zero GC)
    const analogTouch = this.touchSteer;
    const hasTouchSteer = analogTouch !== undefined && Math.abs(analogTouch) > 0.04;
    this.mergedInput.left = this.input.left || padFrame.steer < -0.1 || (hasTouchSteer && analogTouch < -0.1);
    this.mergedInput.right = this.input.right || padFrame.steer > 0.1 || (hasTouchSteer && analogTouch > 0.1);
    this.mergedInput.accelerate = this.input.accelerate || padFrame.throttle > 0.08;
    this.mergedInput.brake = this.input.brake || padFrame.brakeRear > 0.08;
    this.mergedInput.frontBrake = this.input.frontBrake || padFrame.brakeFront > 0.08;
    this.mergedInput.sprint = this.input.sprint || padFrame.sprint;
    this.mergedInput.pump = this.input.pump || padFrame.lean > 0.35;
    this.mergedInput.manual = this.input.manual || padFrame.manualHeld;
    this.mergedInput.tabletop = this.input.tabletop || padFrame.tabletopHeld;
    this.mergedInput.barspinPressed = this.input.barspinPressed || padFrame.barspinPressed;
    this.mergedInput.nohanderHeld = this.input.nohanderHeld;
    this.mergedInput.tailwhipPressed = this.input.tailwhipPressed;
    this.mergedInput.jumpHeld = this.input.jumpHeld || padFrame.jumpHeld;
    this.mergedInput.jumpPressed = this.input.jumpPressed || padFrame.jumpPressed;
    this.mergedInput.steerAnalog =
      Math.abs(padFrame.steer) > 0.01 ? padFrame.steer : hasTouchSteer ? analogTouch : undefined;
    this.mergedInput.throttleAnalog = padFrame.throttle > 0.01 ? padFrame.throttle : undefined;
    this.mergedInput.brakeRearAnalog = padFrame.brakeRear > 0.01 ? padFrame.brakeRear : undefined;
    this.mergedInput.brakeFrontAnalog = padFrame.brakeFront > 0.01 ? padFrame.brakeFront : undefined;
    this.mergedInput.leanAnalog = Math.abs(padFrame.lean) > 0.01 ? padFrame.lean : undefined;
  }

  private pushHudNow(): void {
    let forkHint: string | null = null;
    for (let i = 0; i < this.track.forks.length; i++) {
      const f = this.track.forks[i];
      const distAhead = this.bike.z - f.startZ;
      if (distAhead > -6 && distAhead < 68) {
        forkHint =
          f.riskSide < 0
            ? `◄ ${f.riskLabel}  |  ${f.safeLabel} ►`
            : `◄ ${f.safeLabel}  |  ${f.riskLabel} ►`;
        break;
      }
    }

    let jumpCue: { label: string; ok: boolean } | null = null;
    if (this.graphicsSettings.showJumpSpeedCue && this.phase === 'playing') {
      const kmh = Math.round(this.bike.speed * 3.1);
      for (let i = 0; i < this.track.ramps.length; i++) {
        const r = this.track.ramps[i];
        const distAhead = this.bike.z - r.z;
        if (distAhead > 4 && distAhead < 44) {
          const ok = kmh >= 54;
          jumpCue = {
            label: ok ? 'SAUT · VITESSE OK' : 'SAUT · ACCÉLÈRE',
            ok,
          };
          break;
        }
      }
    }

    let tutorialHint: string | null = null;
    if (this.graphicsSettings.showTutorialHints && this.phase === 'playing' && this.bike.elapsedTime < 14) {
      const d = this.bike.distance;
      if (d < 35) tutorialHint = 'F / Stick D avant : Pump pour gagner de la vitesse';
      else if (d < 72) tutorialHint = 'Espace : Saut · G : Manual (roue arrière)';
      else if (d < 118) tutorialHint = 'En l’air : T Tabletop · E Barspin · ←/→ Whip';
    }

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(this.bike.speed * 3.1),
      elapsedTime: this.bike.elapsedTime,
      stamina: this.bike.stamina,
      progress: this.bike.progress,
      distance: Math.round(this.bike.distance),
      checkpointIndex: this.bike.checkpointIndex,
      crashes: this.bike.crashes,
      freeRide: this.bike.freeRide,
      airborne: !this.bike.grounded,
      drifting: this.bike.drifting,
      stoppie: this.bike.stoppie,
      pumping: this.bike.pumping,
      manualActive: this.bike.manualActive,
      recoveryActive: this.bike.recoveryTimer > 0,
      sprinting: this.mergedInput.sprint && this.bike.stamina > 0.05 && this.bike.grounded,
      crashed: this.bike.crashed,
      surface: this.bike.surface,
      score: this.bike.score,
      flowCombo: this.bike.flowCombo,
      flowProgress: this.bike.flowTimer / FLOW_WINDOW,
      splitDelta: this.bike.lastSplitDelta,
      splitVisible: this.bike.lastSplitTimer > 0,
      cameraMode: this.cameraMode,
      weather: this.weather,
      ghostProgress: this.currentGhostProgress,
      forkHint,
      jumpCue,
      tutorialHint,
      wetness: this.wetness,
      activeTrickLine: !this.bike.grounded
        ? this.bike.airTricks.length > 0
          ? `AIR ${this.bike.airTricks.length}×  ${this.bike.airTrickPoints}`
          : `AIR  ${Math.round(this.bike.airTime * 100)}`
        : this.bike.wheelieActive
          ? 'WHEELIE'
          : this.bike.manualActive
            ? 'MANUAL'
            : undefined,
      trickFeed: this.bike.trickFeed,
      weightShift: this.bike.weightShift,
      suspFront: this.bike.suspensionFront,
      suspRear: this.bike.suspensionRear,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;

    this.pollGamepadAndMergeInputs();

    if (this.phase === 'playing' && !this.modalOpen) {
      this._events.length = 0;
      const bikePreset = BIKE_PRESETS[this.bikeCustom.category];
      stepBikePhysics(
        this.bike,
        this.mergedInput,
        this.track,
        rawDt,
        this._events,
        bikePreset,
        this.targetSplits,
        {
          tireCompound: this.bikeCustom.tireCompound,
          suspensionPressure: this.bikeCustom.suspensionPressure,
          difficulty: this.graphicsSettings.difficulty,
          weather: this.weather,
          brakeGrade: this.bikeCustom.brakeGrade,
          forkGrade: this.bikeCustom.forkGrade,
          reducedTreeDensity: this.graphicsSettings.treeDensity === 'reduced',
        },
      );
      if (this.weather === 'rain') {
        this.wetness = Math.min(1, this.wetness + rawDt * 0.14);
      } else {
        this.wetness = Math.max(0, this.wetness - rawDt * 0.22);
      }
      // Accumulate visible mud/grime on frame, tires & kit across mud zones; rinse slightly in water/rain
      if (this.bike.grounded && this.bike.surface === 'mud') {
        this.mudAmount = Math.min(1, this.mudAmount + rawDt * 0.22);
      } else if (this.bike.grounded && this.bike.surface === 'water') {
        this.mudAmount = Math.max(0, this.mudAmount - rawDt * 0.34);
      } else if (this.weather === 'rain') {
        this.mudAmount = Math.max(0, this.mudAmount - rawDt * 0.04);
      }
      applyBikeMud(this.bikeRig, this.mudAmount);

      this.rippleSpawnCooldown = Math.max(0, this.rippleSpawnCooldown - rawDt);
      if (this.bike.grounded && this.bike.surface === 'water' && this.bike.speed > 5.0 && this.rippleSpawnCooldown <= 0) {
        this.rippleSpawnCooldown = 0.14;
        this.spawnRipple(this.bike.x, this.bike.y + 0.08, this.bike.z);
      }
      this.input.jumpPressed = false;
      this.input.barspinPressed = false;
      this.input.tailwhipPressed = false;
      this.handleEvents(this._events);

      // Record ghost sample every 0.14s
      if (this.bike.elapsedTime - this.lastGhostSampleTime >= 0.14) {
        this.lastGhostSampleTime = this.bike.elapsedTime;
        this.recordGhostSamples.push({
          t: Number(this.bike.elapsedTime.toFixed(2)),
          x: Number(this.bike.x.toFixed(2)),
          y: Number(this.bike.y.toFixed(2)),
          z: Number(this.bike.z.toFixed(2)),
          yaw: Number(this.bike.yaw.toFixed(3)),
          pitch: Number(this.bike.pitch.toFixed(3)),
          roll: Number(this.bike.roll.toFixed(3)),
        });
      }

      // Stamp persistent tire tracks into dirt & mud
      if (
        this.bike.grounded &&
        !this.bike.crashed &&
        (this.bike.surface === 'trail' || this.bike.surface === 'mud' || this.bike.surface === 'roots') &&
        Math.abs(this.bike.z - this.lastTireMarkZ) > (this.bike.drifting ? 0.5 : 1.05)
      ) {
        this.lastTireMarkZ = this.bike.z;
        this.stampTireMark(
          this.bike.x - Math.sin(this.bike.yaw) * 0.52,
          this.bike.y,
          this.bike.z + Math.cos(this.bike.yaw) * 0.52,
          this.bike.yaw,
          this.bike.drifting,
          this.bike.surface === 'mud',
        );
      }

      // Surface-colored rooster tail spray while riding fast / drifting / splashing
      if (this.bike.grounded && !this.bike.crashed && this.bike.speed > 9.5) {
        const isMud = this.bike.surface === 'mud';
        const isWater = this.bike.surface === 'water';
        const isRock = this.bike.surface === 'rock';
        if (this.bike.drifting || isMud || isWater || Math.random() < (this.bike.speed / 35) * 0.45) {
          const pCol = isWater
            ? this._waterColor
            : isMud
              ? this._mudColor
              : isRock
                ? this._sparkColor
                : this._dirtColor;
          this.spawnDust(
            this.bike.x - Math.sin(this.bike.yaw) * 0.65,
            this.bike.y,
            this.bike.z + Math.cos(this.bike.yaw) * 0.65,
            this.bike.drifting || isMud || isWater ? 2 : 1,
            this.bike.drifting ? 2.5 : 0.9,
            isWater ? 1.8 : isMud ? 1.15 : 0.9,
            pCol,
          );
        }
      }

      // Subtle tactile rumble on root gardens & mud
      if (this.bike.grounded && !this.bike.crashed && this.bike.surface === 'roots' && Math.random() < 0.2) {
        this.gamepad.triggerRumble(0.08, 0.24, 45, this.gamepadSettings);
      }

      const brakingWet =
        (this.mergedInput.brake || this.mergedInput.frontBrake) &&
        (this.weather === 'rain' || this.bike.surface === 'water' || this.bike.surface === 'mud');
      const riverProx = this.computeRiverProximity(this.bike.x, this.bike.z);
      this.audio.updateContinuous(
        true,
        this.bike.speed,
        this.bike.grounded,
        this.bike.drifting,
        this.bike.surface,
        this.bike.pedaling,
        this.weather,
        rawDt,
        brakingWet,
        riverProx,
      );
      this.syncBikeVisual(rawDt);
      this.updateGhost(this.bike.elapsedTime);

      if (now - this.lastHudPushMs >= 50) {
        this.lastHudPushMs = now;
        this.pushHudNow();
      }
    }

    if (this.garageMode) {
      this.dayClock += rawDt;
      if (!this.garageAutoSpin && this.garageLastDragMs > 0 && now - this.garageLastDragMs > 6000) {
        this.garageAutoSpin = true;
      }
      if (this.garageAutoSpin) {
        this.garageTurntableAngle += rawDt * 0.28;
      }
      const horiz = Math.cos(this.garagePitch) * this.garageDist;
      const py = this.garageTargetY + Math.sin(this.garagePitch) * this.garageDist;
      const px = Math.sin(this.garageYaw) * horiz;
      const pz = Math.cos(this.garageYaw) * horiz;
      const alpha = 1 - Math.exp(-9 * rawDt);
      this.camera.position.lerp(this._desiredCamPos.set(px, py, pz), alpha);
      this._camTarget.lerp(this._desiredCamTarget.set(0, this.garageTargetY, 0), alpha);
      this.camera.lookAt(this._camTarget);
      this.syncBikeForGarage(rawDt);
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    this.updateParticles(rawDt);
    this.updateLivingWorld(rawDt);
    this.updateCamera(rawDt);
    if (this.skyDome) {
      this.skyDome.position.copy(this.camera.position);
    }
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private syncInputFromKeys(): void {
    this.input.left =
      this.keySet.has('ArrowLeft') || this.keySet.has('KeyA') || this.keySet.has('KeyQ');
    this.input.right = this.keySet.has('ArrowRight') || this.keySet.has('KeyD');
    this.input.accelerate =
      this.keySet.has('ArrowUp') || this.keySet.has('KeyW') || this.keySet.has('KeyZ');
    this.input.brake = this.keySet.has('ArrowDown') || this.keySet.has('KeyS');
    this.input.frontBrake = this.keySet.has('KeyX');
    this.input.sprint = this.keySet.has('ShiftLeft') || this.keySet.has('ShiftRight');
    this.input.pump =
      this.keySet.has('KeyF') || this.keySet.has('ControlLeft') || this.keySet.has('ControlRight');
    this.input.manual = this.keySet.has('KeyG');
    this.input.tabletop = this.keySet.has('KeyT');
    this.input.nohanderHeld = this.keySet.has('KeyN');
    this.input.jumpHeld = this.keySet.has('Space');
  }

  private updateLivingWorld(dt: number): void {
    this.dayClock += dt;

    // Synchronize GPU wind shader across trees, shrubs, flowers & trail-edge grass tufts
    this.windUniforms.uTime.value = this.dayClock;

    // Animate drifting clouds & twinkling stars on sky dome
    if (this.skyDome) {
      const sMat = this.skyDome.material as THREE.ShaderMaterial;
      if (sMat.uniforms?.uTime) sMat.uniforms.uTime.value = this.dayClock;
    }

    // Animate scrolling flowing water normal map underneath bridges
    this.textures.waterNormal.offset.x = (this.dayClock * 0.38) % 1;
    this.textures.waterNormal.offset.y = (this.dayClock * 0.07) % 1;

    // Gentle valley mist wisp drift across river ravines
    for (let i = 0; i < this.fogWisps.length; i++) {
      const w = this.fogWisps[i];
      const baseX = Number(w.userData.baseX ?? w.position.x);
      const ph = Number(w.userData.phase ?? 0);
      w.position.x = baseX + Math.sin(this.dayClock * 0.18 + ph) * 5.2;
    }

    // Dynamic rain wetness PBR lookdev (wet dirt, damp wood planks, glossy wet bike clearcoat)
    if (this.terrainMat) {
      this.terrainMat.roughness = 0.96 - this.wetness * 0.34;
    }
    for (let i = 0; i < this.bridgeDeckMats.length; i++) {
      this.bridgeDeckMats[i].roughness = 0.92 - this.wetness * 0.44;
    }
    if (this.bikeRig?.frameMat && this.mudAmount < 0.04) {
      this.bikeRig.frameMat.clearcoat = 0.92 + this.wetness * 0.08;
      this.bikeRig.frameMat.clearcoatRoughness = Math.max(0.03, 0.1 - this.wetness * 0.07);
    }
    // Animate cascading alpine waterfalls and rising base mist
    for (let i = 0; i < this.waterfallSheets.length; i++) {
      const m = this.waterfallSheets[i].material as THREE.MeshPhysicalMaterial;
      if (m.normalMap) {
        m.normalMap.offset.y = (this.dayClock * 1.45) % 1;
      }
    }
    for (let i = 0; i < this.waterfallMists.length; i++) {
      const mist = this.waterfallMists[i];
      const ph = Number(mist.userData.mistPhase ?? 0);
      const pulse = 0.88 + Math.sin(this.dayClock * 2.2 + ph) * 0.14;
      mist.scale.setScalar(pulse);
    }

    // Optional dynamic weather cycle (every ~45s)
    if (this.graphicsSettings.dynamicWeather && this.phase === 'playing') {
      if (Math.floor(this.dayClock / 45) !== Math.floor((this.dayClock - dt) / 45)) {
        this.cycleWeather();
      }
    }

    // Subtle day/night sun drift when enabled
    if (this.graphicsSettings.dayNightCycle) {
      const ang = this.dayClock * 0.04;
      this.sunLight.position.x = this.bike.x + Math.cos(ang) * 34;
      this.sunLight.position.y = this.bike.y + Math.max(10, Math.sin(ang) * 38);
    }

    // Drifting forest leaves / pine needles around the rider
    if (this.leafMesh) {
      const bx = this.bike.x;
      const by = this.bike.y;
      const bz = this.bike.z;
      for (let i = 0; i < LEAF_COUNT; i++) {
        const k = i * 4;
        this.leafData[k] += Math.sin(this.dayClock * 0.9 + i) * dt * 1.1 + dt * 0.3;
        this.leafData[k + 1] -= dt * (0.65 + (i % 3) * 0.18);
        this.leafData[k + 3] += dt * (1.8 + (i % 4) * 0.4);
        if (this.leafData[k + 1] < -1.5) {
          this.leafData[k] = (Math.random() - 0.5) * 32;
          this.leafData[k + 1] = 8.5 + Math.random() * 4;
          this.leafData[k + 2] = (Math.random() - 0.5) * 32;
        }
        this._vec3.set(
          bx + this.leafData[k],
          by + this.leafData[k + 1],
          bz + this.leafData[k + 2],
        );
        this._quat.setFromEuler(
          this._euler.set(this.leafData[k + 3], this.leafData[k + 3] * 0.7, 0),
        );
        this._scale3.setScalar(0.8 + (i % 3) * 0.25);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        this.leafMesh.setMatrixAt(i, this._mat4);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    // Animated deer grazing peacefully along forest edges
    for (let i = 0; i < this.deerList.length; i++) {
      const deer = this.deerList[i];
      const head = deer.getObjectByName('deerHead');
      if (head) {
        const ph = (deer.userData.phase as number) ?? 0;
        head.rotation.x = Math.max(0, Math.sin(this.dayClock * 0.7 + ph)) * 0.58;
      }
    }

    // Shimmering mountain streams underneath bridges
    for (let i = 0; i < this.streamMeshes.length; i++) {
      const mat = this.streamMeshes[i].material as THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
      mat.opacity = 0.76 + Math.sin(this.dayClock * 3.5 + i) * 0.08;
    }

    // Live AI rival cyclists following slope pitch and perpendicular lane offset
    for (let i = 0; i < this.aiRiders.length; i++) {
      const ai = this.aiRiders[i];
      if (this.phase === 'playing') {
        ai.z -= ai.speed * dt;
        if (ai.z < -this.track.config.length + 30) {
          ai.z = -52 - i * 68;
        }
      }
      ai.phase += dt * (ai.speed * 0.45);
      const ayaw = getTrackTangentYaw(ai.z, this.trackId);
      const nx = Math.cos(ayaw);
      const nz = Math.sin(ayaw);
      const ax = getTrackCenterX(ai.z, this.trackId) + ai.laneOffset * nx;
      const az = ai.z + ai.laneOffset * nz;
      const ay = getGroundInfo(ax, az, this.trackId).height;
      const yAhead = getGroundInfo(getTrackCenterX(ai.z - 2.0, this.trackId), ai.z - 2.0, this.trackId).height;
      const yBehind = getGroundInfo(getTrackCenterX(ai.z + 2.0, this.trackId), ai.z + 2.0, this.trackId).height;
      const pitch = Math.atan2(yAhead - yBehind, 4.0) * 0.78;
      const nextYaw = getTrackTangentYaw(ai.z - 4, this.trackId);
      const lean = Math.max(-0.42, Math.min(0.42, (nextYaw - ayaw) * 2.2));
      ai.rig.root.position.set(ax, ay, az);
      ai.rig.root.rotation.y = -ayaw;
      ai.rig.bodyPivot.rotation.order = 'YXZ';
      ai.rig.bodyPivot.rotation.x = pitch;
      ai.rig.bodyPivot.rotation.z = lean;
      ai.rig.forkPivot.rotation.y = -lean * 0.35;
      updateBikeRigPose(
        ai.rig,
        ai.phase,
        true,
        ai.phase * 2.2,
        false,
        dt,
        0.22,
        0.18,
        0.2,
        lean * 0.4,
        0,
        0,
        false,
        false,
      );
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Escape') {
      if (this.modalOpen && this.callbacks.onCloseModals?.()) return;
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
      return;
    }

    if (this.phase === 'title' && !this.modalOpen && (code === 'Enter' || code === 'Space')) {
      this.startRun();
      return;
    }

    if (code === 'KeyP') {
      if (this.modalOpen && this.callbacks.onCloseModals?.()) return;
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
      return;
    }

    if (code === 'KeyM') {
      this.setMuted(!this.audio.isMuted());
      return;
    }

    if (code === 'KeyC' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.toggleCameraMode();
      return;
    }

    if (code === 'KeyV') {
      this.cycleWeather();
      return;
    }

    if (code === 'KeyR' && this.phase === 'playing') {
      this.resetToCheckpoint();
      return;
    }

    if (code === 'Space' && !this.keySet.has('Space') && this.phase === 'playing') {
      this.input.jumpPressed = true;
    }

    if (code === 'KeyE' && !this.keySet.has('KeyE') && this.phase === 'playing') {
      this.input.barspinPressed = true;
    }

    if ((code === 'KeyY' || code === 'KeyU') && !this.keySet.has(code) && this.phase === 'playing') {
      this.input.tailwhipPressed = true;
    }

    this.keySet.add(code);
    this.syncInputFromKeys();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keySet.delete(e.code);
    this.syncInputFromKeys();
  };

  private onGamepadConnected = (): void => {
    const st = this.gamepad.getStatus();
    this.callbacks.onGamepadStatusChange(st);
  };

  private onWindowBlur = (): void => {
    this.clearHeldInputs();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadConnected);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadConnected);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.textures?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
