/** The robots that have a look of their own. A new one is drawn as plain shapes until it has one. */
import { ROBOTS } from '../../robots';
import { robotBuilder } from '../robots';
import { buildPlain } from '../robots/plain';

export const DRAWN = ROBOTS.filter(({ id }) => robotBuilder(id) !== buildPlain);
