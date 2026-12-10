/**
 * The insight-angle generators as one tier-1 batch.
 *
 * The orchestrator calls {@link insightAngleGenerators} at ONE call site. The
 * angle generators share one lazy set of reads made for this call
 * (`createAngleLoaders`), never cached across calls.
 */
import { ApproachMissCompassGenerator } from './approach-miss-compass';
import { ApproachSgGenerator, Par3TeeGenerator } from './approach-sg';
import { BadDayFloorGenerator } from './bad-day-floor';
import { LagLeaveGenerator } from './lag-leave';
import { LieApproachGenerator } from './lie-approach';
import { createAngleLoaders } from './load-angle-data';
import { TeeMissCostGenerator } from './tee-miss-cost';
import { ThreePuttChainGenerator } from './three-putt-chain';
import { UnderReadingGenerator } from './under-reading';

export interface AngleGeneratorEntry {
  name: string;
  fn: () => Promise<unknown>;
}

/** Tier-1 entries for the angle generators. */
export function insightAngleGenerators(playerId: string): AngleGeneratorEntry[] {
  const loaders = createAngleLoaders(playerId);
  return [
    { name: 'v3.angles.lieApproach', fn: () => new LieApproachGenerator(playerId, loaders).run() },
    { name: 'v3.angles.badDayFloor', fn: () => new BadDayFloorGenerator(playerId, loaders).run() },
    { name: 'v3.angles.threePuttChain', fn: () => new ThreePuttChainGenerator(playerId, loaders).run() },
    { name: 'v3.angles.teeMissCost', fn: () => new TeeMissCostGenerator(playerId, loaders).run() },
    { name: 'v3.angles.approachMissCompass', fn: () => new ApproachMissCompassGenerator(playerId, loaders).run() },
    // Slice 5b: counted families (par-3 tee split, SG per approach, lag leave, under-reading).
    { name: 'v3.angles.par3Tee', fn: () => new Par3TeeGenerator(playerId, loaders).run() },
    { name: 'v3.angles.approachSg50to125', fn: () => new ApproachSgGenerator(playerId, loaders, '50_125').run() },
    { name: 'v3.angles.approachSg125to175', fn: () => new ApproachSgGenerator(playerId, loaders, '125_175').run() },
    { name: 'v3.angles.approachSg175plus', fn: () => new ApproachSgGenerator(playerId, loaders, '175_plus').run() },
    { name: 'v3.angles.lagLeave', fn: () => new LagLeaveGenerator(playerId, loaders).run() },
    { name: 'v3.angles.underReading', fn: () => new UnderReadingGenerator(playerId, loaders).run() },
  ];
}
