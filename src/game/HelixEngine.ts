import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BALL_SKINS, findBallSkin } from './ballSkins';
import { BG_THEMES, findBgTheme, type DisposableResource, type EnvAnimator } from './bgThemes';
import {
  BALL_ORBIT_RADIUS,
  BALL_RADIUS,
  BOUNCE_VELOCITY,
  COLUMN_RADIUS,
  detectSoftwareWebGL,
  FLOOR_SPACING,
  GRAVITY,
  LEVEL_PALETTES,
  MAX_DECALS,
  MAX_FALL_SPEED,
  PARTICLE_POOL_SIZE,
  PLATFORM_HEIGHT,
  PLATFORM_RADIUS,
  PREF_KEYS,
  SECTOR_ANGLE,
  SECTOR_COUNT,
  SECTOR_TYPE,
  setTextureColorSpace,
  SHARD_POOL_SIZE,
  SUPER_COMBO_THRESHOLD,
  TRAIL_COUNT,
  type GamePhase,
  type GameSnapshot,
  type SectorType,
} from './constants';
import {
  normalizeGameCloudState,
  readLocalGameState,
  writeLocalGameState,
  type GameCloudState,
} from './gameState';
import { SoundEngine } from './sound';

export interface HelixEngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onMatchStart: () => void;
  onMatchFinish: (result: { score: number; result: 'win' | 'loss' | 'abort'; durationSec: number }) => void;
  onStateChange: (state: GameCloudState, options?: { immediate?: boolean }) => void;
  onError: (code: string, message: string) => void;
}

interface FloorData {
  index: number;
  y: number;
  group: THREE.Group;
  types: SectorType[];
  sectors: Array<THREE.Mesh | null>;
  bonus: {
    mesh: THREE.Mesh;
    angle: number;
    baseY: number;
    collected: boolean;
  } | null;
  spinMode: 'none' | 'swing' | 'loop';
  spinSpeed: number;
  spinAngle: number;
  spinPhase: number;
  passed: boolean;
  broken: boolean;
  isFinish: boolean;
}

interface TrailItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface ShardItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const SWIPE_SENSITIVITY = 0.0115;

