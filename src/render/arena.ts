/** The place where every match happens: hall, field, light, and what is painted on their surfaces. */
import {
  Scene,
  type InstancedMesh,
  type Mesh,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { LevelSettings } from './quality';
import { Baker } from './shade/baker';
import { BEADS, CLOTH, FLOOR_SHADE, GRAIN, MAT, PARQUET, TREAD } from './shade/recipes';
import { buildBumper } from './world/bumper';
import { buildContainers } from './world/containers';
import { buildGround } from './world/ground';
import { buildHall, type Hall } from './world/hall';
import { buildPerimeter, type Perimeter } from './world/perimeter';
import { buildSun } from './world/sun';
import { BEAMS } from './world/windows';

export class Arena {
  readonly scene = new Scene();
  readonly containers: InstancedMesh;
  /** Baked light on the ground, and the grain of the foam. */
  readonly floorShade: Texture;
  readonly beads: Texture;
  private readonly baker: Baker;
  private readonly hall: Hall;
  private readonly perimeter: Perimeter;
  private readonly sun = buildSun();
  private readonly still: readonly Mesh[];
  private environment: WebGLRenderTarget;

  constructor(private readonly renderer: WebGLRenderer) {
    const baker = (this.baker = new Baker(renderer));
    const floorShade = (this.floorShade = baker.add(FLOOR_SHADE));
    const grain = baker.add(GRAIN);
    this.beads = baker.add(BEADS);
    this.perimeter = buildPerimeter();
    this.hall = buildHall({ parquet: baker.add(PARQUET), floorShade, beams: baker.add(BEAMS) });
    this.containers = buildContainers();
    this.still = [
      ...buildGround({ mat: baker.add(MAT), grain, cloth: baker.add(CLOTH), floorShade }),
      buildBumper(baker.add(TREAD), floorShade),
      this.containers,
      this.perimeter.frame,
      this.perimeter.sheets,
      ...this.hall.meshes,
    ];
    this.scene.add(...this.still, this.sun.light, this.sun.target);
    for (const mesh of this.still) {
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
    }
    baker.draw();
    this.environment = this.capture();
  }

  /** Something has moved: the next picture draws the shadows anew. All others share them. */
  moveShadows(): void {
    this.sun.light.shadow.needsUpdate = true;
  }

  setDetail({ shadowMap, anisotropy }: LevelSettings): void {
    const { shadow } = this.sun.light;
    if (shadow.mapSize.x !== shadowMap) {
      shadow.mapSize.set(shadowMap, shadowMap);
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
    this.baker.setAnisotropy(anisotropy);
  }

  /** The graphics card forgot everything that was drawn on it, not what was sent to it. */
  restore(): void {
    this.baker.draw();
    this.environment = this.capture();
    this.moveShadows();
  }

  dispose(): void {
    for (const mesh of this.still) {
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) material.dispose();
      if ('isInstancedMesh' in mesh) (mesh as unknown as { dispose(): void }).dispose();
    }
    this.baker.dispose();
    this.environment.dispose();
    this.sun.light.dispose();
  }

  /** What shiny things reflect: the hall itself. */
  private capture(): WebGLRenderTarget {
    const environment = this.hall.capture(this.renderer);
    this.scene.environment = environment.texture;
    this.scene.environmentIntensity = 1;
    this.perimeter.setEnvironment(environment.texture);
    return environment;
  }
}
