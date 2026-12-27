/** The place where every match happens: hall, field, light, and what is painted on their surfaces. */
import {
  Scene,
  type InstancedMesh,
  type Mesh,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { breathe } from './breathe';
import type { LevelSettings } from './quality';
import { Baker } from './shade/baker';
import { BEADS, CLOTH, FLOOR_SHADE, GRAIN, MAT, PARQUET, TREAD } from './shade/recipes';
import type { Steps } from './steps';
import { buildBumper } from './world/bumper';
import { buildContainers } from './world/containers';
import { buildGround } from './world/ground';
import { buildHall, type Hall } from './world/hall';
import { buildPerimeter, type Perimeter } from './world/perimeter';
import { buildSun } from './world/sun';
import { BEAMS } from './world/windows';

export class Arena {
  readonly scene = new Scene();
  private readonly sun = buildSun();
  private readonly still: readonly Mesh[];
  private environment: WebGLRenderTarget | null = null;

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly baker: Baker,
    /** Baked light on the ground, and the grain of the foam. */
    readonly floorShade: Texture,
    readonly beads: Texture,
    private readonly perimeter: Perimeter,
    private readonly hall: Hall,
    readonly containers: InstancedMesh,
    ground: readonly Mesh[],
  ) {
    this.still = [...ground, containers, perimeter.frame, perimeter.sheets, ...hall.meshes];
    this.scene.add(...this.still, this.sun.light, this.sun.target);
    for (const mesh of this.still) {
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
    }
  }

  static *build(renderer: WebGLRenderer): Steps<Arena> {
    const baker = new Baker(renderer);
    const floorShade = baker.add(FLOOR_SHADE);
    const grain = baker.add(GRAIN);
    const beads = baker.add(BEADS);
    const perimeter = yield* buildPerimeter();
    yield;
    const hall = yield* buildHall({
      parquet: baker.add(PARQUET),
      floorShade,
      beams: baker.add(BEAMS),
    });
    yield;
    const containers = buildContainers();
    yield;
    const ground = [
      ...buildGround({ mat: baker.add(MAT), grain, cloth: baker.add(CLOTH), floorShade }),
      yield* buildBumper(baker.add(TREAD), floorShade),
    ];
    yield;
    return new Arena(renderer, baker, floorShade, beads, perimeter, hall, containers, ground);
  }

  /** Draws what lives only on the graphics card, in portions; again when the card has lost it. */
  async paint(): Promise<void> {
    await this.baker.draw();
    await breathe();
    this.environment = await this.capture();
    this.moveShadows();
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

  dispose(): void {
    for (const mesh of this.still) {
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) material.dispose();
      if ('isInstancedMesh' in mesh) (mesh as unknown as { dispose(): void }).dispose();
    }
    this.baker.dispose();
    this.environment?.dispose();
    this.sun.light.dispose();
  }

  /** What shiny things reflect: the hall itself. */
  private async capture(): Promise<WebGLRenderTarget> {
    const environment = await this.hall.capture(this.renderer);
    this.scene.environment = environment.texture;
    this.scene.environmentIntensity = 1;
    this.perimeter.setEnvironment(environment.texture);
    return environment;
  }
}
