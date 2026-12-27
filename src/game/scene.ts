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
  createBikeRiderRig,
  createBonusGateMesh,
  createCheckpointArch,
  createChevronSignMesh,
  createCourseTapeRibbon,
  createCourseTapeTexture,
  createDeerMesh,
  createDisplacedBoulderGeometry,
  createFinishArch,
  createFlagMeshes,
  createForkSignMesh,
  createGhostRiderMesh,
  createMountainSkyDome,
  createPuddleMesh,
  createRadarBoardMesh,
  createRampMesh,
  createSpectatorMesh,
  createStreamRibbon,
  createSummitChalet,
  updateBikeRigPose,
  type BikeRig,
  type RadarBoardHandle,
} from './models';
import { createInitialBikeState, FLOW_WINDOW, respawnAtCheckpoint, stepBikePhysics } from './physics';
import { DEFAULT_GRAPHICS_SETTINGS } from './settings';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  buildTrackData,
  calculateMedal,
  formatDelta,
  generateGoldPaceGhost,
  getGroundInfo,
  getSurfaceZoneAtZ,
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
  private flagsGroup: THREE.Group | null = null;
  private birdsGroup = new THREE.Group();
  private spectators: THREE.Group[] = [];
  private deerList: THREE.Group[] = [];
  private aiRiders: Array<{ rig: BikeRig; z: number; laneOffset: number; speed: number; phase: number }> = [];
  private streamMeshes: THREE.Mesh[] = [];
  private leafMesh!: THREE.InstancedMesh;
  private leafData: Float32Array = new Float32Array(LEAF_COUNT * 4);
  private headlamp!: THREE.PointLight;
  private dayClock = 0;
  private radarBoards: RadarBoardHandle[] = [];
  private racingLineGroup: THREE.Group | null = null;
  private shrubInst: THREE.InstancedMesh | null = null;
  private wetness = 0;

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

  // Pooled particles (dirt, mud, water, sparks) & rain streaks
  private particleMesh!: THREE.InstancedMesh;
  private particles: DustParticle[] = [];
  private particleCursor = 0;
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
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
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
    this.headlamp.intensity = this.weather === 'night' ? 8.5 : this.weather === 'dusk' ? 2.2 : 0;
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

    this.applyWeatherLighting();
    this.buildTerrainRibbon();
    this.buildBridges();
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
    const zStep = 3.0;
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
        const info = getGroundInfo(x, z, this.trackId);
        const y = info.surface === 'bridge' ? info.height - 4.4 : info.height;

        positions.push(x, y, z);
        uvs.push(ox * 0.14, -z * 0.14);

        const absDx = info.distFromCenter;
        const noise = 0.5 + 0.5 * Math.sin(x * 0.18 + z * 0.14);

        if (absDx <= info.halfWidth) {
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
      bumpMap: this.textures.groundBump,
      bumpScale: 0.1,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
    });

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.worldGroup.add(terrain);
  }

  private buildBridges(): void {
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodAlbedo,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.05,
      roughness: 0.86,
      metalness: 0.02,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x4b3523,
      roughness: 0.9,
    });

    this.track.bridges.forEach((b) => {
      const segs = 12;
      const dz = (b.startZ - b.endZ) / segs;
      for (let i = 0; i < segs; i++) {
        const z0 = b.startZ - i * dz;
        const z1 = z0 - dz;
        const zm = (z0 + z1) * 0.5;
        const xm = getTrackCenterX(zm, this.trackId);
        const ym = getTrackElevation(zm, this.trackId) + 0.08;
        const x0 = getTrackCenterX(z0, this.trackId);
        const x1 = getTrackCenterX(z1, this.trackId);
        const y0 = getTrackElevation(z0, this.trackId);
        const y1 = getTrackElevation(z1, this.trackId);
        const yaw = Math.atan2(x1 - x0, dz);
        const pitch = Math.atan2(y1 - y0, dz);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.24, dz + 0.2), deckMat);
        deck.position.set(xm, ym, zm);
        deck.rotation.order = 'YXZ';
        deck.rotation.y = -yaw;
        deck.rotation.x = pitch;
        deck.receiveShadow = true;
        deck.castShadow = !this.isSoftwareGl;
        this.worldGroup.add(deck);

        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, dz + 0.12), postMat);
          rail.position.set(
            xm + side * (b.width * 0.48) * Math.cos(yaw),
            ym + 0.42,
            zm + side * (b.width * 0.48) * Math.sin(yaw),
          );
          rail.rotation.order = 'YXZ';
          rail.rotation.y = -yaw;
          rail.rotation.x = pitch;
          this.worldGroup.add(rail);

          if (i % 3 === 0) {
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 7.2, 6), postMat);
            pillar.position.set(
              xm + side * (b.width * 0.42) * Math.cos(yaw),
              ym - 3.6,
              zm + side * (b.width * 0.42) * Math.sin(yaw),
            );
            this.worldGroup.add(pillar);
          }
        }
      }
    });
  }

  private buildDistantPeaks(): void {
    const p = this.track.config.palette;
    const baseRock = new THREE.Color(p.rockColor).lerp(new THREE.Color(p.fogColor), 0.32);
    const snowCol = new THREE.Color('#F2ECE3').lerp(new THREE.Color(p.fogColor), 0.25);

    const makeRidgePeak = (radius: number, height: number, seed: number): THREE.Mesh => {
      const geo = new THREE.ConeGeometry(radius, height, 7, 3);
      const pos = geo.attributes.position;
      const colors: number[] = [];
      const col = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const hNorm = (y + height * 0.5) / height;
        if (hNorm < 0.96) {
          const j = 0.78 + 0.38 * Math.sin(x * 0.05 + seed) + 0.24 * Math.cos(z * 0.04 - seed * 1.4);
          x *= j * 1.45;
          z *= j * 0.85;
          y += Math.sin(x * 0.03 + seed) * height * 0.09 * (1 - hNorm * 0.5);
          pos.setXYZ(i, x, y, z);
        }
        const snowBlend = Math.max(0, Math.min(1, (hNorm - 0.62) / 0.26));
        col.copy(baseRock).lerp(snowCol, snowBlend);
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        flatShading: true,
      });
      return new THREE.Mesh(geo, mat);
    };

    const peaks: Array<[number, number, number, number, number]> = [
      [-190, 95, -260, 95, 195],
      [215, 92, -310, 105, 205],
      [-235, 62, -560, 125, 240],
      [210, 56, -650, 130, 250],
      [-30, 48, -980, 170, 300],
      [-210, 45, -900, 145, 265],
      [220, 42, -910, 150, 270],
    ];
    peaks.forEach(([x, y, z, r, h], idx) => {
      const m = makeRidgePeak(r, h, idx * 2.3 + (this.trackId === 'granit' ? 5.1 : 0));
      m.position.set(x, y, z);
      m.rotation.y = (idx - 3) * 0.35;
      this.worldGroup.add(m);
    });
  }

  private buildPropsAndForest(): void {
    const p = this.track.config.palette;

    const chaletX = SUMMIT_CHALET_POS.x;
    const chaletZ = SUMMIT_CHALET_POS.z;
    const chaletY = getGroundInfo(chaletX, chaletZ, this.trackId).height - 0.15;
    this.worldGroup.add(createSummitChalet(chaletX, chaletY, chaletZ, -1.08, this.textures));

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
      const py = getGroundInfo(px, pz, this.trackId).height;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.45), startPostMat);
      post.position.set(px, py + 1.1, pz);
      post.castShadow = !this.isSoftwareGl;
      this.worldGroup.add(post);

      const band = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.32, 0.49), capMat);
      band.position.set(px, py + 1.95, pz);
      this.worldGroup.add(band);

      for (let f = 0; f < 5; f++) {
        const fz = -4.5 - f * 4.2;
        const fx = side * 6.45;
        const fy = getGroundInfo(fx, fz, this.trackId).height;
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.35, 6), startPostMat);
        fp.position.set(fx, fy + 0.55, fz);
        fp.castShadow = !this.isSoftwareGl;
        this.worldGroup.add(fp);

        if (f < 4) {
          const fzNext = fz - 4.2;
          const fyNext = getGroundInfo(fx, fzNext, this.trackId).height;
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

    this.track.forks.forEach((fk) => {
      this.worldGroup.add(createForkSignMesh(fk));
    });

    this.spectators = [];
    this.deerList = [];
    this.streamMeshes = [];
    this.aiRiders = [];
    this.radarBoards = [];
    this.racingLineGroup = null;
    this.shrubInst = null;

    // Authentic red/white (left) & blue/white (right) DH race course tape along outer trail edges
    const tapeLeft: THREE.Vector3[] = [];
    const tapeRight: THREE.Vector3[] = [];
    const tapeLen = Math.min(this.track.config.length - 40, 1100);
    for (let z = -22; z >= -tapeLen; z -= 7) {
      const cx = getTrackCenterX(z, this.trackId);
      const yaw = getTrackTangentYaw(z, this.trackId);
      const hw = getTrailHalfWidth(z, this.trackId) + 0.85;
      // Forward tangent in (x,z) is (+sin(yaw), -cos(yaw)); right normal is (+cos(yaw), +sin(yaw))
      const nx = Math.cos(yaw);
      const nz = Math.sin(yaw);
      const lx = cx - nx * hw;
      const lz = z - nz * hw;
      const rx = cx + nx * hw;
      const rz = z + nz * hw;
      tapeLeft.push(new THREE.Vector3(lx, getGroundInfo(lx, lz, this.trackId).height, lz));
      tapeRight.push(new THREE.Vector3(rx, getGroundInfo(rx, rz, this.trackId).height, rz));
    }
    const tapeRedTex = createCourseTapeTexture('#d63628');
    const tapeBlueTex = createCourseTapeTexture('#2868c8');
    this.worldGroup.add(createCourseTapeRibbon(tapeLeft, tapeRight, tapeRedTex, tapeBlueTex));

    // Shimmering mountain streams crossing the track
    const streamZones = [-190, -520, -910];
    for (const sz of streamZones) {
      if (Math.abs(sz) < this.track.config.length - 120) {
        const sx = getTrackCenterX(sz, this.trackId);
        const sy = getGroundInfo(sx, sz, this.trackId).height;
        const sm = createStreamRibbon(sx, sy, sz, 28, getTrackTangentYaw(sz, this.trackId) * 0.4);
        this.streamMeshes.push(sm);
        this.worldGroup.add(sm);
      }
    }

    // Alpine deer grazing peacefully near forest edges
    const deerOffsets = [-82, -240, -410, -680, -1040];
    deerOffsets.forEach((dz, idx) => {
      if (Math.abs(dz) > this.track.config.length - 100) return;
      const side = idx % 2 === 0 ? -1 : 1;
      const dx = getTrackCenterX(dz, this.trackId) + side * (11.5 + (idx % 3) * 2.2);
      const dy = getGroundInfo(dx, dz, this.trackId).height;
      const deer = createDeerMesh(idx * 1.7);
      deer.position.set(dx, dy, dz);
      deer.rotation.y = side > 0 ? -Math.PI * 0.65 : Math.PI * 0.65;
      this.deerList.push(deer);
      this.worldGroup.add(deer);
    });

    // 2 Live AI rival cyclists riding the mountain trail
    const aiPalettes = [
      { frameColor: '#36B37E', rimColor: '#1C2123', helmetColor: '#F4C94E', jerseyColor: '#2F6F8F' },
      { frameColor: '#F4C94E', rimColor: '#E8632B', helmetColor: '#1D2224', jerseyColor: '#B83A3A' },
    ];
    aiPalettes.forEach((pal, idx) => {
      const rig = createBikeRiderRig(this.textures);
      applyBikeCustomization(rig, {
        category: idx === 0 ? 'enduro' : 'downhill',
        tireCompound: 'mixed',
        suspensionPressure: 0.5,
        ...pal,
      });
      this.worldGroup.add(rig.root);
      this.aiRiders.push({
        rig,
        z: -24 - idx * 45,
        laneOffset: idx === 0 ? -1.4 : 1.5,
        speed: 13.5 + idx * 1.8,
        phase: idx * 2.1,
      });
    });

    const fanColors = [0xe8632b, 0x3b6e8c, 0xd9a845, 0x4b7f5a, 0xa8423c, 0x6f5a87];
    this.track.bonusGates.forEach((g) => {
      this.worldGroup.add(createBonusGateMesh(g));
      if (g.kind === 'radar') {
        const boardX = g.x + g.halfWidth + 2.1;
        const boardY = getGroundInfo(boardX, g.z, this.trackId).height;
        const handle = createRadarBoardMesh(g.id, boardX, boardY, g.z, g.yaw);
        this.radarBoards.push(handle);
        this.worldGroup.add(handle.group);
      }
    });

    this.track.checkpoints.forEach((cp, idx) => {
      this.worldGroup.add(createCheckpointArch(cp, this.textures));
      // Cluster cheering alpine spectators safely off-trail beside checkpoints
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        const sx = cp.x + side * (cp.halfWidth + 2.4 + (idx % 2) * 0.7);
        const sz = cp.z + (s === 0 ? 1.4 : -1.2);
        const sy = getGroundInfo(sx, sz, this.trackId).height;
        const fan = createSpectatorMesh(
          sx,
          sy,
          sz,
          side < 0 ? 1.35 : -1.35,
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
      const sy = getGroundInfo(sx, sz, this.trackId).height;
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

    // Instanced pine & golden larch forest (deeply anchored trunks prevent slope floating)
    const allTrees = this.track.scenicTrees;
    const trees =
      this.graphicsSettings.treeDensity === 'reduced'
        ? allTrees.filter((_, idx) => idx % 2 === 0)
        : allTrees;
    if (trees.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 4.4, 6);
      trunkGeo.translate(0, 0.6, 0); // extends 1.6m underground below origin!
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.94 });

      const frondLowGeo = new THREE.ConeGeometry(2.05, 3.0, 7);
      frondLowGeo.translate(0, 2.55, 0);
      const frondMidGeo = new THREE.ConeGeometry(1.58, 2.8, 7);
      frondMidGeo.translate(0, 4.35, 0);
      const frondTopGeo = new THREE.ConeGeometry(1.06, 2.5, 7);
      frondTopGeo.translate(0, 5.95, 0);

      const frondMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        flatShading: true,
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
      const lowInst = new THREE.InstancedMesh(frondLowGeo, frondMat, trees.length);
      const midInst = new THREE.InstancedMesh(frondMidGeo, frondMat, trees.length);
      const topInst = new THREE.InstancedMesh(frondTopGeo, frondMat, trees.length);
      lowInst.castShadow = !this.isSoftwareGl;
      midInst.castShadow = !this.isSoftwareGl;
      topInst.castShadow = !this.isSoftwareGl;

      const darkCol = new THREE.Color(p.pineDark);
      const lightCol = new THREE.Color(p.pineLight);
      const larchCol = new THREE.Color('#B5893B');

      trees.forEach((tr, i) => {
        this._vec3.set(tr.x, tr.y - 0.32, tr.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tr.yaw);
        this._scale3.setScalar(tr.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);

        trunkInst.setMatrixAt(i, this._mat4);
        lowInst.setMatrixAt(i, this._mat4);
        midInst.setMatrixAt(i, this._mat4);
        topInst.setMatrixAt(i, this._mat4);

        const isLarch = (this.trackId === 'pins' || this.trackId === 'park') && tr.tint > 0.84;
        if (isLarch) {
          this._color.copy(larchCol).multiplyScalar(0.88 + (tr.tint - 0.84) * 1.4);
        } else {
          this._color.copy(darkCol).lerp(lightCol, tr.tint);
        }
        lowInst.setColorAt(i, this._color);
        this._color.multiplyScalar(1.08);
        midInst.setColorAt(i, this._color);
        this._color.multiplyScalar(1.08);
        topInst.setColorAt(i, this._color);
      });

      trunkInst.computeBoundingSphere();
      lowInst.computeBoundingSphere();
      midInst.computeBoundingSphere();
      topInst.computeBoundingSphere();
      this.worldGroup.add(trunkInst, lowInst, midInst, topInst);
    }

    const shrubs = this.track.scenicShrubs;
    if (shrubs.length > 0) {
      const shrubGeo = new THREE.DodecahedronGeometry(0.62, 0);
      shrubGeo.scale(1.25, 0.72, 1.15);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        flatShading: true,
      });
      const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubs.length);
      const shrubDark = new THREE.Color(p.grassAltColor).multiplyScalar(0.95);
      const shrubLight = new THREE.Color(p.pineLight).lerp(new THREE.Color('#7C9654'), 0.45);
      shrubs.forEach((sh, i) => {
        this._vec3.set(sh.x, sh.y + 0.1 * sh.scale, sh.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sh.yaw);
        this._scale3.setScalar(sh.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        shrubInst.setMatrixAt(i, this._mat4);
        this._color.copy(shrubDark).lerp(shrubLight, sh.tint);
        shrubInst.setColorAt(i, this._color);
      });
      shrubInst.computeBoundingSphere();
      this.shrubInst = shrubInst;
      this.worldGroup.add(shrubInst);
    }

    const flowers = this.track.scenicFlowers;
    if (flowers.length > 0) {
      const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
      const flowerMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        flatShading: true,
      });
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowers.length);
      const palette = [
        new THREE.Color('#F2D06B'),
        new THREE.Color('#F6F1E7'),
        new THREE.Color('#E88B5A'),
      ];
      flowers.forEach((fl, i) => {
        this._vec3.set(fl.x, fl.y, fl.z);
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
      bumpMap: this.textures.rockBump,
      bumpScale: 0.08,
      roughness: 0.92,
      flatShading: true,
    });
    const baseRockCol = new THREE.Color(p.rockColor);
    const rocks = this.track.scenicRocks;
    if (rocks.length > 0) {
      const rockInst = new THREE.InstancedMesh(boulderGeo, boulderMat, rocks.length);
      rockInst.receiveShadow = true;
      rocks.forEach((rk, i) => {
        this._vec3.set(rk.x, rk.y + rk.height * 0.28, rk.z);
        this._quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rk.yaw);
        this._scale3.set(rk.scale * 1.15, rk.scale * 0.85, rk.scale);
        this._mat4.compose(this._vec3, this._quat, this._scale3);
        rockInst.setMatrixAt(i, this._mat4);
        this._color.copy(baseRockCol).multiplyScalar(0.84 + rk.tint * 0.34);
        rockInst.setColorAt(i, this._color);
      });
      rockInst.computeBoundingSphere();
      this.worldGroup.add(rockInst);
    }

    const logGeo = new THREE.CylinderGeometry(0.32, 0.36, 3.0, 8);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodAlbedo,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.05,
      roughness: 0.92,
    });
    const obsBoulderMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.rockColor).multiplyScalar(0.95),
      bumpMap: this.textures.rockBump,
      bumpScale: 0.1,
      roughness: 0.88,
      flatShading: true,
    });

    this.track.obstacles.forEach((obs) => {
      if (obs.kind === 'log') {
        const m = new THREE.Mesh(logGeo, logMat);
        m.position.set(obs.x, obs.y + 0.26, obs.z);
        m.rotation.y = -obs.yaw;
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        this.worldGroup.add(m);
      } else {
        const m = new THREE.Mesh(boulderGeo, obsBoulderMat);
        m.position.set(obs.x, obs.y + obs.height * 0.35, obs.z);
        m.rotation.y = obs.yaw;
        m.scale.set(obs.scale, obs.scale * 0.9, obs.scale * 0.92);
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

    // Gentle wind flutter on trail flags, shrub sway, cheering spectators & circling alpine birds
    const t = this.tourTime + this.bike.elapsedTime;
    if (this.flagsGroup) {
      const children = this.flagsGroup.children;
      const flutter = Math.sin(t * 4.2) * 0.08;
      for (let i = 0; i < children.length; i += 2) {
        const cloth = children[i].children[1];
        if (cloth) cloth.rotation.y = (i % 4 === 0 ? 0.35 : Math.PI - 0.35) + flutter * (i % 3 === 0 ? 1 : -1);
      }
    }
    if (this.shrubInst) {
      this.shrubInst.rotation.z = Math.sin(t * 2.1) * 0.008;
    }
    for (let i = 0; i < this.spectators.length; i++) {
      const fan = this.spectators[i];
      const ph = Number(fan.userData.phase ?? 0);
      const baseY = Number(fan.userData.baseY ?? fan.position.y);
      const armPivot = fan.userData.armPivot as THREE.Group | undefined;
      if (armPivot) armPivot.rotation.z = -0.35 + Math.sin(t * 6.0 + ph) * 0.55;
      fan.position.y = baseY + Math.abs(Math.sin(t * 3.6 + ph)) * 0.12;
    }
    this.birdsGroup.position.set(this.bike.x, this.bike.y + 38, this.bike.z - 65);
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

  private snapCameraForTitle(): void {
    this._camPos.set(4.1, this.bike.y + 3.0, this.bike.z + 6.4);
    this._camTarget.set(0.6, this.bike.y - 0.6, this.bike.z - 14.5);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camTarget);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
  }

  private snapCameraBehindBike(): void {
    const b = this.bike;
    const fwdX = Math.sin(b.yaw);
    const fwdZ = -Math.cos(b.yaw);
    this._camPos.set(b.x - fwdX * 7.8, b.y + 4.2, b.z - fwdZ * 7.8);
    this._camTarget.set(b.x + fwdX * 9.5, b.y - 1.1, b.z + fwdZ * 9.5);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camTarget);
  }

  private updateCamera(dt: number): void {
    const b = this.bike;
    if (this.photoMode && this.phase === 'paused') {
      const horiz = Math.cos(this.photoPitch) * this.photoDist;
      const py = b.y + 1.0 + Math.sin(this.photoPitch) * this.photoDist;
      const px = b.x + Math.sin(this.photoYaw - b.yaw) * horiz;
      const pz = b.z + Math.cos(this.photoYaw - b.yaw) * horiz;
      this.camera.position.set(px, py, pz);
      this.camera.lookAt(b.x, b.y + 0.85, b.z);
      if (Math.abs(this.camera.fov - 50) > 0.2) {
        this.camera.fov += (50 - this.camera.fov) * (1 - Math.exp(-10 * dt));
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
      this._desiredCamTarget.set(lookAheadX * 0.65, lookAheadY + 0.8, b.z - 28);
      const damp = 1 - Math.exp(-2.8 * dt);
      this._camPos.lerp(this._desiredCamPos, damp);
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
      this.camera.position.set(
        b.x - fwdX * 0.05 + sx,
        b.y + 1.46 + headDrop + sy,
        b.z - fwdZ * 0.05,
      );
      this._camTarget.set(
        b.x + fwdX * 8.2,
        b.y + 0.12 + headDrop * 0.45,
        b.z + fwdZ * 8.2,
      );
      this.camera.lookAt(this._camTarget);
      const targetFov = 74 + Math.max(0, (b.speed - 12) * 0.6);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Tighter, visceral athletic chase camera for winding switchbacks & berms
    const dist = 6.2 + Math.min(2.2, b.speed * 0.075);
    const height = 3.15 + Math.min(1.2, b.airTime * 0.55);

    this._desiredCamPos.set(b.x - fwdX * dist, b.y + height, b.z - fwdZ * dist);
    this._desiredCamTarget.set(b.x + fwdX * 10.5, b.y - 0.7, b.z + fwdZ * 10.5);

    const posAlpha = 1 - Math.exp(-8.5 * dt);
    const tgtAlpha = 1 - Math.exp(-11.5 * dt);
    this._camPos.lerp(this._desiredCamPos, posAlpha);
    this._camTarget.lerp(this._desiredCamTarget, tgtAlpha);

    const shakeAmt = b.trauma * b.trauma * 0.42;
    const shakeX = shakeAmt * (Math.random() - 0.5) * 2;
    const shakeY = shakeAmt * (Math.random() - 0.5) * 2;

    this.camera.position.set(this._camPos.x + shakeX, this._camPos.y + shakeY, this._camPos.z);
    this.camera.lookAt(this._camTarget);
    // Subtle horizon bank matching bike lean inside berms
    this.camera.rotateZ(b.roll * -0.14);

    const targetFov = 58 + Math.max(0, (b.speed - 12) * 0.72) + (b.grounded ? 0 : 2.5);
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
        this.spawnDust(this.bike.x, this.bike.y, this.bike.z, 12, 3.6, 2.4, this._waterColor);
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

    // Handle global controller UI/action triggers
    if (padFrame.backPressed && this.modalOpen && this.callbacks.onCloseModals?.()) {
      return;
    }
    if (padFrame.garageTogglePressed && (this.phase === 'title' || this.phase === 'paused')) {
      this.callbacks.onToggleGarage?.();
    }
    if (padFrame.weatherTogglePressed) {
      this.cycleWeather();
    }
    if (padFrame.cameraTogglePressed && (this.phase === 'playing' || this.phase === 'paused')) {
      this.toggleCameraMode();
    }
    if (padFrame.pausePressed) {
      if (this.modalOpen && this.callbacks.onCloseModals?.()) return;
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
    }
    if (padFrame.respawnPressed && this.phase === 'playing') {
      this.resetToCheckpoint();
    }
    if (padFrame.confirmPressed && !this.modalOpen) {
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

    // Merge keyboard/touch + analog gamepad channels cleanly (zero GC)
    this.mergedInput.left = this.input.left || padFrame.steer < -0.1;
    this.mergedInput.right = this.input.right || padFrame.steer > 0.1;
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
    this.mergedInput.steerAnalog = Math.abs(padFrame.steer) > 0.01 ? padFrame.steer : undefined;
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
        },
      );
      if (this.weather === 'rain') {
        this.wetness = Math.min(1, this.wetness + rawDt * 0.14);
      } else {
        this.wetness = Math.max(0, this.wetness - rawDt * 0.22);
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
      );
      this.syncBikeVisual(rawDt);
      this.updateGhost(this.bike.elapsedTime);

      if (now - this.lastHudPushMs >= 50) {
        this.lastHudPushMs = now;
        this.pushHudNow();
      }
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

    // Shimmering mountain streams
    for (let i = 0; i < this.streamMeshes.length; i++) {
      const mat = this.streamMeshes[i].material as THREE.MeshStandardMaterial;
      mat.opacity = 0.66 + Math.sin(this.dayClock * 3.5 + i) * 0.1;
    }

    // Live AI rival cyclists riding smoothly down the mountain
    for (let i = 0; i < this.aiRiders.length; i++) {
      const ai = this.aiRiders[i];
      if (this.phase === 'playing') {
        ai.z -= ai.speed * dt;
        if (ai.z < -this.track.config.length + 30) {
          ai.z = -18 - i * 35;
        }
      }
      ai.phase += dt * (ai.speed * 0.45);
      const ax = getTrackCenterX(ai.z, this.trackId) + ai.laneOffset;
      const ay = getGroundInfo(ax, ai.z, this.trackId, this.track.ramps, this.track.puddles).height;
      const ayaw = getTrackTangentYaw(ai.z, this.trackId);
      const nextYaw = getTrackTangentYaw(ai.z - 4, this.trackId);
      const lean = Math.max(-0.42, Math.min(0.42, (nextYaw - ayaw) * 2.2));
      ai.rig.root.position.set(ax, ay, ai.z);
      ai.rig.root.rotation.y = -ayaw;
      ai.rig.bodyPivot.rotation.z = lean;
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
