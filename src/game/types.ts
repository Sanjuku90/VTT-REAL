export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type TrackId = 'pins';

export type RiderId = 'enduro' | 'freeride' | 'dh_pro' | 'explorer';

export type Medal = 'or' | 'argent' | 'bronze' | 'aucune';

export type SurfaceType = 'trail' | 'mud' | 'roots' | 'grass' | 'rock' | 'bridge' | 'ramp' | 'water';

export type WeatherMode = 'clear' | 'mist' | 'dusk' | 'rain' | 'night';

export type CameraViewMode = 'tps' | 'fps';

export type BikeCategory = 'xc' | 'trail' | 'enduro' | 'downhill' | 'freeride';

export type BikeBrand = 'VALLÉE' | 'ROCHE' | 'APEX' | 'BRUME';

export type DecalStyle = 'none' | 'alpine' | 'race' | 'crest';

export type BrakeGrade = 'standard' | 'race';

export type ForkGrade = 'standard' | 'factory';

export type TrickKind =
  | 'bunnyhop'
  | 'whip'
  | 'tabletop'
  | 'backflip'
  | 'frontflip'
  | 'barspin'
  | 'manual'
  | 'wheelie'
  | 'nohander'
  | 'tailwhip';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type GameMode = 'race' | 'freeride' | 'cup';

export type TireCompound = 'dry' | 'mixed' | 'mud';

export type DifficultyMode = 'arcade' | 'sim';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  shadows: boolean;
  rainDensity: 'full' | 'light' | 'off';
  treeDensity: 'full' | 'reduced';
  showGoldGhost: boolean;
  showElevationProfile: boolean;
  difficulty: DifficultyMode;
  showRacingLine: boolean;
  showTutorialHints: boolean;
  showJumpSpeedCue: boolean;
  dynamicWeather?: boolean;
  dayNightCycle?: boolean;
}

export interface BikePreset {
  id: BikeCategory;
  brand: BikeBrand;
  model: string;
  name: string;
  tagline: string;
  weightKg: number;
  travelMm: number;
  maxSpeedBonus: number;
  accelMult: number;
  jumpMult: number;
  gripMult: number;
  brakeMult: number;
  stabilityMult: number;
  spinRateMult: number;
  suspensionStiffness: number;
  stats: {
    poids: number;
    acceleration: number;
    maniabilite: number;
    adherence: number;
    debattement: number;
    freinage: number;
    stabilite: number;
    vitesse: number;
    sauts: number;
    figures: number;
  };
}

export interface RiderPreset {
  id: RiderId;
  name: string;
  role: string;
  tagline: string;
  badge: string;
}

export interface BikeSetup {
  frameColor: string;
  rimColor: string;
  helmetColor: string;
  jerseyColor: string;
  goggleColor: string;
  decalStyle: DecalStyle;
  brakeGrade: BrakeGrade;
  forkGrade: ForkGrade;
  tireCompound: TireCompound;
  suspensionPressure: number;
}

export interface BikeCustomization {
  category: BikeCategory;
  riderId?: RiderId;
  frameColor: string;
  rimColor: string;
  helmetColor: string;
  jerseyColor?: string;
  goggleColor?: string;
  decalStyle?: DecalStyle;
  brakeGrade?: BrakeGrade;
  forkGrade?: ForkGrade;
  tireCompound: TireCompound;
  suspensionPressure: number; // 0 = souple, 0.5 = standard, 1 = ferme
  savedSetups?: Partial<Record<BikeCategory, BikeSetup>>;
}

export interface CupTrackResult {
  trackId: TrackId;
  elapsedTime: number;
  score: number;
  crashes: number;
  medal: Medal;
}

export interface CupState {
  active: boolean;
  trackIndex: number;
  results: CupTrackResult[];
  finished: boolean;
}

export interface ColorSwatch {
  label: string;
  hex: string;
  requiredChallenges?: number;
}

export interface TrackPalette {
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  trailColor: string;
  mudColor: string;
  grassColor: string;
  grassAltColor: string;
  rockColor: string;
  pineDark: string;
  pineLight: string;
  accentColor: string;
}

