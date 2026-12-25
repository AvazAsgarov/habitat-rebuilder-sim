/** Tells where the places of the field are in the picture, in CSS pixels. */
import { Vector3, type PerspectiveCamera } from 'three';
import type { Vec3 } from '../../shared/math';
import type { Edges } from '../types';
import type { Box, Room } from './layout';

/** The boards of the match display cover this much at the top and, with the keys, at the bottom. */
const BOARDS = { share: 0.185, most: 96 } as const;
/** A banner hangs this many CSS pixels under the boards. */
const BANNER = 32;
const MARGIN = 8;

export interface Place {
  readonly x: number;
  readonly y: number;
  readonly isSeen: boolean;
}

const point = new Vector3();

export class Screen {
  readonly room: Room;

  constructor(
    private readonly camera: PerspectiveCamera,
    readonly width: number,
    readonly height: number,
    hasBanner: boolean,
  ) {
    const boards = Math.min(BOARDS.most, height * BOARDS.share);
    const top = boards + (hasBanner ? BANNER : 0);
    this.room = { left: MARGIN, right: width - MARGIN, top, bottom: height - boards };
  }

  /** What plates leave free of the room, and the card if it stands in there. */
  without({ top, bottom, left, right, card }: Edges): { room: Room; card: Box[] } {
    const { width, height, room } = this;
    const floor = (1 - bottom) * height;
    return {
      room: {
        left: Math.max(room.left, left * width + MARGIN),
        right: Math.min(room.right, (1 - right) * width - MARGIN),
        top: Math.max(room.top, top * height + MARGIN),
        bottom: Math.min(room.bottom, floor - MARGIN),
      },
      card: card
        ? [
            {
              x: left * width + (card.width * width) / 2,
              y: floor - (card.height * height) / 2,
              halfWidth: (card.width * width) / 2 + MARGIN,
              halfHeight: (card.height * height) / 2 + MARGIN,
            },
          ]
        : [],
    };
  }

  find(at: Vec3): Place {
    const { camera, width, height } = this;
    point.set(...at).applyMatrix4(camera.matrixWorldInverse);
    const isAhead = point.z < -camera.near;
    if (isAhead) point.applyMatrix4(camera.projectionMatrix);
    // Behind the camera: far out in the same direction, so that it ends at the edge.
    else point.multiplyScalar(1e3 / Math.max(1e-6, Math.hypot(point.x, point.y)));
    const isSeen = isAhead && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1;
    return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, isSeen };
  }

  /** How long this many metres look at a place of the field. */
  pixels(metres: number, at: Vec3): number {
    const far = Math.max(this.camera.near, this.distanceTo(at));
    return (metres * this.camera.projectionMatrix.elements[5]! * this.height) / 2 / far;
  }

  distanceTo(at: Vec3): number {
    return this.camera.position.distanceTo(point.set(...at));
  }
}
