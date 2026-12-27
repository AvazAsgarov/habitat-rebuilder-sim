/** `npm test -- --shard=1/3` plays one of three equal groups. See `share.ts`. */
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { groupOf, slowestFirst } from './share.ts';
import times from './times.json' with { type: 'json' };

export class EqualGroups extends BaseSequencer {
  private readonly nameOf = ({ moduleId }: TestSpecification): string =>
    relative(this.ctx.config.root, moduleId).replaceAll('\\', '/');

  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    return groupOf(files, this.nameOf, times.units, { current: index, total: count });
  }

  /** At home Vitest remembers how long each file took. A machine of GitHub is always a new one. */
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return this.ctx.config.shard
      ? slowestFirst(files, this.nameOf, times.units)
      : super.sort(files);
  }
}
