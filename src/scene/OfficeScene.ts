import * as THREE from 'three';
import type { OfficeAgentState, OfficeSnapshot } from '../data/types.ts';
import { OFFICE_BOUNDS, PALETTE, ROLE_COLORS, ROOM_BY_ID, ROOM_DEPTH, ROOM_WIDTH, ROOMS } from './layout.ts';
import { createNameTagTexture, createRoomLabelTexture, createTaskBoardTexture } from './textures.ts';

const DEFAULT_TARGET = new THREE.Vector3(0, 0.25, 0.4);

interface AnimatedAgent {
  readonly id: string;
  readonly group: THREE.Group;
  readonly baseY: number;
  readonly phase: number;
  readonly indicator: THREE.Object3D | null;
  readonly selectionRing: THREE.Mesh;
}

interface RoomPlaque {
  readonly mesh: THREE.Mesh;
  readonly label: string;
  readonly accent: number;
  texture: THREE.CanvasTexture;
}

function computeSnapshotKey(snapshot: OfficeSnapshot): string {
  const statsKey = [
    snapshot.stats.openTasks,
    snapshot.stats.verifiedDone,
    snapshot.stats.unverifiedDone,
    snapshot.stats.blockedCount,
    snapshot.stats.activeMeetings,
    snapshot.stats.ignoredComments,
  ]
    .map((n) => String(n))
    .join(',');
  const tasksKey = snapshot.tasks
    .map(
      (task) =>
        `${String(task.number)}:${task.state}:${task.title}:${task.assignedAgent ?? ''}:${task.lastAction ?? ''}:${task.lastStatus ?? ''}`,
    )
    .join('|');
  const eventsKey = snapshot.events
    .map((event) => `${event.id}:${event.agent}:${event.action}:${event.status}`)
    .join('|');
  const agentsKey = snapshot.agents
    .map(
      (agent) =>
        `${agent.id}:${agent.room}:${agent.lastAction ?? ''}:${agent.lastStatus}:${String(agent.isHired)}`,
    )
    .join('|');
  return `${snapshot.generatedAt}#${snapshot.source}#${String(snapshot.tasks.length)}#${String(snapshot.events.length)}#${String(snapshot.agents.length)}#${statsKey}#${tasksKey}#${eventsKey}#${agentsKey}`;
}

export interface OfficeSceneOptions {
  readonly container: HTMLElement;
  readonly onSelectAgent: (agentId: string) => void;
}

export interface OfficeSceneStats {
  readonly drawCalls: number;
  readonly roomCount: number;
  readonly agentCount: number;
  readonly webglAvailable: boolean;
}

export class OfficeScene {
  public readonly webglAvailable: boolean;

  private readonly container: HTMLElement;
  private readonly onSelectAgent: (agentId: string) => void;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly agentGroup = new THREE.Group();
  private readonly boardGroup = new THREE.Group();
  private readonly pickables: THREE.Object3D[] = [];
  private readonly animatedAgents: AnimatedAgent[] = [];
  private readonly staticTextures: THREE.Texture[] = [];
  private readonly staticMaterials: THREE.Material[] = [];
  private readonly staticGeometries: THREE.BufferGeometry[] = [];
  private readonly agentTextures: THREE.Texture[] = [];
  private readonly agentMaterials: THREE.Material[] = [];
  private readonly agentGeometries: THREE.BufferGeometry[] = [];
  private readonly roomPlaques: RoomPlaque[] = [];
  private readonly activePointers = new Map<number, { x: number; y: number }>();

  private boardTexture: THREE.Texture | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private reducedMotionQuery: MediaQueryList | null = null;
  private prefersReducedMotion = false;
  private contextLost = false;
  private rafId: number | null = null;
  private disposed = false;
  private selectedAgentId: string | null = null;
  private lastSnapshotKey: string | null = null;
  private currentSnapshot: OfficeSnapshot | null = null;

  private readonly target = DEFAULT_TARGET.clone();
  private readonly cameraOffset = new THREE.Vector3(16, 20, 19);
  private zoomLevel = 1;
  private baseFrustumSize = 26;
  private pointerDownPos: { x: number; y: number } | null = null;
  private pointerMoved = false;
  private lastPinchDistance: number | null = null;
  private clockStart = performance.now();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  // Shared materials and primitives keep draw calls and allocations low.
  private readonly matWood: THREE.MeshStandardMaterial;
  private readonly matDarkWood: THREE.MeshStandardMaterial;
  private readonly matMetal: THREE.MeshStandardMaterial;
  private readonly matGold: THREE.MeshStandardMaterial;
  private readonly matScreen: THREE.MeshStandardMaterial;
  private readonly matChair: THREE.MeshStandardMaterial;
  private readonly matPlant: THREE.MeshStandardMaterial;
  private readonly matPot: THREE.MeshStandardMaterial;
  private readonly matRug: THREE.MeshStandardMaterial;
  private readonly matIvory: THREE.MeshStandardMaterial;
  private readonly matWall: THREE.MeshStandardMaterial;
  private readonly matFloor: THREE.MeshStandardMaterial;
  private readonly matFloorEdge: THREE.MeshStandardMaterial;

  private boardMesh: THREE.Mesh | null = null;