export interface TrackConfig {
  id: TrackId;
  name: string;
  subtitle: string;
  difficulty: 'Facile' | 'Technique' | 'Freeride' | 'Expert';
  difficultyColor: string;
  defaultWeather: WeatherMode;
  length: number;
  maxDrop: number;
  goldTime: number;
  silverTime: number;
  bronzeTime: number;
  curveAmpA: number;
  curveFreqA: number;
  curveAmpB: number;
  curveFreqB: number;
  curvePhase: number;
  steepness: number;
  narrowFactor: number;
  palette: TrackPalette;
}

export interface ObstacleDef {
  id: number;
  kind: 'boulder' | 'log' | 'pine';
  x: number;
  z: number;
  y: number;
  radius: number;
  height: number;
  yaw: number;
  scale: number;
  tint: number;
  halfLength?: number;
}

export interface SurfaceZoneDef {
  startZ: number;
  endZ: number;
  kind: 'mud' | 'roots';
}

export interface PuddleDef {
  id: number;
  x: number;
  z: number;
  y: number;
  radiusX: number;
  radiusZ: number;
  yaw: number;
}

export interface ForkDef {
  id: number;
  startZ: number;
  endZ: number;
  x: number;
  y: number;
  yaw: number;
  riskSide: -1 | 1; // side offering black/freeride bonus line
  riskLabel: string;
  safeLabel: string;
}

export interface RampDef {
  id: number;
  x: number;
  z: number;
  y: number;
  width: number;
  length: number;
  height: number;
  yaw: number;
  kind?: 'kicker' | 'double' | 'hip';
  backY?: number;
  frontY?: number;
}

export interface BonusGateDef {
  id: number;
  x: number;
  z: number;
  y: number;
  halfWidth: number;
  yaw: number;
  kind: 'slalom' | 'radar';
}

export interface CheckpointDef {
  index: number;
  x: number;
  z: number;
  y: number;
  halfWidth: number;
  yaw: number;
}

export interface BridgeDef {
  id: number;
  startZ: number;
  endZ: number;
  width: number;
}

export interface RiverDef {
  id: number;
  startZ: number;
  endZ: number;
  side: -1 | 1; // -1 = left side of trail, 1 = right side
  sideOffset: number; // distance from trail center in meters (for side rivers)
  width: number;
  isCrossing?: boolean; // true = shallow fordable stream crossing right across the trail
}

export interface SkinnyDef {
  id: number;
  startZ: number;
  endZ: number;
  sideOffset: number; // lateral offset from trail center in meters (bypass stays open)
  width: number;
  height: number; // deck elevation above underlying trail
}

export interface WarningSignDef {
  x: number;
  z: number;
  y: number;
  yaw: number;
  side: -1 | 1;
  kind: 'bridge' | 'ford' | 'fork';
}

export interface WaterfallDef {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
}

export interface TrailFlagDef {
  x: number;
  z: number;
  y: number;
  side: -1 | 1;
  colorIndex: 0 | 1;
}

export interface ChevronSignDef {
  x: number;
  z: number;
  y: number;
  yaw: number;
  turnDir: -1 | 1;
}

export interface ShrubDef {
  x: number;
  z: number;
  y: number;
  scale: number;
  yaw: number;
  tint: number;
}

export interface FlowerDef {
  x: number;
  z: number;
  y: number;
  scale: number;
  colorIndex: 0 | 1 | 2;
}

export interface PebbleDef {
  x: number;
  z: number;
  y: number;
  scale: number;
  yaw: number;
}