export class HelixEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: HelixEngineCallbacks;
  public readonly sound: SoundEngine;

  private readonly isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private maxAniso = 1;

  private readonly skyCanvas: HTMLCanvasElement;
  private readonly skyCtx: CanvasRenderingContext2D;
  private readonly skyTexture: THREE.CanvasTexture;
  private envCamGroup!: THREE.Group;
  private envDisposables: DisposableResource[] = [];
  private envAnimators: EnvAnimator[] = [];
  private envTime = 0;
  private currentEnvThemeId: string | null = null;
  private readonly _envDummy = new THREE.Object3D();

  private dangerTex!: THREE.CanvasTexture;
  private columnTex!: THREE.CanvasTexture;
  private splashTex!: THREE.CanvasTexture;
  private envMapTex: THREE.Texture | null = null;

  private sharedGeo!: {
    sector: THREE.ExtrudeGeometry;
    finishSector: THREE.ExtrudeGeometry;
    decal: THREE.CircleGeometry;
    particle: THREE.SphereGeometry;
    trail: THREE.SphereGeometry;
    contactShadow: THREE.CircleGeometry;
    bonusGem: THREE.OctahedronGeometry;
  };

  private sharedMat!: {
    safe: THREE.MeshStandardMaterial;
    danger: THREE.MeshStandardMaterial;
    finishA: THREE.MeshStandardMaterial;
    finishB: THREE.MeshStandardMaterial;
    column: THREE.MeshStandardMaterial;
    columnCap: THREE.MeshStandardMaterial;
    bonusGem: THREE.MeshStandardMaterial;
    decal: THREE.MeshBasicMaterial;
    contactShadow: THREE.MeshBasicMaterial;
  };

  private ballPivot!: THREE.Group;
  private ballMeshGroup!: THREE.Group;
  private ballSkinGroup!: THREE.Group;
  private fireAuraMesh!: THREE.Mesh;
  private fireAuraMat!: THREE.MeshBasicMaterial;
  private ballEmissiveMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [];
  private contactShadowMesh!: THREE.Mesh;

  private towerGroup!: THREE.Group;
  private columnGroup: THREE.Group | null = null;
  private floors: FloorData[] = [];
  private activeDecals: THREE.Mesh[] = [];
  private trailPool: TrailItem[] = [];
  private particlePool: ParticleItem[] = [];
  private shardPool: ShardItem[] = [];
  private shardPoolCursor = 0;

  // Состояние игры
  private phase: GamePhase = 'start';
  private level = 1;
  private maxUnlockedLevel = 1;
  private savedCurrentLevel = 1;
  private score = 0;
  private levelScore = 0;
  private bestScore = 0;
  private isNewRecord = false;
  private scoreBumpKey = 0;

  private ballSkinId = 'classic';
  private ballColorPref = 'auto';
  private bgThemeId = 'auto';
  private unlockedThemes: string[] = BG_THEMES.map((b) => b.id);
  private hasExplicitBallSkin = false;
  private previewSkinId: string | null = null;
  private previewBgId: string | null = null;
  private studioMode: 'none' | 'balls' | 'bgs' = 'none';
  private isHubPaused = false;
  private isModalOpen = false;
  private hubHasGoldAura = false;

  private totalFloors = 20;
  private floorsPassed = 0;
  private comboCount = 0;
  private isSuperMode = false;
  private smashBonusCount = 0;
  private bonusSpheresCollected = 0;
  private activeDurationSec = 0;

  private ballY = 2.1;
  private ballVy = 0;
  private squashAmount = 0;

  private towerAngle = 0;
  private angularVelocity = 0;
  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;

  private cameraLowestBallY = 2.1;
  private cameraLookAtY = -0.5;
  private shakeTime = 0;
  private shakeIntensity = 0;

  private trailSpawnAcc = 0;
  private trailHead = 0;

  private readonly keysDown = { left: false, right: false };
  private contextLost = false;
  private disposed = false;
  private frameId = 0;
  private clock = new THREE.Clock();

  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private _dirVec = new THREE.Vector3();

  private lastEmitTime = 0;

  constructor(container: HTMLElement, callbacks: HelixEngineCallbacks, sound: SoundEngine) {
    this.container = container;
    this.callbacks = callbacks;
    this.sound = sound;
    this.isSoftwareGl = detectSoftwareWebGL();

    const localState = readLocalGameState();
    this.level = localState.currentLevel;
    this.savedCurrentLevel = localState.currentLevel;
    this.maxUnlockedLevel = localState.maxUnlockedLevel;
    this.bestScore = localState.settings.bestScore;
    this.ballSkinId = localState.settings.ballSkinId;
    this.ballColorPref = localState.settings.ballColorPref;
    this.bgThemeId = localState.selectedTheme;
    this.unlockedThemes = [...localState.unlockedThemes];
    this.hasExplicitBallSkin = Boolean(this.safeGetPref(PREF_KEYS.BALL_SKIN));
    if (typeof localState.settings.soundEnabled === 'boolean') {
      this.sound.setEnabled(localState.settings.soundEnabled);
    }

    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 512;
    this.skyCanvas.height = 1024;
    const ctx = this.skyCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas unavailable');
    }
    this.skyCtx = ctx;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    setTextureColorSpace(this.skyTexture);

    this.initScene();
    this.bindEvents();
    this.buildLevel(this.level, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private safeGetPref(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSetPref(key: string, val: string): void {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore storage errors in sandboxed iframes
    }
  }

  private initScene(): void {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch (err) {
      this.callbacks.onError('WEBGL_UNAVAILABLE', err instanceof Error ? err.message : 'WebGL unavailable');
      throw err;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = this.skyTexture;
    this.scene.fog = new THREE.FogExp2(LEVEL_PALETTES[0].fog, 0.017);

    // Студийная карта окружения для выразительных PBR-бликов
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTex = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTex;
    roomEnv.dispose();
    pmrem.dispose();

    this.envCamGroup = new THREE.Group();
    this.scene.add(this.envCamGroup);

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 180);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.scene.add(hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.38);
    this.keyLight.position.set(7.5, 14, 9.5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 42;
    const shadowBound = 6.5;
    this.keyLight.shadow.camera.left = -shadowBound;
    this.keyLight.shadow.camera.right = shadowBound;
    this.keyLight.shadow.camera.top = shadowBound;
    this.keyLight.shadow.camera.bottom = -shadowBound;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.58);
    rimLight.position.set(-8, 6, -7);
    this.scene.add(rimLight);

    this.dangerTex = this.createDangerTexture();
    this.columnTex = this.createColumnTexture();
    this.splashTex = this.createSplashTexture();

    this.sharedGeo = {
      sector: this.createSectorGeometry(PLATFORM_HEIGHT),
      finishSector: this.createSectorGeometry(PLATFORM_HEIGHT * 1.35),
      decal: new THREE.CircleGeometry(0.46, 16),
      particle: new THREE.SphereGeometry(0.085, 8, 8),
      trail: new THREE.SphereGeometry(BALL_RADIUS * 0.85, 12, 12),
      contactShadow: new THREE.CircleGeometry(BALL_RADIUS * 1.15, 18),
      bonusGem: new THREE.OctahedronGeometry(0.28, 0),
    };
    this.sharedGeo.decal.rotateX(-Math.PI / 2);
    this.sharedGeo.contactShadow.rotateX(-Math.PI / 2);

    this.sharedMat = {
      safe: new THREE.MeshStandardMaterial({
        color: LEVEL_PALETTES[0].safe,
        roughness: 0.34,
        metalness: 0.14,
      }),
      danger: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.dangerTex,
        emissive: 0x550010,
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.15,
      }),
      finishA: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.28 }),
      finishB: new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.34, metalness: 0.28 }),
      column: new THREE.MeshStandardMaterial({
        color: LEVEL_PALETTES[0].column,
        map: this.columnTex,
        roughness: 0.42,
        metalness: 0.28,
      }),
      columnCap: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.82 }),
      bonusGem: new THREE.MeshPhysicalMaterial({
        color: 0x00d2ff,
        emissive: 0x0088cc,
        emissiveIntensity: 0.65,
        roughness: 0.12,
        metalness: 0.2,
        clearcoat: 1.0,
      }),
      decal: new THREE.MeshBasicMaterial({
        color: LEVEL_PALETTES[0].ball,
        map: this.splashTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        color: 0x050814,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    };

    // Шар и аура
    this.ballPivot = new THREE.Group();
    this.ballMeshGroup = new THREE.Group();
    this.ballSkinGroup = new THREE.Group();
    this.ballMeshGroup.add(this.ballSkinGroup);
    this.ballPivot.add(this.ballMeshGroup);
    this.scene.add(this.ballPivot);

    this.fireAuraMat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.fireAuraMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 1.34, 16, 16), this.fireAuraMat);
    this.ballMeshGroup.add(this.fireAuraMesh);

    this.contactShadowMesh = new THREE.Mesh(this.sharedGeo.contactShadow, this.sharedMat.contactShadow);
    this.contactShadowMesh.visible = false;
    this.scene.add(this.contactShadowMesh);

    // Пулы следа, частиц и осколков
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: LEVEL_PALETTES[0].ball,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeo.trail, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailPool.push({ mesh, mat, age: 1 });
    }

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sharedGeo.particle, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        active: false,
      });
    }

    for (let i = 0; i < SHARD_POOL_SIZE; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: LEVEL_PALETTES[0].safe,
        roughness: 0.35,
        metalness: 0.12,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sharedGeo.sector, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shardPool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 1,
        active: false,
      });
    }

    this.towerGroup = new THREE.Group();
    this.scene.add(this.towerGroup);
  }

  private createDangerTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff1f45';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(70, 5, 18, 0.38)';
    for (let i = -256; i < 512; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 20, 0);
      ctx.lineTo(i + 276, 256);
      ctx.lineTo(i + 256, 256);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.35, 0.35);
    tex.anisotropy = this.maxAniso;
    setTextureColorSpace(tex);
    return tex;
  }

  private createColumnTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 16; i++) {
      const x = i * 32;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.24)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, 0, 14, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 14);
    tex.anisotropy = this.maxAniso;
    setTextureColorSpace(tex);
    return tex;
  }

  private createSplashTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 64, 30, 0, Math.PI * 2);
    ctx.fill();
    const blobs: Array<[number, number, number]> = [
      [32, 44, 10],
      [96, 48, 11],
      [40, 92, 12],
      [90, 90, 9],
      [64, 22, 8],
      [22, 70, 7],
      [104, 70, 7],
    ];
    blobs.forEach(([bx, by, br]) => {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(canvas);
    setTextureColorSpace(tex);
    return tex;
  }

  private createSectorGeometry(height: number): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    const pad = 0.015;
    const a0 = pad;
    const a1 = SECTOR_ANGLE - pad;
    const rIn = COLUMN_RADIUS + 0.02;
    const rOut = PLATFORM_RADIUS;

    shape.absarc(0, 0, rOut, a0, a1, false);
    shape.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    shape.absarc(0, 0, rIn, a1, a0, true);
    shape.closePath();

    const bevelT = 0.03;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height - bevelT * 2,
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: 0.024,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, (height - bevelT * 2) / 2, 0);
    geo.computeVertexNormals();
    return geo;
  }

  // Публичные методы управления из React / HUB_BRIDGE_V1
  public setHubPaused(paused: boolean): void {
    this.isHubPaused = paused;
    if (paused) {
      this.isDragging = false;
      this.activePointerId = null;
    }
    this.emitSnapshot(true);
  }

  public setModalOpen(open: boolean): void {
    this.isModalOpen = open;
    if (open) {
      this.isDragging = false;
      this.activePointerId = null;
    }
  }

  public setStudioMode(mode: 'none' | 'balls' | 'bgs'): void {
    this.studioMode = mode;
    if (mode !== 'none') {
      this.isDragging = false;
      this.activePointerId = null;
    } else {
      this.previewSkinId = null;
      this.previewBgId = null;
      this.applyBallAppearance();
      this.applyBackgroundTheme();
    }
    this.emitSnapshot(true);
  }

  public getCloudState(): GameCloudState {
    return {
      currentLevel: this.savedCurrentLevel,
      maxUnlockedLevel: this.maxUnlockedLevel,
      selectedTheme: this.bgThemeId,
      unlockedThemes: [...this.unlockedThemes],
      settings: {
        soundEnabled: this.sound.isEnabled,
        ballSkinId: this.ballSkinId,
        ballColorPref: this.ballColorPref,
        bestScore: this.bestScore,
      },
    };
  }

  private persistState(immediate = false): void {
    const state = this.getCloudState();
    writeLocalGameState(state);
    this.callbacks.onStateChange(state, { immediate });
  }

  public applyCloudState(rawState: unknown): GameCloudState | null {
    const currentBase = this.getCloudState();
    const normalized = normalizeGameCloudState(rawState, currentBase);
    if (!normalized) return null;

    const prevLevel = this.level;
    this.maxUnlockedLevel = Math.max(this.maxUnlockedLevel, normalized.maxUnlockedLevel);
    this.savedCurrentLevel = Math.min(this.maxUnlockedLevel, Math.max(1, normalized.currentLevel));
    this.bgThemeId = normalized.selectedTheme;
    this.unlockedThemes = [...normalized.unlockedThemes];
    this.ballSkinId = normalized.settings.ballSkinId;
    this.ballColorPref = normalized.settings.ballColorPref;
    this.bestScore = Math.max(this.bestScore, normalized.settings.bestScore);
    this.sound.setEnabled(normalized.settings.soundEnabled);
    this.hasExplicitBallSkin = true;

    const merged = this.getCloudState();
    writeLocalGameState(merged);

    if (this.phase === 'start' && this.savedCurrentLevel !== prevLevel) {
      this.level = this.savedCurrentLevel;
      this.buildLevel(this.level, true);
    } else {
      this.applyBallAppearance();
      this.applyBackgroundTheme();
      this.emitSnapshot(true);
    }

    return merged;
  }

  public setHubEquippedSkins(equippedSkins: string[]): void {
    // Подсвечиваем шар золотой аурой при наличии редких скинов хаба
    this.hubHasGoldAura = equippedSkins.includes('skin_golden_prankster');
    if (equippedSkins.includes('skin_night_electric') && !this.hasExplicitBallSkin) {
      this.ballSkinId = 'neon';
      this.applyBallAppearance();
    }
  }

  public setSoundEnabled(enabled: boolean, persist = false): void {
    this.sound.setEnabled(enabled);
    if (persist) {
      this.persistState(false);
    }
    this.emitSnapshot(true);
  }

  public toggleSound(): boolean {
    const next = this.sound.toggle();
    this.persistState(false);
    this.emitSnapshot(true);
    return next;
  }

  public selectBallSkin(skinId: string): void {
    this.ballSkinId = findBallSkin(skinId).id;
    this.hasExplicitBallSkin = true;
    this.previewSkinId = null;
    this.applyBallAppearance();
    this.persistState(false);
    this.emitSnapshot(true);
  }

  public selectBallColor(colorPref: string): void {
    this.ballColorPref = colorPref || 'auto';
    this.applyBallAppearance();
    this.persistState(false);
    this.emitSnapshot(true);
  }

  public selectBgTheme(bgId: string): void {
    this.bgThemeId = bgId === 'auto' ? 'auto' : findBgTheme(bgId).id;
    if (this.bgThemeId !== 'auto' && !this.unlockedThemes.includes(this.bgThemeId)) {
      this.unlockedThemes.push(this.bgThemeId);
    }
    this.previewBgId = null;
    this.applyBackgroundTheme();
    this.persistState(false);
    this.emitSnapshot(true);
  }

  public selectLevel(levelNum: number): void {
    const target = Math.max(1, Math.min(this.maxUnlockedLevel, Math.floor(levelNum)));
    this.sound.unlock();
    if (this.phase === 'playing') {
      this.callbacks.onMatchFinish({
        score: 0,
        result: 'abort',
        durationSec: Math.max(1, Math.round(this.activeDurationSec)),
      });
    }
    this.level = target;
    this.savedCurrentLevel = target;
    this.score = 0;
    this.levelScore = 0;
    this.persistState(true);
    this.buildLevel(this.level, false);
    this.callbacks.onMatchStart();
  }

  public restartLevel(): void {
    this.sound.unlock();
    if (this.phase === 'playing') {
      this.callbacks.onMatchFinish({
        score: 0,
        result: 'abort',
        durationSec: Math.max(1, Math.round(this.activeDurationSec)),
      });
    }
    this.score = 0;
    this.levelScore = 0;
    this.buildLevel(this.level, false);
    this.callbacks.onMatchStart();
  }

  public goNextLevel(): void {
    this.sound.unlock();
    const nextLevel = this.phase === 'victory' ? this.level + 1 : Math.min(this.maxUnlockedLevel, this.level + 1);
    if (this.phase !== 'victory' && nextLevel === this.level) {
      return;
    }
    this.level = nextLevel;
    this.maxUnlockedLevel = Math.max(this.maxUnlockedLevel, this.level);
    this.savedCurrentLevel = this.level;
    this.levelScore = 0;
    this.persistState(true);
    this.buildLevel(this.level, false);
    this.callbacks.onMatchStart();
  }

  public startFromOverlay(): void {
    if (this.phase === 'start') {
      this.sound.unlock();
      this.phase = 'playing';
      this.ballVy = 0;
      this.activeDurationSec = 0;
      this.callbacks.onMatchStart();
      this.emitSnapshot(true);
    }
  }

  public getEffectiveBgTheme(levelNum = this.level) {
    if (this.previewBgId) return findBgTheme(this.previewBgId);
    if (this.bgThemeId === 'auto') {
      return BG_THEMES[(levelNum - 1) % BG_THEMES.length];
    }
    return findBgTheme(this.bgThemeId);
  }

  private getActiveBallColorCss(): string {
    const skin = findBallSkin(this.previewSkinId ?? this.ballSkinId);
    if (this.ballColorPref && this.ballColorPref !== 'auto') {
      return this.ballColorPref;
    }
    if (skin.defaultColor) return skin.defaultColor;
    const pal = LEVEL_PALETTES[(this.level - 1) % LEVEL_PALETTES.length];
    return `#${pal.ball.toString(16).padStart(6, '0')}`;
  }

  private getActiveBallColorHex(): number {
    return parseInt(this.getActiveBallColorCss().replace('#', ''), 16);
  }

  private disposeSkinGroup(): void {
    while (this.ballSkinGroup.children.length > 0) {
      const child = this.ballSkinGroup.children[0];
      this.ballSkinGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if ('map' in m && m.map instanceof THREE.Texture) {
              m.map.dispose();
            }
            m.dispose();
          });
        }
      });
    }
  }

  private applyBallAppearance(): void {
    const activeId = this.studioMode === 'balls' && this.previewSkinId ? this.previewSkinId : this.ballSkinId;
    const skin = findBallSkin(activeId);
    const colorCss = this.getActiveBallColorCss();
    const colorHex = parseInt(colorCss.replace('#', ''), 16);

    this.disposeSkinGroup();
    this.ballEmissiveMats = [];
    this.ballMeshGroup.rotation.set(0, 0, 0);

    skin.build(
      this.ballSkinGroup,
      colorCss,
      (mat) => {
        this.ballEmissiveMats.push(mat);
      },
      { maxAniso: this.maxAniso, castShadow: !this.isSoftwareGl }
    );

    this.sharedMat.decal.color.setHex(colorHex);
  }

  private clearEnv3D(): void {
    while (this.envCamGroup.children.length > 0) {
      this.envCamGroup.remove(this.envCamGroup.children[0]);
    }
    for (let i = 0; i < this.envDisposables.length; i++) {
      this.envDisposables[i].dispose();
    }
    this.envDisposables = [];
    this.envAnimators = [];
  }

  private applyBackgroundTheme(): void {
    const bgTheme = this.getEffectiveBgTheme(this.level);
    document.documentElement.style.setProperty('--bg-top', bgTheme.bgTop);
    document.documentElement.style.setProperty('--bg-bottom', bgTheme.bgBottom);

    bgTheme.draw(this.skyCtx, this.skyCanvas.width, this.skyCanvas.height);

    // Деликатное верхнее затемнение для чёткого контраста HUD
    const scrim = this.skyCtx.createLinearGradient(0, 0, 0, this.skyCanvas.height * 0.28);
    scrim.addColorStop(0, 'rgba(6, 10, 18, 0.5)');
    scrim.addColorStop(1, 'rgba(6, 10, 18, 0)');
    this.skyCtx.fillStyle = scrim;
    this.skyCtx.fillRect(0, 0, this.skyCanvas.width, this.skyCanvas.height * 0.28);

    this.skyTexture.needsUpdate = true;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(bgTheme.fog);
    }

    if (this.currentEnvThemeId !== bgTheme.id) {
      this.currentEnvThemeId = bgTheme.id;
      this.clearEnv3D();
      const reg = <T extends DisposableResource>(res: T): T => {
        this.envDisposables.push(res);
        return res;
      };
      bgTheme.build3D(this.envCamGroup, reg, this.envAnimators, this._envDummy);
    }
  }

  private applyPaletteForLevel(levelNum: number): void {
    const pal = LEVEL_PALETTES[(levelNum - 1) % LEVEL_PALETTES.length];
    document.documentElement.style.setProperty('--accent', pal.accentCss);
    document.documentElement.style.setProperty('--accent-glow', `${pal.accentCss}55`);

    this.applyBackgroundTheme();
    this.sharedMat.safe.color.setHex(pal.safe);
    this.sharedMat.column.color.setHex(pal.column);
    this.applyBallAppearance();
  }

  private clearTower(): void {
    for (let i = 0; i < this.activeDecals.length; i++) {
      const d = this.activeDecals[i];
      if (d.parent) d.parent.remove(d);
    }
    this.activeDecals.length = 0;

    for (let i = 0; i < this.floors.length; i++) {
      this.towerGroup.remove(this.floors[i].group);
      this.floors[i].sectors.length = 0;
    }
    this.floors.length = 0;

    if (this.columnGroup) {
      this.towerGroup.remove(this.columnGroup);
      this.columnGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      this.columnGroup = null;
    }

    for (let i = 0; i < this.trailPool.length; i++) {
      this.trailPool[i].mesh.visible = false;
      this.trailPool[i].age = 1;
    }
    for (let i = 0; i < this.particlePool.length; i++) {
      this.particlePool[i].active = false;
      this.particlePool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.shardPool.length; i++) {
      this.shardPool[i].active = false;
      this.shardPool[i].mesh.visible = false;
    }
  }

  private generateFloorLayout(floorIdx: number, levelNum: number): SectorType[] {
    const types: SectorType[] = new Array(SECTOR_COUNT).fill(SECTOR_TYPE.SAFE);

    if (floorIdx === 0) {
      types[0] = SECTOR_TYPE.EMPTY;
      types[11] = SECTOR_TYPE.EMPTY;
      return types;
    }

    const difficulty = Math.min(1, (levelNum - 1) / 10);
    const gapCount =
      levelNum <= 2
        ? Math.random() < 0.65
          ? 3
          : 2
        : Math.random() < 0.35 - difficulty * 0.22
          ? 3
          : Math.random() < 0.72
            ? 2
            : 1;

    const gapStart = Math.floor(Math.random() * SECTOR_COUNT);
    const splitGap = levelNum >= 4 && Math.random() < 0.35;

    if (splitGap && gapCount >= 2) {
      types[gapStart] = SECTOR_TYPE.EMPTY;
      types[(gapStart + 5 + Math.floor(Math.random() * 2)) % SECTOR_COUNT] = SECTOR_TYPE.EMPTY;
      if (gapCount === 3) {
        types[(gapStart + 1) % SECTOR_COUNT] = SECTOR_TYPE.EMPTY;
      }
    } else {
      for (let g = 0; g < gapCount; g++) {
        types[(gapStart + g) % SECTOR_COUNT] = SECTOR_TYPE.EMPTY;
      }
    }

    const minDanger = levelNum === 1 ? 0 : 1;
    const maxDanger = Math.min(5, 1 + Math.floor(levelNum * 0.65));
    const dangerCount = minDanger + Math.floor(Math.random() * (maxDanger - minDanger + 1));

    let placed = 0;
    let attempts = 0;
    while (placed < dangerCount && attempts < 30) {
      attempts++;
      const idx = Math.floor(Math.random() * SECTOR_COUNT);
      if (types[idx] !== SECTOR_TYPE.SAFE) continue;

      let safeRemaining = 0;
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (types[s] === SECTOR_TYPE.SAFE) safeRemaining++;
      }
      if (safeRemaining <= 3) break;

      types[idx] = SECTOR_TYPE.DANGER;
      placed++;
    }

    return types;
  }

  private buildLevel(levelNum: number, preserveStartOverlay: boolean): void {
    this.clearTower();
    this.applyPaletteForLevel(levelNum);

    const totalNormalFloors = 20 + Math.min((levelNum - 1) * 2, 24);
    this.totalFloors = totalNormalFloors;
    this.floorsPassed = 0;
    this.comboCount = 0;
    this.isSuperMode = false;
    this.isNewRecord = false;
    this.smashBonusCount = 0;
    this.bonusSpheresCollected = 0;
    this.levelScore = 0;
    this.activeDurationSec = 0;

    this.ballY = 2.1;
    this.ballVy = 0;
    this.squashAmount = 0;

    this.towerAngle = 0;
    this.angularVelocity = 0;
    this.towerGroup.rotation.y = 0;

    this.cameraLowestBallY = this.ballY;
    this.cameraLookAtY = this.ballY - 2.6;
    this.shakeTime = 0;

    const towerBottomY = -totalNormalFloors * FLOOR_SPACING;
    const colHeight = Math.abs(towerBottomY) + 18;
    this.columnGroup = new THREE.Group();

    const mainCol = new THREE.Mesh(
      new THREE.CylinderGeometry(COLUMN_RADIUS, COLUMN_RADIUS, colHeight, 24),
      this.sharedMat.column
    );
    mainCol.position.y = 7 - colHeight / 2;
    mainCol.receiveShadow = !this.isSoftwareGl;
    this.columnGroup.add(mainCol);

    const topCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(COLUMN_RADIUS * 1.18, COLUMN_RADIUS * 1.04, 0.7, 24),
      this.sharedMat.columnCap
    );
    topCrown.position.y = 7.15;
    this.columnGroup.add(topCrown);

    const bottomBase = new THREE.Mesh(
      new THREE.CylinderGeometry(PLATFORM_RADIUS * 1.06, PLATFORM_RADIUS * 1.15, 0.85, 32),
      this.sharedMat.columnCap
    );
    bottomBase.position.y = towerBottomY - 0.75;
    bottomBase.receiveShadow = !this.isSoftwareGl;
    this.columnGroup.add(bottomBase);

    this.towerGroup.add(this.columnGroup);

    for (let f = 0; f < totalNormalFloors; f++) {
      const floorY = -f * FLOOR_SPACING;
      const floorGroup = new THREE.Group();
      floorGroup.position.y = floorY;

      const types = this.generateFloorLayout(f, levelNum);
      const sectorMeshes: Array<THREE.Mesh | null> = new Array(SECTOR_COUNT).fill(null);

      for (let s = 0; s < SECTOR_COUNT; s++) {
        const type = types[s];
        if (type === SECTOR_TYPE.EMPTY) continue;

        const mat = type === SECTOR_TYPE.DANGER ? this.sharedMat.danger : this.sharedMat.safe;
        const mesh = new THREE.Mesh(this.sharedGeo.sector, mat);
        mesh.rotation.y = -s * SECTOR_ANGLE;
        mesh.castShadow = !this.isSoftwareGl;
        mesh.receiveShadow = !this.isSoftwareGl;
        floorGroup.add(mesh);
        sectorMeshes[s] = mesh;
      }

      const canSpin =
        levelNum >= 3 &&
        f >= 2 &&
        f < totalNormalFloors - 1 &&
        Math.random() < Math.min(0.32, 0.1 + (levelNum - 2) * 0.035);
      const spinMode: 'none' | 'swing' | 'loop' = canSpin ? (Math.random() < 0.5 ? 'swing' : 'loop') : 'none';
      const spinSpeed = canSpin ? (Math.random() < 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.4) : 0;

      let bonusObj: FloorData['bonus'] = null;
      if (f >= 1 && f < totalNormalFloors - 1 && (f % 4 === 2 || Math.random() < 0.22)) {
        const safeIndices: number[] = [];
        for (let s = 0; s < SECTOR_COUNT; s++) {
          if (types[s] === SECTOR_TYPE.SAFE) safeIndices.push(s);
        }
        if (safeIndices.length > 0) {
          const chosenSector = safeIndices[Math.floor(Math.random() * safeIndices.length)];
          const cAngle = (chosenSector + 0.5) * SECTOR_ANGLE;
          const gemMesh = new THREE.Mesh(this.sharedGeo.bonusGem, this.sharedMat.bonusGem);
          gemMesh.position.set(
            Math.cos(cAngle) * BALL_ORBIT_RADIUS,
            PLATFORM_HEIGHT * 0.5 + 0.56,
            Math.sin(cAngle) * BALL_ORBIT_RADIUS
          );
          floorGroup.add(gemMesh);
          bonusObj = {
            mesh: gemMesh,
            angle: cAngle,
            baseY: PLATFORM_HEIGHT * 0.5 + 0.56,
            collected: false,
          };
        }
      }

      this.towerGroup.add(floorGroup);
      this.floors.push({
        index: f,
        y: floorY,
        group: floorGroup,
        types,
        sectors: sectorMeshes,
        bonus: bonusObj,
        spinMode,
        spinSpeed,
        spinAngle: 0,
        spinPhase: f * 0.9,
        passed: false,
        broken: false,
        isFinish: false,
      });
    }

    const finishY = -totalNormalFloors * FLOOR_SPACING;
    const finishGroup = new THREE.Group();
    finishGroup.position.y = finishY;
    const finishTypes: SectorType[] = new Array(SECTOR_COUNT).fill(SECTOR_TYPE.FINISH);
    const finishMeshes: Array<THREE.Mesh | null> = new Array(SECTOR_COUNT);

    for (let s = 0; s < SECTOR_COUNT; s++) {
      const mat = s % 2 === 0 ? this.sharedMat.finishA : this.sharedMat.finishB;
      const mesh = new THREE.Mesh(this.sharedGeo.finishSector, mat);
      mesh.rotation.y = -s * SECTOR_ANGLE;
      mesh.receiveShadow = !this.isSoftwareGl;
      finishGroup.add(mesh);
      finishMeshes[s] = mesh;
    }
    this.towerGroup.add(finishGroup);

    this.floors.push({
      index: totalNormalFloors,
      y: finishY,
      group: finishGroup,
      types: finishTypes,
      sectors: finishMeshes,
      bonus: null,
      spinMode: 'none',
      spinSpeed: 0,
      spinAngle: 0,
      spinPhase: 0,
      passed: false,
      broken: false,
      isFinish: true,
    });

    this.phase = preserveStartOverlay ? 'start' : 'playing';
    this.updateBallTransform(0);
    this.updateResponsiveCamera(true, 0.016);
    this.emitSnapshot(true);
  }

  private spawnSplashDecal(floor: FloorData, localX: number, localZ: number, colorHex: number): void {
    if (this.activeDecals.length >= MAX_DECALS) {
      const oldest = this.activeDecals.shift();
      if (oldest && oldest.parent) oldest.parent.remove(oldest);
    }
    this.sharedMat.decal.color.setHex(colorHex);
    const decal = new THREE.Mesh(this.sharedGeo.decal, this.sharedMat.decal);
    decal.position.set(localX, PLATFORM_HEIGHT / 2 + 0.015, localZ);
    decal.rotation.y = Math.random() * Math.PI * 2;
    const scale = 0.78 + Math.random() * 0.42;
    decal.scale.set(scale, 1, scale);
    floor.group.add(decal);
    this.activeDecals.push(decal);
  }

  private spawnParticles(x: number, y: number, z: number, colorHex: number, count: number, speedScale: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.38 + Math.random() * 0.35;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 1;
      p.mesh.position.set(x, y, z);
      const s = 0.65 + Math.random() * 0.85;
      p.mesh.scale.setScalar(s);
      p.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const speed = (2.2 + Math.random() * 4.5) * speedScale;
      p.vx = Math.cos(angle) * speed;
      p.vy = (2.4 + Math.random() * 5.2) * speedScale;
      p.vz = Math.sin(angle) * speed;
      spawned++;
    }
  }

  private shatterFloor(floor: FloorData, isSmash = false): void {
    floor.broken = true;
    floor.passed = true;
    if (floor.bonus && !floor.bonus.collected) {
      floor.bonus.collected = true;
      floor.bonus.mesh.visible = false;
    }
    floor.group.visible = false;
    const pal = LEVEL_PALETTES[(this.level - 1) % LEVEL_PALETTES.length];
    const floorYaw = this.towerAngle + (floor.spinAngle || 0);

    for (let s = 0; s < SECTOR_COUNT; s++) {
      const sectorMesh = floor.sectors[s];
      if (!sectorMesh) continue;
      sectorMesh.visible = false;

      let shard: ShardItem | null = null;
      for (let k = 0; k < this.shardPool.length; k++) {
        const idx = (this.shardPoolCursor + k) % this.shardPool.length;
        if (!this.shardPool[idx].active) {
          shard = this.shardPool[idx];
          this.shardPoolCursor = (idx + 1) % this.shardPool.length;
          break;
        }
      }
      if (!shard) {
        shard = this.shardPool[this.shardPoolCursor];
        this.shardPoolCursor = (this.shardPoolCursor + 1) % this.shardPool.length;
      }

      const isDanger = floor.types[s] === SECTOR_TYPE.DANGER;
      shard.active = true;
      shard.life = 0;
      shard.maxLife = (isSmash ? 0.65 : 0.52) + Math.random() * 0.22;
      shard.mat.color.setHex(isDanger ? pal.danger : pal.safe);
      shard.mat.opacity = 1;

      shard.mesh.position.set(0, floor.y, 0);
      shard.mesh.rotation.set(0, floorYaw - s * SECTOR_ANGLE, 0);
      shard.mesh.scale.setScalar(1);
      shard.mesh.visible = true;

      const midAngle = (s + 0.5) * SECTOR_ANGLE - floorYaw;
      const outSpeed = (isSmash ? 5.0 : 3.2) + Math.random() * (isSmash ? 4.2 : 2.8);
      shard.vx = Math.cos(midAngle) * outSpeed;
      shard.vy = (isSmash ? 1.8 : 0.8) + Math.random() * (isSmash ? 3.8 : 2.2);
      shard.vz = Math.sin(midAngle) * outSpeed;
      shard.rx = (Math.random() - 0.5) * 6.5;
      shard.ry = (Math.random() - 0.5) * 5.5;
      shard.rz = (Math.random() - 0.5) * 6.5;
    }
  }

  private triggerCameraShake(intensity: number, duration: number): void {
    this.shakeIntensity = intensity;
    this.shakeTime = duration;
  }

  private getBallLocalCoords(extraFloorAngle = 0): { lx: number; lz: number; angle: number } {
    const totalAngle = this.towerAngle + extraFloorAngle;
    const sinA = Math.sin(totalAngle);
    const cosA = Math.cos(totalAngle);
    const lx = -BALL_ORBIT_RADIUS * sinA;
    const lz = BALL_ORBIT_RADIUS * cosA;
    let angle = Math.atan2(lz, lx);
    if (angle < 0) angle += Math.PI * 2;
    return { lx, lz, angle };
  }

  private getSectorTypeAtAngle(floor: FloorData, angleRad: number): SectorType {
    let norm = angleRad % (Math.PI * 2);
    if (norm < 0) norm += Math.PI * 2;
    const idx = Math.floor(norm / SECTOR_ANGLE) % SECTOR_COUNT;
    return floor.types[idx];
  }

  private sampleFloorUnderBall(floor: FloorData, centerAngle: number): SectorType {
    const centerType = this.getSectorTypeAtAngle(floor, centerAngle);
    if (centerType === SECTOR_TYPE.FINISH) return SECTOR_TYPE.FINISH;
    if (centerType === SECTOR_TYPE.DANGER) return SECTOR_TYPE.DANGER;
    if (centerType === SECTOR_TYPE.SAFE) return SECTOR_TYPE.SAFE;

    const edgeMargin = 0.085;
    const leftType = this.getSectorTypeAtAngle(floor, centerAngle - edgeMargin);
    const rightType = this.getSectorTypeAtAngle(floor, centerAngle + edgeMargin);

    if (leftType === SECTOR_TYPE.DANGER || rightType === SECTOR_TYPE.DANGER) return SECTOR_TYPE.DANGER;
    if (leftType === SECTOR_TYPE.SAFE || rightType === SECTOR_TYPE.SAFE) return SECTOR_TYPE.SAFE;
    return SECTOR_TYPE.EMPTY;
  }

  private addScore(points: number): void {
    this.score += points;
    this.levelScore += points;
    this.scoreBumpKey += 1;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewRecord = true;
      this.safeSetPref(PREF_KEYS.BEST_LOCAL, String(this.bestScore));
    }
  }

  private updateBallTransform(dt: number): void {
    if (dt > 0) {
      this.squashAmount = THREE.MathUtils.damp(this.squashAmount, 0, 14, dt);
    }
    const speedStretch = this.ballVy < -5 ? Math.min(0.24, Math.abs(this.ballVy) * 0.011) : 0;

    const sy = this.squashAmount > 0.01 ? 1 - 0.36 * this.squashAmount : 1 + speedStretch;
    const sxz = 1 / Math.sqrt(sy);

    this.ballPivot.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
    this.ballMeshGroup.scale.set(sxz, sy, sxz);
    this.ballMeshGroup.position.y = (sy - 1) * BALL_RADIUS;

    const activeSkinId = this.studioMode === 'balls' && this.previewSkinId ? this.previewSkinId : this.ballSkinId;
    const skin = findBallSkin(activeSkinId);
    if (this.studioMode === 'balls') {
      this.ballMeshGroup.rotation.y += dt * 1.45;
    } else if (skin.directional) {
      this.ballMeshGroup.rotation.y = Math.sin(performance.now() * 0.0024) * 0.22;
    } else if (dt > 0) {
      this.ballMeshGroup.rotation.y += dt * 0.85;
    }

    if (this.isSuperMode) {
      for (let i = 0; i < this.ballEmissiveMats.length; i++) {
        this.ballEmissiveMats[i].emissive.setHex(0xff5500);
        this.ballEmissiveMats[i].emissiveIntensity = 1.45;
      }
      this.fireAuraMat.color.setHex(0xff7700);
      this.fireAuraMat.opacity = 0.36;
      this.fireAuraMesh.scale.setScalar(1.0 + Math.sin(performance.now() * 0.025) * 0.08);
    } else if (this.hubHasGoldAura) {
      for (let i = 0; i < this.ballEmissiveMats.length; i++) {
        this.ballEmissiveMats[i].emissive.setHex(0xf5b942);
        this.ballEmissiveMats[i].emissiveIntensity = 0.32;
      }
      this.fireAuraMat.color.setHex(0xf5b942);
      this.fireAuraMat.opacity = 0.2 + Math.sin(performance.now() * 0.005) * 0.05;
      this.fireAuraMesh.scale.setScalar(1.02);
    } else {
      for (let i = 0; i < this.ballEmissiveMats.length; i++) {
        const m = this.ballEmissiveMats[i];
        if (activeSkinId === 'neon' || activeSkinId === 'atom') {
          m.emissive.setHex(this.getActiveBallColorHex());
          m.emissiveIntensity = activeSkinId === 'neon' ? 0.85 : 0.35;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
      this.fireAuraMat.opacity = 0;
    }
  }

  private updateContactShadow(): void {
    let targetFloor: FloorData | null = null;
    for (let i = 0; i < this.floors.length; i++) {
      const f = this.floors[i];
      if (f.broken) continue;
      const topY = f.y + (f.isFinish ? PLATFORM_HEIGHT * 0.675 : PLATFORM_HEIGHT * 0.5);
      if (topY <= this.ballY - BALL_RADIUS + 0.05) {
        targetFloor = f;
        break;
      }
    }

    if (!targetFloor) {
      this.contactShadowMesh.visible = false;
      return;
    }

    const { angle } = this.getBallLocalCoords(targetFloor.spinAngle || 0);
    if (this.sampleFloorUnderBall(targetFloor, angle) === SECTOR_TYPE.EMPTY) {
      this.contactShadowMesh.visible = false;
      return;
    }

    const topY = targetFloor.y + (targetFloor.isFinish ? PLATFORM_HEIGHT * 0.675 : PLATFORM_HEIGHT * 0.5);
    const dist = Math.max(0, this.ballY - BALL_RADIUS - topY);
    if (dist > 3.6) {
      this.contactShadowMesh.visible = false;
      return;
    }

    const factor = 1 - dist / 3.6;
    this.contactShadowMesh.visible = true;
    this.contactShadowMesh.position.set(0, topY + 0.02, BALL_ORBIT_RADIUS);
    this.contactShadowMesh.scale.setScalar(0.55 + factor * 0.65);
    this.sharedMat.contactShadow.opacity = 0.38 * factor;
  }

  private updatePhysics(dt: number): void {
    if (this.isHubPaused) {
      return;
    }

    if (this.studioMode === 'balls') {
      if (this.phase === 'start') {
        const baseTop = PLATFORM_HEIGHT * 0.5 + BALL_RADIUS;
        this.ballY = baseTop + 0.55 + Math.sin(performance.now() * 0.0032) * 0.14;
        this.squashAmount = 0;
      }
      this.updateBallTransform(dt);
      this.updateContactShadow();
      return;
    }

    if (this.studioMode === 'bgs' || this.isModalOpen) {
      this.updateBallTransform(0);
      return;
    }

    if (!this.isDragging && Math.abs(this.angularVelocity) > 0.001) {
      this.towerAngle += this.angularVelocity * dt;
      this.angularVelocity *= Math.exp(-8.5 * dt);
    }
    this.towerGroup.rotation.y = this.towerAngle;

    if (this.phase === 'start') {
      const t = performance.now() * 0.0055;
      const baseTop = PLATFORM_HEIGHT * 0.5 + BALL_RADIUS;
      const bounceH = Math.abs(Math.sin(t)) * 1.45;
      this.ballY = baseTop + bounceH;
      if (bounceH < 0.06) this.squashAmount = 0.7;
      this.updateBallTransform(dt);
      this.updateContactShadow();
      return;
    }

    if (this.phase !== 'playing') {
      this.updateBallTransform(dt);
      return;
    }

    this.activeDurationSec += dt;

    if (this.keysDown.left) this.angularVelocity = -3.8;
    if (this.keysDown.right) this.angularVelocity = 3.8;

    const nowSec = performance.now() * 0.001;
    for (let i = 0; i < this.floors.length; i++) {
      const fl = this.floors[i];
      if (fl.broken) continue;
      if (fl.spinMode === 'loop') {
        fl.spinAngle += fl.spinSpeed * dt;
        fl.group.rotation.y = fl.spinAngle;
      } else if (fl.spinMode === 'swing') {
        fl.spinAngle = Math.sin(nowSec * Math.abs(fl.spinSpeed) * 2.1 + fl.spinPhase) * 0.62;
        fl.group.rotation.y = fl.spinAngle;
      }
      if (fl.bonus && !fl.bonus.collected) {
        fl.bonus.mesh.rotation.y += dt * 2.6;
        fl.bonus.mesh.rotation.x += dt * 1.2;
        fl.bonus.mesh.position.y = fl.bonus.baseY + Math.sin(nowSec * 3.6 + fl.index) * 0.09;
        if (Math.abs(this.ballY - (fl.y + fl.bonus.baseY)) < 0.72) {
          const lc = this.getBallLocalCoords(fl.spinAngle || 0);
          const angDiff = Math.abs(((lc.angle - fl.bonus.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (angDiff < 0.3) {
            fl.bonus.collected = true;
            fl.bonus.mesh.visible = false;
            this.bonusSpheresCollected += 1;
            this.addScore(15);
            this.spawnParticles(0, this.ballY, BALL_ORBIT_RADIUS, 0x00d2ff, 12, 1.0);
            this.sound.playBonus();
            this.emitSnapshot(true);
          }
        }
      }
    }

    // Защита от туннелирования сквозь платформы и финиш на слабых устройствах / при падении FPS
    const substeps = dt > 0.018 ? Math.min(4, Math.ceil(dt / 0.016)) : 1;
    const stepDt = dt / substeps;
    let floorEventStopped = false;

    for (let step = 0; step < substeps && !floorEventStopped; step++) {
      const prevY = this.ballY;
      this.ballVy = Math.max(MAX_FALL_SPEED, this.ballVy + GRAVITY * stepDt);
      this.ballY += this.ballVy * stepDt;

      if (this.ballVy >= 0) {
        continue;
      }

      const prevBottom = prevY - BALL_RADIUS;
      const currBottom = this.ballY - BALL_RADIUS;

      for (let i = 0; i < this.floors.length; i++) {
        const floor = this.floors[i];
        if (floor.passed || floor.broken) continue;

        const halfH = floor.isFinish ? PLATFORM_HEIGHT * 0.675 : PLATFORM_HEIGHT * 0.5;
        const topY = floor.y + halfH;

        const reachedFinish = floor.isFinish && currBottom <= topY;
        const crossedNormal = !floor.isFinish && currBottom <= topY && prevBottom >= topY - 0.6;

        if (reachedFinish || crossedNormal) {
          const { lx, lz, angle } = this.getBallLocalCoords(floor.spinAngle || 0);
          const hitType = floor.isFinish ? SECTOR_TYPE.FINISH : this.sampleFloorUnderBall(floor, angle);

          if (hitType === SECTOR_TYPE.EMPTY) {
            this.shatterFloor(floor, false);
            this.floorsPassed += 1;
            this.comboCount += 1;
            this.isSuperMode = this.comboCount >= SUPER_COMBO_THRESHOLD;
            this.addScore(this.isSuperMode ? this.level * 2 : this.level);
            this.sound.playPassFloor(this.comboCount);
            this.emitSnapshot(true);
            continue;
          }

          if (hitType === SECTOR_TYPE.FINISH) {
            this.ballY = topY + BALL_RADIUS;
            this.ballVy = BOUNCE_VELOCITY * 0.85;
            this.squashAmount = 1.0;
            this.isSuperMode = false;
            this.comboCount = 0;
            this.floorsPassed = this.totalFloors;
            this.addScore(this.level * 10);
            this.triggerVictory();
            floorEventStopped = true;
            break;
          }

          if (this.isSuperMode) {
            this.ballY = topY + BALL_RADIUS;
            this.ballVy = BOUNCE_VELOCITY;
            this.squashAmount = 1.0;

            this.shatterFloor(floor, true);
            this.floorsPassed += 1;
            this.smashBonusCount += 1;
            this.addScore(this.level * 5);
            this.spawnParticles(0, topY + 0.1, BALL_ORBIT_RADIUS, 0xff7b00, 18, 1.35);
            this.triggerCameraShake(0.24, 0.22);
            this.sound.playSmash();

            this.comboCount = 0;
            this.isSuperMode = false;
            this.emitSnapshot(true);
            floorEventStopped = true;
            break;
          }

          if (hitType === SECTOR_TYPE.DANGER) {
            this.ballY = topY + BALL_RADIUS;
            this.ballVy = 0;
            this.squashAmount = 0.85;
            this.spawnParticles(0, topY + 0.1, BALL_ORBIT_RADIUS, 0xff2448, 20, 1.1);
            this.triggerCameraShake(0.32, 0.28);
            this.sound.playGameOver();
            this.triggerGameOver();
            floorEventStopped = true;
            break;
          }

          if (hitType === SECTOR_TYPE.SAFE) {
            const ballColHex = this.getActiveBallColorHex();
            this.ballY = topY + BALL_RADIUS;
            this.ballVy = BOUNCE_VELOCITY;
            this.squashAmount = 1.0;
            this.comboCount = 0;
            this.isSuperMode = false;

            this.spawnSplashDecal(floor, lx, lz, ballColHex);
            this.spawnParticles(0, topY + 0.08, BALL_ORBIT_RADIUS, ballColHex, 10, 0.85);
            this.sound.playBounce();
            this.emitSnapshot(true);
            floorEventStopped = true;
            break;
          }
        }
      }
    }

    if (this.ballY < this.cameraLowestBallY) {
      this.cameraLowestBallY = this.ballY;
    }

    this.trailSpawnAcc += dt;
    if (this.trailSpawnAcc >= 0.022) {
      this.trailSpawnAcc = 0;
      const tItem = this.trailPool[this.trailHead];
      this.trailHead = (this.trailHead + 1) % TRAIL_COUNT;

      tItem.age = 0;
      tItem.mesh.visible = true;
      tItem.mesh.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
      tItem.mat.color.setHex(this.isSuperMode ? 0xff7b00 : this.getActiveBallColorHex());
      tItem.mat.opacity = this.isSuperMode ? 0.65 : 0.35;
      tItem.mesh.scale.setScalar(this.isSuperMode ? 1.08 : 0.82);
    }

    this.updateBallTransform(dt);
    this.updateContactShadow();
  }

  private updateEffects(dt: number): void {
    for (let i = 0; i < this.trailPool.length; i++) {
      const t = this.trailPool[i];
      if (!t.mesh.visible) continue;
      t.age += dt * 3.4;
      if (t.age >= 1) {
        t.mesh.visible = false;
      } else {
        const k = 1 - t.age;
        t.mesh.scale.setScalar((this.isSuperMode ? 1.05 : 0.8) * k);
        t.mat.opacity = (this.isSuperMode ? 0.6 : 0.32) * k;
      }
    }

    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy += GRAVITY * 0.55 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const k = 1 - p.life / p.maxLife;
      p.mat.opacity = k;
      p.mesh.scale.setScalar(k);
    }

    for (let i = 0; i < this.shardPool.length; i++) {
      const sh = this.shardPool[i];
      if (!sh.active) continue;
      sh.life += dt;
      if (sh.life >= sh.maxLife) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }
      sh.vy += GRAVITY * 0.65 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      sh.mesh.rotation.z += sh.rz * dt;
      const k = 1 - sh.life / sh.maxLife;
      sh.mat.opacity = k;
      sh.mesh.scale.setScalar(0.35 + 0.65 * k);
    }
  }

  private updateEnvAnimation(dt: number): void {
    this.envTime += dt;
    this.envCamGroup.position.y = THREE.MathUtils.damp(
      this.envCamGroup.position.y,
      this.studioMode === 'balls' ? this.ballY : this.cameraLowestBallY,
      8,
      Math.max(0.001, dt)
    );
    for (let i = 0; i < this.envAnimators.length; i++) {
      this.envAnimators[i](dt, this.envTime);
    }
  }

  private updateResponsiveCamera(snapImmediate: boolean, dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const distScale = aspect < 0.72 ? THREE.MathUtils.clamp(0.72 / aspect, 1.0, 1.38) : 1.0;
    const previewZoom = this.studioMode === 'balls' ? 0.82 : this.studioMode === 'bgs' ? 1.16 : 1.0;
    const camX = (this.studioMode === 'balls' ? 1.25 : 2.6) * distScale;
    const camZ = 11.4 * distScale * previewZoom;
    const baseY = this.studioMode === 'balls' ? this.ballY : this.cameraLowestBallY;
    const targetCamY = baseY + (this.studioMode === 'balls' ? 1.8 : this.studioMode === 'bgs' ? 4.4 : 5.2);
    const targetLookY = baseY - (this.studioMode === 'balls' ? 1.05 : this.studioMode === 'bgs' ? 1.65 : 2.65);

    if (snapImmediate) {
      this.camera.position.set(camX, targetCamY, camZ);
      this.cameraLookAtY = targetLookY;
    } else {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 7.5, dt);
      this.cameraLookAtY = THREE.MathUtils.damp(this.cameraLookAtY, targetLookY, 8.5, dt);
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const mag = this.shakeIntensity * (this.shakeTime / 0.25);
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
    }

    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.lookAt(0, this.cameraLookAtY, 0);

    this.keyLight.position.y = this.cameraLowestBallY + 12;
    this.keyLight.target.position.set(0, this.cameraLowestBallY - 2, 0);
  }

  private triggerGameOver(): void {
    this.phase = 'gameover';
    const dur = Math.max(1, Math.round(this.activeDurationSec));
    this.persistState(true);
    this.emitSnapshot(true);
    this.callbacks.onMatchFinish({
      score: this.levelScore,
      result: 'loss',
      durationSec: dur,
    });
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    // Сразу открываем и сохраняем следующий уровень, чтобы прогресс не терялся даже без нажатия «Далее»
    const unlockedNext = this.level + 1;
    this.maxUnlockedLevel = Math.max(this.maxUnlockedLevel, unlockedNext);
    this.savedCurrentLevel = Math.max(this.savedCurrentLevel, unlockedNext);
    this.persistState(true);

    this.spawnParticles(0, this.ballY, BALL_ORBIT_RADIUS, 0x4ade80, 16, 1.3);
    this.spawnParticles(0, this.ballY, BALL_ORBIT_RADIUS, 0xf5b942, 16, 1.4);
    this.sound.playVictory();
    const dur = Math.max(1, Math.round(this.activeDurationSec));
    this.emitSnapshot(true);
    this.callbacks.onMatchFinish({
      score: this.levelScore,
      result: 'win',
      durationSec: dur,
    });
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTime < 120) return;
    this.lastEmitTime = now;

    this.callbacks.onSnapshot({
      phase: this.phase,
      level: this.level,
      maxUnlockedLevel: this.maxUnlockedLevel,
      score: this.score,
      bestScore: this.bestScore,
      isNewRecord: this.isNewRecord,
      floorsPassed: this.floorsPassed,
      totalFloors: this.totalFloors,
      comboCount: this.comboCount,
      isSuperMode: this.isSuperMode,
      smashBonusCount: this.smashBonusCount,
      bonusSpheresCollected: this.bonusSpheresCollected,
      isPaused: this.isHubPaused,
      soundEnabled: this.sound.isEnabled,
      ballSkinId: this.ballSkinId,
      ballColorPref: this.ballColorPref,
      bgThemeId: this.bgThemeId,
      effectiveBgId: this.getEffectiveBgTheme(this.level).id,
      durationSec: Math.max(1, Math.round(this.activeDurationSec)),
      scoreBumpKey: this.scoreBumpKey,
    });
  }

  // Обработчики ввода и жизненного цикла
  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (
      this.isHubPaused ||
      this.isModalOpen ||
      this.studioMode !== 'none' ||
      this.phase === 'gameover' ||
      this.phase === 'victory'
    ) {
      return;
    }
    if (this.phase === 'start') {
      this.startFromOverlay();
    }
    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.angularVelocity = 0;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    const deltaAngle = dx * SWIPE_SENSITIVITY;
    this.towerAngle += deltaAngle;
    this.angularVelocity = THREE.MathUtils.lerp(this.angularVelocity, deltaAngle * 42, 0.55);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isHubPaused || this.isModalOpen || this.studioMode !== 'none') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keysDown.left = true;
      if (this.phase === 'start') this.startFromOverlay();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keysDown.right = true;
      if (this.phase === 'start') this.startFromOverlay();
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (this.phase === 'gameover') this.restartLevel();
      else if (this.phase === 'victory') this.goNextLevel();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keysDown.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keysDown.right = false;
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private readonly tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (!this.contextLost) {
      this.updatePhysics(dt);
      if (!this.isHubPaused) {
        this.updateEffects(dt);
        this.updateEnvAnimation(dt);
      }
      this.updateResponsiveCamera(false, dt);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);

    this.clearTower();
    this.clearEnv3D();
    this.disposeSkinGroup();

    this.sharedGeo.sector.dispose();
    this.sharedGeo.finishSector.dispose();
    this.sharedGeo.decal.dispose();
    this.sharedGeo.particle.dispose();
    this.sharedGeo.trail.dispose();
    this.sharedGeo.contactShadow.dispose();
    this.sharedGeo.bonusGem.dispose();

    Object.values(this.sharedMat).forEach((m) => m.dispose());
    this.fireAuraMesh.geometry.dispose();
    this.fireAuraMat.dispose();
    this.trailPool.forEach((t) => t.mat.dispose());
    this.particlePool.forEach((p) => p.mat.dispose());
    this.shardPool.forEach((s) => s.mat.dispose());

    this.dangerTex.dispose();
    this.columnTex.dispose();
    this.splashTex.dispose();
    this.skyTexture.dispose();
    this.envMapTex?.dispose();

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
