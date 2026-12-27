import { serve } from '../measure/serve';
import { play } from './match';

export const main = (): void => serve(play);
