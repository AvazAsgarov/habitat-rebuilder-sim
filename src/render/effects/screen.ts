/** Tells where the places of the field are in the picture, in CSS pixels. */
import { Vector3, type PerspectiveCamera } from 'three';
import type { Vec3 } from '../../shared/math';
import type { Edges, Size } from '../types';
import type { Box, Room } from './layout';

/** How high a line of text is. */
export interface Line {
  /** Of the height of the picture. */
  readonly share: number;
  /** In CSS pixels: more would only hide the field. */
  readonly most: number;
  /** In rem of the page: whoever needs large text there needs it here, too. */
  readonly least: number;
}

/** The boards of the match display cover this much at the top and, with the keys, at the bottom. */
const BOARDS: Line = { share: 0.185, most: 96, least: 4.75 };
/** A banner hangs so many rem under the boards. */
const BANNER = 2.25;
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
    private readonly rem = 16,
    hasBanner = false,
  ) {
    const boards = this.heightOf(BOARDS);
    const top = boards + (hasBanner ? BANNER * rem : 0);
    this.room = { left: MARGIN, right: width - MARGIN, top, bottom: height - boards };
  }

  heightOf({ share, most, least }: Line): number {
    return Math.max(least * this.rem, Math.min(most, share * this.height));
  }

  /** The part of the picture that plates leave free, and those that stand in its corners. */
  without({ top, bottom, left, right, corners = {} }: Edges): { room: Room; taken: Box[] } {
    const { width, height } = this;
    const [west, east] = [left * width, (1 - right) * width];
    const [north, south] = [top * height, (1 - bottom) * height];
    const box = (size: Size | undefined, isRight: boolean, isLow: boolean): Box[] => {
      if (!size) return [];
      const [halfWidth, halfHeight] = [(size.width * width) / 2, (size.height * height) / 2];
      const x = isRight ? east - halfWidth : west + halfWidth;
      const y = isLow ? south - halfHeight : north + halfHeight;
      return [{ x, y, halfWidth: halfWidth + MARGIN, halfHeight: halfHeight + MARGIN }];
    };
    return {
      room: {
        left: west + MARGIN,
        right: east - MARGIN,
        top: north + MARGIN,
        bottom: south - MARGIN,
      },
      taken: [
        ...box(corners.topLeft, false, false),
        ...box(corners.bottomLeft, false, true),
        ...box(corners.bottomRight, true, true),
      ],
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
