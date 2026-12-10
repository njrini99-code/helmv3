import 'server-only';
/**
 * The switch the old engine reads (insights rebuild, stage 2).
 *
 * - `v2WriterStopped()`: the hidden v2 writer (rows stamped `engine_version='v2'`, which no screen shows) stops, for
 *   every team. Its own flag, `coachhelm_v2_writer_stop_v1`, off everywhere: off is today's behaviour. Turning it on
 *   is the owner's call.
 */
import { isFlagEnabled } from '@/lib/flags/is-enabled';

export const V2_WRITER_STOP_FLAG = 'coachhelm_v2_writer_stop_v1';

export function v2WriterStopped(flagOn: () => boolean = () => isFlagEnabled(V2_WRITER_STOP_FLAG)): boolean {
  try {
    return flagOn();
  } catch {
    return false;
  }
}