export interface TrackData {
  config: TrackConfig;
  obstacles: ObstacleDef[];
  scenicTrees: ObstacleDef[];
  scenicRocks: ObstacleDef[];
  scenicShrubs: ShrubDef[];
  scenicFlowers: FlowerDef[];
  pebbles: PebbleDef[];
  chevronSigns: ChevronSignDef[];
  ramps: RampDef[];
  bonusGates: BonusGateDef[];
  surfaceZones: SurfaceZoneDef[];
  puddles: PuddleDef[];
  forks: ForkDef[];
  checkpoints: CheckpointDef[];
  bridges: BridgeDef[];
  rivers: RiverDef[];
  skinnies: SkinnyDef[];
  warningSigns: WarningSignDef[];
  waterfalls: WaterfallDef[];
  flags: TrailFlagDef[];
  finishZ: number;
  finishX: number;
  finishY: number;
  finishYaw: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
  frontBrake: boolean;
  sprint: boolean;
  pump: boolean;
  manual: boolean;
  tabletop: boolean;
  barspinPressed: boolean;
  nohanderHeld?: boolean;
  tailwhipPressed?: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  // Optional analog channels populated by Web Gamepad API
  steerAnalog?: number;
  throttleAnalog?: number;
  brakeRearAnalog?: number;
  brakeFrontAnalog?: number;
  leanAnalog?: number; // -1 = back (backflip / manual / pull up), +1 = forward (frontflip / pump)
}

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface RunHistoryEntry {
  elapsedTime: number;
  score: number;
  bikeCategory: BikeCategory;
  medal: Medal;
  crashes: number;
  dateIso: string;
}

export interface SavedTrackRecord {
  bestTime: number;
  bestScore: number;
  splits: number[];
  ghost: GhostSample[];
}

export interface ChallengeDef {
  id: string;
  trackId: TrackId;
  label: string;
  kind: 'no_crash' | 'radar_speed' | 'combo' | 'gold' | 'risk_line' | 'tricks';
  target: number;
}

export interface BikeState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  speed: number;
  pitch: number;
  roll: number;
  wheelAngle: number;
  pedalPhase: number;
  pedaling: boolean;
  steerAngle: number;
  barspinAngle: number;
  barspinTimer: number;
  tabletopAngle: number;
  suspensionFront: number; // 0..1 compression
  suspensionRear: number; // 0..1 compression
  suspensionVelFront: number;
  suspensionVelRear: number;
  grounded: boolean;
  surface: SurfaceType;
  stamina: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  airTime: number;
  lastAirBonus: number;
  pumping: boolean;
  pumpBoostTimer: number;
  bermBoostTimer: number;
  manualActive: boolean;
  manualTimer: number;
  wheelieActive: boolean;
  weightShift: number; // -1 = back, +1 = forward
  speedWobble: number;
  drifting: boolean;
  stoppie: boolean;
  // Air tricks & flow combo
  flipAccum: number;
  whipAngle: number;
  noHanderActive: boolean;
  noHanderTimer: number;
  noHanderUsedInAir: boolean;
  tailwhipAngle: number;
  tailwhipTimer: number;
  tailwhipUsedInAir: boolean;
  airTricks: string[];
  airTrickPoints: number;
  barspinUsedInAir: boolean;
  tabletopUsedInAir: boolean;
  flowCombo: number;
  bestFlowCombo: number;
  flowTimer: number;
  totalTricksLanded: number;
  trickFeed: Array<{ label: string; points: number; age: number }>;
  // Recovery window on near-crash landings
  recoveryTimer: number;
  recoverySaves: number;
  // Exact impact position for on-spot post-crash respawn
  lastCrashX?: number;
  lastCrashZ?: number;
  // Slow-mo feel on big airs
  timeScale: number;
  // Fork bonus tracking
  passedForkIds: number[];
  riskLinesTaken: number;
  // Run status
  crashed: boolean;
  crashTimer: number;
  hitstopTimer: number;
  trauma: number;
  squashY: number;
  checkpointIndex: number;
  passedGateIds: number[];
  checkpointSplits: number[];
  lastSplitDelta: number | null;
  lastSplitTimer: number;
  maxSpeedKmh: number;
  crashes: number;
  maxCrashes: number;
  freeRide: boolean;
  elapsedTime: number;
  totalAirTime: number;
  score: number;
  distance: number;
  progress: number;
  finished: boolean;
  failed: boolean;
}