  public constructor(options: OfficeSceneOptions) {
    this.container = options.container;
    this.onSelectAgent = options.onSelectAgent;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.night);

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 480);
    this.baseFrustumSize = this.computeBaseFrustum(width, height);

    const aspect = width / height;
    this.camera = new THREE.OrthographicCamera(
      (-this.baseFrustumSize * aspect) / 2,
      (this.baseFrustumSize * aspect) / 2,
      this.baseFrustumSize / 2,
      -this.baseFrustumSize / 2,
      0.1,
      120,
    );
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);

    this.matWood = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.78 }));
    this.matDarkWood = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x3b2d26, roughness: 0.8 }));
    this.matMetal = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x4b4e54, roughness: 0.45, metalness: 0.5 }));
    this.matGold = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.gold, roughness: 0.35, metalness: 0.65 }));
    this.matScreen = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x2c4b6e, emissive: 0x1b3c5e, emissiveIntensity: 0.8, roughness: 0.25 }));
    this.matChair = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x37383d, roughness: 0.82 }));
    this.matPlant = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x3e6b48, roughness: 0.88 }));
    this.matPot = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x7c4a3a, roughness: 0.9 }));
    this.matRug = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.burgundy, roughness: 0.95 }));
    this.matIvory = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.ivory, roughness: 0.7 }));
    this.matWall = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.burgundy, roughness: 0.82 }));
    this.matFloor = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.slate, roughness: 0.9 }));
    this.matFloorEdge = this.trackMaterial(new THREE.MeshStandardMaterial({ color: PALETTE.slateLight, roughness: 0.85 }));

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.className = 'office-canvas';
      renderer.domElement.setAttribute('aria-label', 'مشهد المكتب ثلاثي الأبعاد');
      renderer.domElement.setAttribute('role', 'img');
      this.container.appendChild(renderer.domElement);
      this.webglAvailable = true;
    } catch {
      this.webglAvailable = false;
    }

    this.renderer = renderer;

    const winWithMatchMedia = window as {
      readonly matchMedia?: (query: string) => MediaQueryList;
    };
    if (typeof winWithMatchMedia.matchMedia === 'function') {
      this.reducedMotionQuery = winWithMatchMedia.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = this.reducedMotionQuery.matches;
      this.reducedMotionQuery.addEventListener('change', this.handleReducedMotionChange);
    }

    if (this.webglAvailable && this.renderer !== null) {
      this.setupLighting();
      this.buildArchitecture();
      this.buildTaskBoardFrame();
      this.scene.add(this.boardGroup);
      this.scene.add(this.agentGroup);
      this.bindEvents(this.renderer.domElement);
      this.watchFontsReady();
      this.renderFrame();
      this.syncLoopState();
    }
  }

  public updateSnapshot(snapshot: OfficeSnapshot): void {
    if (!this.webglAvailable || this.renderer === null || this.disposed) {
      return;
    }
    const nextKey = computeSnapshotKey(snapshot);
    if (nextKey === this.lastSnapshotKey) {
      return;
    }
    this.lastSnapshotKey = nextKey;
    this.currentSnapshot = snapshot;
    this.updateTaskBoard(snapshot);
    this.rebuildAgents(snapshot.agents);
    this.syncLoopState();
    this.renderFrame();
  }

  public setSelectedAgent(agentId: string | null): void {
    this.selectedAgentId = agentId;
    for (const agent of this.animatedAgents) {
      agent.selectionRing.visible = agent.id === agentId;
    }
    this.renderFrame();
  }

  public zoomIn(): void {
    this.zoomLevel = Math.min(2.4, this.zoomLevel * 1.2);
    this.updateProjection();
  }

  public zoomOut(): void {
    this.zoomLevel = Math.max(0.65, this.zoomLevel / 1.2);
    this.updateProjection();
  }

  public resetView(): void {
    this.zoomLevel = 1;
    this.target.copy(DEFAULT_TARGET);
    this.updateProjection();
    this.updateCameraTransform();
  }

  public getStats(): OfficeSceneStats {
    return {
      drawCalls: this.renderer?.info.render.calls ?? 0,
      roomCount: ROOMS.length,
      agentCount: this.animatedAgents.length,
      webglAvailable: this.webglAvailable,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.reducedMotionQuery !== null) {
      this.reducedMotionQuery.removeEventListener('change', this.handleReducedMotionChange);
      this.reducedMotionQuery = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.renderer !== null) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored,
      );
    }

    this.disposeAgentResources();

    this.boardTexture?.dispose();
    this.boardTexture = null;

    for (const plaque of this.roomPlaques) {
      plaque.texture.dispose();
    }
    this.roomPlaques.length = 0;

    for (const texture of this.staticTextures) {
      texture.dispose();
    }
    this.staticTextures.length = 0;

    for (const material of this.staticMaterials) {
      material.dispose();
    }
    this.staticMaterials.length = 0;

    for (const geometry of this.staticGeometries) {
      geometry.dispose();
    }
    this.staticGeometries.length = 0;

    if (this.renderer !== null) {
      this.renderer.domElement.remove();
      this.renderer.dispose();
    }
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.staticGeometries.push(geometry);
    return geometry;
  }

  private trackMaterial<T extends THREE.Material>(material: T): T {
    this.staticMaterials.push(material);
    return material;
  }

  private trackAgentGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.agentGeometries.push(geometry);
    return geometry;
  }

  private trackAgentMaterial<T extends THREE.Material>(material: T): T {
    this.agentMaterials.push(material);
    return material;
  }

  private trackAgentTexture<T extends THREE.Texture>(texture: T): T {
    this.agentTextures.push(texture);
    return texture;
  }

  private disposeAgentResources(): void {
    for (const texture of this.agentTextures) {
      texture.dispose();
    }
    this.agentTextures.length = 0;

    for (const material of this.agentMaterials) {
      material.dispose();
    }
    this.agentMaterials.length = 0;

    for (const geometry of this.agentGeometries) {
      geometry.dispose();
    }
    this.agentGeometries.length = 0;
  }

  private watchFontsReady(): void {
    const docWithFonts = document as { readonly fonts?: FontFaceSet };
    const fontSet = docWithFonts.fonts;
    if (fontSet === undefined) {
      return;
    }
    void fontSet.ready.then(
      () => {
        if (this.disposed || !this.webglAvailable || this.renderer === null) {
          return;
        }
        this.refreshRoomPlaques();
        if (this.currentSnapshot !== null) {
          this.updateTaskBoard(this.currentSnapshot);
          this.rebuildAgents(this.currentSnapshot.agents);
          this.syncLoopState();
        }
        this.renderFrame();
      },
      () => {
        // Keep fallback font rendering if font loading rejects.
      },
    );
  }

  private refreshRoomPlaques(): void {
    for (const plaque of this.roomPlaques) {
      const mat = plaque.mesh.material;
      if (!(mat instanceof THREE.MeshBasicMaterial)) {
        continue;
      }
      plaque.texture.dispose();
      const nextTexture = createRoomLabelTexture(plaque.label, plaque.accent);
      plaque.texture = nextTexture;
      mat.map = nextTexture;
      mat.needsUpdate = true;
    }
  }

  private computeBaseFrustum(width: number, height: number): number {
    const aspect = width / height;
    // Frame the full 2x3 isometric footprint and golden wall board inside narrow Android portrait screens.
    if (aspect < 0.75) {
      return 44;
    }
    if (aspect < 1.1) {
      return 32;
    }
    return 24;
  }

  private updateProjection(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 480);
    const aspect = width / height;
    const frustum = this.baseFrustumSize / this.zoomLevel;

    this.camera.left = (-frustum * aspect) / 2;
    this.camera.right = (frustum * aspect) / 2;
    this.camera.top = frustum / 2;
    this.camera.bottom = -frustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderFrame();
  }

  private updateCameraTransform(): void {
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
    this.renderFrame();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf7efe0, 0x2a1b24, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 1.45);
    key.position.set(14, 24, 16);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x8e4b62, 0.55);
    rim.position.set(-16, 12, -14);
    this.scene.add(rim);

    const boardGlow = new THREE.PointLight(PALETTE.goldSoft, 2.2, 14, 1.6);
    boardGlow.position.set(0, 3.6, -OFFICE_BOUNDS.depth / 2 + 2.2);
    this.scene.add(boardGlow);
  }

  private readonly monitorPositions: { x: number; z: number }[] = [];
  private readonly plantPositions: { x: number; z: number }[] = [];
  private readonly deskLegSpecs: { x: number; z: number; depth: number }[] = [];

  private buildInstancedPositions(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    transforms: readonly { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[],
  ): void {
    if (transforms.length === 0) {
      return;
    }
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    const dummy = new THREE.Object3D();
    transforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }

  private buildArchitecture(): void {
    // Base slab
    const baseGeo = this.trackGeometry(
      new THREE.BoxGeometry(OFFICE_BOUNDS.width + 0.8, 0.55, OFFICE_BOUNDS.depth + 0.8),
    );
    const base = new THREE.Mesh(baseGeo, this.matDarkWood);
    base.position.set(0, -0.45, 0);
    this.scene.add(base);

    // Back and left exterior cutaway walls (burgundy with gold coping)
    const backWallGeo = this.trackGeometry(new THREE.BoxGeometry(OFFICE_BOUNDS.width + 0.5, 4.1, 0.32));
    const backWall = new THREE.Mesh(backWallGeo, this.matWall);
    backWall.position.set(0, 1.9, -OFFICE_BOUNDS.depth / 2 - 0.1);
    this.scene.add(backWall);

    const backTrimGeo = this.trackGeometry(new THREE.BoxGeometry(OFFICE_BOUNDS.width + 0.6, 0.14, 0.38));
    const backTrim = new THREE.Mesh(backTrimGeo, this.matGold);
    backTrim.position.set(0, 4.02, -OFFICE_BOUNDS.depth / 2 - 0.1);
    this.scene.add(backTrim);

    const leftWallGeo = this.trackGeometry(new THREE.BoxGeometry(0.32, 3.3, OFFICE_BOUNDS.depth + 0.35));
    const leftWall = new THREE.Mesh(leftWallGeo, this.matWall);
    leftWall.position.set(-OFFICE_BOUNDS.width / 2 - 0.1, 1.5, 0);
    this.scene.add(leftWall);

    const leftTrimGeo = this.trackGeometry(new THREE.BoxGeometry(0.38, 0.14, OFFICE_BOUNDS.depth + 0.45));
    const leftTrim = new THREE.Mesh(leftTrimGeo, this.matGold);
    leftTrim.position.set(-OFFICE_BOUNDS.width / 2 - 0.1, 3.22, 0);
    this.scene.add(leftTrim);

    // Dividers (batched into 2 draw calls)
    const dividerXGeo = this.trackGeometry(new THREE.BoxGeometry(0.14, 0.65, OFFICE_BOUNDS.depth - 0.9));
    const midDividerX = new THREE.Mesh(dividerXGeo, this.matWall);
    midDividerX.position.set(0, 0.32, 0);
    this.scene.add(midDividerX);

    const dividerZGeo = this.trackGeometry(new THREE.BoxGeometry(ROOM_WIDTH * 2 + 0.45, 0.65, 0.14));
    this.buildInstancedPositions(dividerZGeo, this.matWall, [
      { x: 0, y: 0.32, z: -(ROOM_DEPTH + 0.45) / 2 },
      { x: 0, y: 0.32, z: (ROOM_DEPTH + 0.45) / 2 },
    ]);

    // Room floors, edges, and rugs (batched into 3 draw calls total)
    const floorGeo = this.trackGeometry(new THREE.BoxGeometry(ROOM_WIDTH, 0.24, ROOM_DEPTH));
    const edgeGeo = this.trackGeometry(new THREE.BoxGeometry(ROOM_WIDTH + 0.12, 0.08, ROOM_DEPTH + 0.12));
    const rugGeo = this.trackGeometry(new THREE.BoxGeometry(ROOM_WIDTH * 0.58, 0.05, ROOM_DEPTH * 0.56));

    this.buildInstancedPositions(
      floorGeo,
      this.matFloor,
      ROOMS.map((room) => ({ x: room.centerX, y: -0.06, z: room.centerZ })),
    );
    this.buildInstancedPositions(
      edgeGeo,
      this.matFloorEdge,
      ROOMS.map((room) => ({ x: room.centerX, y: -0.14, z: room.centerZ })),
    );
    this.buildInstancedPositions(
      rugGeo,
      this.matRug,
      ROOMS.filter((room) => room.hasRug).map((room) => ({
        x: room.centerX,
        y: 0.085,
        z: room.centerZ + 0.15,
      })),
    );

    // Accent strips (1 instanced draw call using per-instance color)
    const stripGeo = this.trackGeometry(new THREE.BoxGeometry(ROOM_WIDTH * 0.32, 0.07, 0.12));
    const stripMat = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }));
    const strips = new THREE.InstancedMesh(stripGeo, stripMat, ROOMS.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    ROOMS.forEach((room, idx) => {
      dummy.position.set(room.centerX, 0.08, room.centerZ + ROOM_DEPTH / 2 - 0.12);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      strips.setMatrixAt(idx, dummy.matrix);
      strips.setColorAt(idx, color.setHex(room.accent));
    });
    strips.instanceMatrix.needsUpdate = true;
    if (strips.instanceColor !== null) {
      strips.instanceColor.needsUpdate = true;
    }
    this.scene.add(strips);

    const plaqueGeo = this.trackGeometry(new THREE.PlaneGeometry(3.4, 0.64));
    for (const room of ROOMS) {
      const plaqueTex = createRoomLabelTexture(room.label, room.accent);
      const plaqueMat = this.trackMaterial(
        new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true }),
      );
      const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
      plaque.rotation.x = -Math.PI / 2;
      plaque.position.set(room.centerX, 0.095, room.centerZ + ROOM_DEPTH / 2 - 0.68);
      this.scene.add(plaque);
      this.roomPlaques.push({
        mesh: plaque,
        label: room.label,
        accent: room.accent,
        texture: plaqueTex,
      });

      this.populateRoomFurniture(room.id, room.centerX, room.centerZ);
    }

    // Flush batched monitors, desk legs, and plants into InstancedMeshes (5 draw calls total)
    const panelGeo = this.trackGeometry(new THREE.BoxGeometry(0.68, 0.44, 0.06));
    const standGeo = this.trackGeometry(new THREE.BoxGeometry(0.12, 0.22, 0.12));
    this.buildInstancedPositions(
      panelGeo,
      this.matScreen,
      this.monitorPositions.map((p) => ({ x: p.x, y: 1.15, z: p.z })),
    );
    this.buildInstancedPositions(
      standGeo,
      this.matMetal,
      this.monitorPositions.map((p) => ({ x: p.x, y: 0.9, z: p.z })),
    );

    const legGeo = this.trackGeometry(new THREE.BoxGeometry(0.14, 0.74, 1));
    this.buildInstancedPositions(
      legGeo,
      this.matMetal,
      this.deskLegSpecs.map((l) => ({ x: l.x, y: 0.37, z: l.z, sz: l.depth * 0.78 })),
    );

    const potGeo = this.trackGeometry(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 7));
    const leafGeo = this.trackGeometry(new THREE.DodecahedronGeometry(0.34, 0));
    this.buildInstancedPositions(
      potGeo,
      this.matPot,
      this.plantPositions.map((p) => ({ x: p.x, y: 0.22, z: p.z })),
    );
    this.buildInstancedPositions(
      leafGeo,
      this.matPlant,
      this.plantPositions.map((p) => ({ x: p.x, y: 0.68, z: p.z })),
    );
  }

  private populateRoomFurniture(roomId: string, cx: number, cz: number): void {
    if (roomId === 'ceo') {
      this.addDesk(cx - 1.2, cz - 1.45, 2.8, 1.15, true);
      this.addMonitor(cx - 1.2, cz - 1.55);
      this.addLamp(cx - 2.35, cz - 1.55);
      this.addPlant(cx + 2.6, cz - 1.8);
      this.addCabinet(cx + 2.45, cz - 0.3);
      return;
    }

    if (roomId === 'meeting') {
      const tableTopGeo = this.trackGeometry(new THREE.CylinderGeometry(1.45, 1.45, 0.14, 10));
      const tableTop = new THREE.Mesh(tableTopGeo, this.matWood);
      tableTop.position.set(cx, 0.78, cz + 0.15);
      this.scene.add(tableTop);

      const legGeo = this.trackGeometry(new THREE.CylinderGeometry(0.18, 0.34, 0.72, 8));
      const leg = new THREE.Mesh(legGeo, this.matMetal);
      leg.position.set(cx, 0.36, cz + 0.15);
      this.scene.add(leg);

      this.addPlant(cx + 2.8, cz - 1.8);
      this.addCabinet(cx - 2.75, cz - 1.6);
      return;
    }

    if (roomId === 'dev') {
      this.addDesk(cx - 1.7, cz - 0.8, 2.2, 1.0, false);
      this.addMonitor(cx - 1.95, cz - 0.9);
      this.addMonitor(cx - 1.2, cz - 0.9);

      this.addDesk(cx + 1.3, cz - 0.8, 2.2, 1.0, false);
      this.addMonitor(cx + 1.05, cz - 0.9);
      this.addMonitor(cx + 1.8, cz - 0.9);

      this.addPlant(cx - 3.05, cz - 1.95);
      return;
    }

    if (roomId === 'design') {
      this.addDesk(cx - 1.2, cz - 0.85, 2.5, 1.2, true);
      this.addMonitor(cx - 1.2, cz - 0.95);

      const easelGeo = this.trackGeometry(new THREE.BoxGeometry(1.8, 1.45, 0.1));
      const easel = new THREE.Mesh(easelGeo, this.matIvory);
      easel.position.set(cx + 1.8, 1.25, cz - 1.15);
      easel.rotation.y = -0.35;
      this.scene.add(easel);

      const easelLegGeo = this.trackGeometry(new THREE.BoxGeometry(0.14, 0.9, 0.14));
      const easelLeg = new THREE.Mesh(easelLegGeo, this.matDarkWood);
      easelLeg.position.set(cx + 1.8, 0.45, cz - 1.15);
      this.scene.add(easelLeg);

      const swatchGeo = this.trackGeometry(new THREE.BoxGeometry(0.36, 0.36, 0.05));
      const swatchMat = this.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
      const swatches = new THREE.InstancedMesh(swatchGeo, swatchMat, 3);
      const swatchColors = [PALETTE.gold, PALETTE.burgundy, 0xd96b43];
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      swatchColors.forEach((hex, idx) => {
        dummy.position.set(cx + 1.32 + idx * 0.45, 1.28, cz - 1.08 + idx * 0.16);
        dummy.rotation.set(0, -0.35, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        swatches.setMatrixAt(idx, dummy.matrix);
        swatches.setColorAt(idx, color.setHex(hex));
      });
      swatches.instanceMatrix.needsUpdate = true;
      if (swatches.instanceColor !== null) {
        swatches.instanceColor.needsUpdate = true;
      }
      this.scene.add(swatches);

      this.addPlant(cx + 2.8, cz + 1.45);
      return;
    }

    if (roomId === 'qa') {
      this.addDesk(cx - 0.15, cz - 0.85, 4.4, 1.05, false);
      this.addMonitor(cx - 1.45, cz - 0.95);
      this.addMonitor(cx - 0.15, cz - 0.95);
      this.addMonitor(cx + 1.15, cz - 0.95);
      this.addPlant(cx - 2.95, cz + 1.3);
      return;
    }

    if (roomId === 'hr') {
      this.addDesk(cx - 1.4, cz - 1.1, 2.1, 0.95, true);

      const sofaGeo = this.trackGeometry(new THREE.BoxGeometry(2.5, 0.55, 0.95));
      const sofa = new THREE.Mesh(sofaGeo, this.matChair);
      sofa.position.set(cx + 1.55, 0.34, cz - 1.15);
      this.scene.add(sofa);

      const sofaBackGeo = this.trackGeometry(new THREE.BoxGeometry(2.5, 0.52, 0.25));
      const sofaBack = new THREE.Mesh(sofaBackGeo, this.matChair);
      sofaBack.position.set(cx + 1.55, 0.72, cz - 1.55);
      this.scene.add(sofaBack);

      const coffeeGeo = this.trackGeometry(new THREE.BoxGeometry(1.5, 0.32, 0.75));
      const coffee = new THREE.Mesh(coffeeGeo, this.matWood);
      coffee.position.set(cx + 1.55, 0.22, cz - 0.05);
      this.scene.add(coffee);

      this.addPlant(cx + 2.85, cz - 1.85);
    }
  }

  private addDesk(x: number, z: number, width: number, depth: number, executive: boolean): void {
    const topGeo = this.trackGeometry(new THREE.BoxGeometry(width, 0.12, depth));
    const top = new THREE.Mesh(topGeo, executive ? this.matDarkWood : this.matWood);
    top.position.set(x, 0.78, z);
    this.scene.add(top);

    this.deskLegSpecs.push({ x: x - width / 2 + 0.18, z, depth });
    this.deskLegSpecs.push({ x: x + width / 2 - 0.18, z, depth });

    if (executive) {
      const trimGeo = this.trackGeometry(new THREE.BoxGeometry(width + 0.04, 0.045, 0.06));
      const trim = new THREE.Mesh(trimGeo, this.matGold);
      trim.position.set(x, 0.74, z + depth / 2);
      this.scene.add(trim);
    }
  }

  private addMonitor(x: number, z: number): void {
    this.monitorPositions.push({ x, z });
  }

  private addLamp(x: number, z: number): void {
    const stemGeo = this.trackGeometry(new THREE.CylinderGeometry(0.06, 0.12, 0.38, 6));
    const stem = new THREE.Mesh(stemGeo, this.matGold);
    stem.position.set(x, 1.0, z);
    this.scene.add(stem);

    const shadeGeo = this.trackGeometry(new THREE.ConeGeometry(0.22, 0.2, 6));
    const shade = new THREE.Mesh(shadeGeo, this.matIvory);
    shade.position.set(x, 1.24, z);
    this.scene.add(shade);
  }

  private addCabinet(x: number, z: number): void {
    const cabGeo = this.trackGeometry(new THREE.BoxGeometry(0.95, 1.25, 1.6));
    const cab = new THREE.Mesh(cabGeo, this.matDarkWood);
    cab.position.set(x, 0.68, z);
    this.scene.add(cab);
  }

  private addPlant(x: number, z: number): void {
    this.plantPositions.push({ x, z });
  }

  private buildTaskBoardFrame(): void {
    const frameW = 8.4;
    const frameH = 3.15;
    const zPos = -OFFICE_BOUNDS.depth / 2 + 0.18;

    const frameGeo = this.trackGeometry(new THREE.BoxGeometry(frameW + 0.34, frameH + 0.34, 0.22));
    const frame = new THREE.Mesh(frameGeo, this.matGold);
    frame.position.set(0, 2.38, zPos);
    this.boardGroup.add(frame);

    const screenGeo = this.trackGeometry(new THREE.PlaneGeometry(frameW, frameH));
    const screenMat = this.trackMaterial(new THREE.MeshBasicMaterial({ color: 0x1e1c21 }));
    this.boardMesh = new THREE.Mesh(screenGeo, screenMat);
    this.boardMesh.position.set(0, 2.38, zPos + 0.13);
    this.boardGroup.add(this.boardMesh);
  }

  private updateTaskBoard(snapshot: OfficeSnapshot): void {
    if (this.boardMesh === null) {
      return;
    }
    const mat = this.boardMesh.material;
    if (!(mat instanceof THREE.MeshBasicMaterial)) {
      return;
    }
    this.boardTexture?.dispose();
    const texture = createTaskBoardTexture(snapshot);
    this.boardTexture = texture;
    mat.map = texture;
    mat.color.setHex(0xffffff);
    mat.needsUpdate = true;
  }

  private rebuildAgents(agents: readonly OfficeAgentState[]): void {
    while (this.agentGroup.children.length > 0) {
      const child = this.agentGroup.children[0];
      if (child !== undefined) {
        this.agentGroup.remove(child);
      }
    }
    this.pickables.length = 0;
    this.animatedAgents.length = 0;
    this.disposeAgentResources();

    const roomOccupancy = new Map<string, number>();

    agents.forEach((agent, index) => {
      const room = ROOM_BY_ID.get(agent.room) ?? ROOMS[0];
      if (room === undefined) {
        return;
      }
      const slot = roomOccupancy.get(room.id) ?? 0;
      roomOccupancy.set(room.id, slot + 1);
      const seat = room.seats[slot % room.seats.length] ?? [room.centerX, room.centerZ];

      const group = new THREE.Group();
      const offsetX = slot >= room.seats.length ? (slot - room.seats.length + 1) * 0.65 : 0;
      group.position.set(seat[0] + offsetX, 0.08, seat[1]);
      group.userData['agentId'] = agent.id;

      const colorHex = ROLE_COLORS[agent.role];
      const bodyMat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 }),
      );
      const headMat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({ color: PALETTE.ivory, roughness: 0.68 }),
      );

      // Selection ring on the floor
      const ringGeo = this.trackAgentGeometry(new THREE.RingGeometry(0.46, 0.62, 20));
      const ringMat = this.trackAgentMaterial(
        new THREE.MeshBasicMaterial({ color: PALETTE.gold, side: THREE.DoubleSide }),
      );
      const selectionRing = new THREE.Mesh(ringGeo, ringMat);
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.03;
      selectionRing.visible = agent.id === this.selectedAgentId;
      group.add(selectionRing);

      // Body (distinct silhouette per role)
      const bodyGeo =
        agent.role === 'designer' || agent.role === 'hr'
          ? this.trackAgentGeometry(new THREE.ConeGeometry(0.36, 0.96, 8))
          : this.trackAgentGeometry(new THREE.CylinderGeometry(0.24, 0.34, 0.96, 8));
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.48;
      body.userData['agentId'] = agent.id;
      group.add(body);
      this.pickables.push(body);

      // Head
      const headGeo = this.trackAgentGeometry(new THREE.SphereGeometry(0.26, 10, 8));
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 1.18;
      head.userData['agentId'] = agent.id;
      group.add(head);
      this.pickables.push(head);

      // Role-specific accessory
      if (agent.role === 'ceo' || agent.role === 'manager') {
        const badgeGeo = this.trackAgentGeometry(new THREE.BoxGeometry(0.18, 0.18, 0.08));
        const badge = new THREE.Mesh(badgeGeo, this.matGold);
        badge.position.set(0, 0.68, 0.28);
        group.add(badge);
      } else if (agent.role === 'designer') {
        const beretGeo = this.trackAgentGeometry(new THREE.CylinderGeometry(0.28, 0.22, 0.1, 8));
        const beret = new THREE.Mesh(beretGeo, bodyMat);
        beret.position.y = 1.42;
        group.add(beret);
      } else if (agent.role === 'dev') {
        const visorGeo = this.trackAgentGeometry(new THREE.BoxGeometry(0.38, 0.09, 0.12));
        const visor = new THREE.Mesh(visorGeo, this.matGold);
        visor.position.set(0, 1.21, 0.22);
        group.add(visor);
      }

      // Floating nameplate sprite
      const tagTex = this.trackAgentTexture(createNameTagTexture(agent.id, colorHex));
      const tagMat = this.trackAgentMaterial(
        new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false }),
      );
      const tag = new THREE.Sprite(tagMat);
      tag.scale.set(1.9, 0.43, 1);
      tag.position.y = 1.82;
      tag.userData['agentId'] = agent.id;
      group.add(tag);
      this.pickables.push(tag);

      // Status indicator floating above the nameplate
      const indicator = this.buildStatusIndicator(agent);
      if (indicator !== null) {
        indicator.position.y = 2.38;
        group.add(indicator);
      }

      this.agentGroup.add(group);
      this.animatedAgents.push({
        id: agent.id,
        group,
        baseY: 0.08,
        phase: index * 1.1,
        indicator,
        selectionRing,
      });
    });
  }

  private buildStatusIndicator(agent: OfficeAgentState): THREE.Object3D | null {
    if (agent.lastAction === 'blocked') {
      const geo = this.trackAgentGeometry(new THREE.OctahedronGeometry(0.26, 0));
      const mat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({
          color: PALETTE.blocked,
          emissive: PALETTE.blocked,
          emissiveIntensity: 0.65,
          roughness: 0.3,
        }),
      );
      return new THREE.Mesh(geo, mat);
    }

    if (agent.lastAction === 'progress') {
      const geo = this.trackAgentGeometry(new THREE.BoxGeometry(0.38, 0.24, 0.14));
      return new THREE.Mesh(geo, this.matIvory);
    }

    if (agent.lastAction === 'done') {
      if (agent.lastStatus === 'verified') {
        const geo = this.trackAgentGeometry(new THREE.OctahedronGeometry(0.24, 0));
        return new THREE.Mesh(geo, this.matGold);
      }
      const geo = this.trackAgentGeometry(new THREE.TorusGeometry(0.2, 0.055, 6, 12));
      const mat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({ color: PALETTE.amber, emissive: PALETTE.amber, emissiveIntensity: 0.4 }),
      );
      return new THREE.Mesh(geo, mat);
    }

    if (agent.lastAction === 'review') {
      const geo = this.trackAgentGeometry(new THREE.OctahedronGeometry(0.2, 0));
      const mat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({ color: PALETTE.review, emissive: PALETTE.review, emissiveIntensity: 0.35 }),
      );
      return new THREE.Mesh(geo, mat);
    }

    if (agent.lastAction === 'hire') {
      const geo = this.trackAgentGeometry(new THREE.TorusGeometry(0.22, 0.05, 6, 14));
      const mat = this.trackAgentMaterial(
        new THREE.MeshStandardMaterial({
          color: agent.lastStatus === 'verified' ? PALETTE.gold : PALETTE.amber,
          emissive: agent.lastStatus === 'verified' ? PALETTE.gold : PALETTE.amber,
          emissiveIntensity: 0.4,
        }),
      );
      return new THREE.Mesh(geo, mat);
    }

    return null;
  }

  private bindEvents(dom: HTMLCanvasElement): void {
    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed || this.renderer === null) {
        return;
      }
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 480);
      this.baseFrustumSize = this.computeBaseFrustum(w, h);
      this.renderer.setSize(w, h);
      this.updateProjection();
    });
    this.resizeObserver.observe(this.container);

    dom.addEventListener('pointerdown', (event) => {
      dom.setPointerCapture(event.pointerId);
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.activePointers.size === 1) {
        this.pointerDownPos = { x: event.clientX, y: event.clientY };
        this.pointerMoved = false;
        this.lastPinchDistance = null;
      } else if (this.activePointers.size === 2) {
        this.pointerMoved = true;
        this.lastPinchDistance = this.computePinchDistance();
      }
    });

    dom.addEventListener('pointermove', (event) => {
      const previous = this.activePointers.get(event.pointerId);
      if (previous === undefined) {
        return;
      }
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (this.activePointers.size === 1) {
        if (this.pointerDownPos !== null) {
          const totalDist = Math.hypot(
            event.clientX - this.pointerDownPos.x,
            event.clientY - this.pointerDownPos.y,
          );
          if (totalDist > 7) {
            this.pointerMoved = true;
          }
        }
        if (this.pointerMoved) {
          this.panByPixels(dx, dy);
        }
      } else if (this.activePointers.size === 2) {
        const dist = this.computePinchDistance();
        if (this.lastPinchDistance !== null && this.lastPinchDistance > 0 && dist !== null) {
          const factor = dist / this.lastPinchDistance;
          this.zoomLevel = Math.min(2.4, Math.max(0.65, this.zoomLevel * factor));
          this.updateProjection();
        }
        this.lastPinchDistance = dist;
      }
    });

    const handlePointerUp = (event: PointerEvent): void => {
      this.activePointers.delete(event.pointerId);
      if (this.activePointers.size < 2) {
        this.lastPinchDistance = null;
      }
      if (this.activePointers.size === 0 && !this.pointerMoved && this.pointerDownPos !== null) {
        this.pickAt(event.clientX, event.clientY);
      }
      if (this.activePointers.size === 0) {
        this.pointerDownPos = null;
      }
    };

    dom.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('pointercancel', handlePointerUp);

    dom.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const scale = event.deltaY > 0 ? 0.92 : 1.08;
        this.zoomLevel = Math.min(2.4, Math.max(0.65, this.zoomLevel * scale));
        this.updateProjection();
      },
      { passive: false },
    );

    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private readonly handleReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion = event.matches;
    if (this.prefersReducedMotion) {
      this.resetAnimatedAgentPoses();
    }
    this.syncLoopState();
    this.renderFrame();
  };

  private readonly handleVisibilityChange = (): void => {
    this.syncLoopState();
    if (!document.hidden) {
      this.renderFrame();
    }
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.stopLoop();
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.renderFrame();
    this.syncLoopState();
  };

  private resetAnimatedAgentPoses(): void {
    for (const agent of this.animatedAgents) {
      agent.group.position.y = agent.baseY;
      if (agent.indicator !== null) {
        agent.indicator.rotation.y = 0;
        agent.indicator.scale.setScalar(1);
      }
    }
  }

  private computePinchDistance(): number | null {
    const pts = [...this.activePointers.values()];
    if (pts.length < 2) {
      return null;
    }
    const p0 = pts[0];
    const p1 = pts[1];
    if (p0 === undefined || p1 === undefined) {
      return null;
    }
    return Math.hypot(p1.x - p0.x, p1.y - p0.y);
  }

  private panByPixels(dx: number, dy: number): void {
    const height = Math.max(this.container.clientHeight, 1);
    const frustumHeight = this.baseFrustumSize / this.zoomLevel;
    const unitsPerPixel = frustumHeight / height;

    const right = new THREE.Vector3();
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const groundForward = new THREE.Vector3(forward.x, 0, forward.z).normalize();

    this.target.addScaledVector(right, -dx * unitsPerPixel);
    this.target.addScaledVector(groundForward, dy * unitsPerPixel * 1.45);

    this.target.x = THREE.MathUtils.clamp(this.target.x, -9, 9);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -10, 10);
    this.updateCameraTransform();
  }

  private pickAt(clientX: number, clientY: number): void {
    if (this.renderer === null) {
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    const hit = hits[0];
    if (hit !== undefined) {
      const agentId: unknown = hit.object.userData['agentId'];
      if (typeof agentId === 'string') {
        this.onSelectAgent(agentId);
      }
    }
  }

  private shouldAnimate(): boolean {
    return (
      !this.disposed &&
      this.webglAvailable &&
      this.renderer !== null &&
      !this.contextLost &&
      !this.prefersReducedMotion &&
      !document.hidden &&
      this.animatedAgents.length > 0
    );
  }

  private syncLoopState(): void {
    if (this.shouldAnimate()) {
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(this.tick);
      }
    } else {
      this.stopLoop();
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly tick = (): void => {
    this.rafId = null;
    if (!this.shouldAnimate()) {
      return;
    }

    const elapsed = (performance.now() - this.clockStart) / 1000;
    for (const agent of this.animatedAgents) {
      agent.group.position.y = agent.baseY + Math.sin(elapsed * 2.1 + agent.phase) * 0.035;
      if (agent.indicator !== null) {
        agent.indicator.rotation.y = elapsed * 1.6 + agent.phase;
        const pulse = 1 + Math.sin(elapsed * 3.5 + agent.phase) * 0.08;
        agent.indicator.scale.setScalar(pulse);
      }
    }

    this.renderFrame();
    if (this.shouldAnimate()) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private renderFrame(): void {
    if (this.renderer === null || this.disposed || this.contextLost) {
      return;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