export interface SimEvent {
  type:
    | 'jump'
    | 'land'
    | 'bad_land'
    | 'recovery_prompt'
    | 'recovery_save'
    | 'crash'
    | 'checkpoint'
    | 'victory'
    | 'gameover'
    | 'ramp'
    | 'respawn'
    | 'trick'
    | 'pump'
    | 'berm_boost'
    | 'gate'
    | 'radar'
    | 'fork_risk'
    | 'fork_safe'
    | 'splash';
  intensity: number;
  label?: string;
  airTime?: number;
  points?: number;
  combo?: number;
  checkpointIndex?: number;
  splitDelta?: number | null;
  speedKmh?: number;
}

export interface RunSnapshot {
  trackId: TrackId;
  trackName: string;
  elapsedTime: number;
  bestTime: number | null;
  bestScore: number;
  score: number;
  crashes: number;
  maxCrashes: number;
  freeRide: boolean;
  totalAirTime: number;
  totalTricks: number;
  bestCombo: number;
  maxSpeedKmh: number;
  riskLinesTaken: number;
  recoverySaves: number;
  distance: number;
  trackLength: number;
  checkpointIndex: number;
  checkpointCount: number;
  medal: Medal;
  isNewBest: boolean;
  usingGoldGhost: boolean;
  newlyCompletedChallenges: string[];
  victory: boolean;
}

export interface LiveHudState {
  speedKmh: number;
  elapsedTime: number;
  stamina: number;
  progress: number;
  distance: number;
  checkpointIndex: number;
  crashes: number;
  freeRide: boolean;
  airborne: boolean;
  drifting: boolean;
  stoppie: boolean;
  pumping: boolean;
  manualActive: boolean;
  recoveryActive: boolean;
  sprinting: boolean;
  crashed: boolean;
  surface: SurfaceType;
  score: number;
  flowCombo: number;
  flowProgress: number;
  splitDelta: number | null;
  splitVisible: boolean;
  cameraMode: CameraViewMode;
  weather: WeatherMode;
  ghostProgress: number | null;
  forkHint: string | null;
  jumpCue: { label: string; ok: boolean } | null;
  tutorialHint: string | null;
  wetness: number;
  activeTrickLine?: string;
  trickFeed?: Array<{ label: string; points: number; age: number }>;
  weightShift?: number;
  suspFront?: number;
  suspRear?: number;
}

export interface ToastMessage {
  id: number;
  label: string;
  tone: 'accent' | 'gold' | 'danger' | 'spruce';
}

export type GamepadProfile = 'auto' | 'xbox' | 'playstation' | 'switch' | 'generic';

export type GamepadAction =
  | 'jump'
  | 'back'
  | 'respawn'
  | 'camera'
  | 'sprint'
  | 'barspin'
  | 'tabletop'
  | 'manual'
  | 'pause'
  | 'weather'
  | 'garage';

export interface GamepadSettings {
  enabled: boolean;
  deadzone: number;
  sensitivity: number;
  vibration: boolean;
  invertLean: boolean;
  glyphProfile: GamepadProfile;
  bindings: Record<GamepadAction, number>;
}

export interface GamepadStatus {
  connected: boolean;
  name: string;
  profile: Exclude<GamepadProfile, 'auto'>;
  index: number;
}

export interface GamepadFrameState {
  steer: number;
  throttle: number;
  brakeRear: number;
  brakeFront: number;
  lean: number;
  sprint: boolean;
  manualHeld: boolean;
  tabletopHeld: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  barspinPressed: boolean;
  confirmPressed: boolean;
  backPressed: boolean;
  pausePressed: boolean;
  respawnPressed: boolean;
  cameraTogglePressed: boolean;
  weatherTogglePressed: boolean;
  garageTogglePressed: boolean;
  navUpPressed: boolean;
  navDownPressed: boolean;
  navLeftPressed: boolean;
  navRightPressed: boolean;
  rawAxes: number[];
  pressedButtons: number[];
}
