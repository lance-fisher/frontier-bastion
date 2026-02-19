export interface WaveConfig {
  waveNumber: number;
  spawnTick: number;       // tick at which this wave spawns
  units: { defId: string; count: number }[];
}

/**
 * Generate wave configs. Difficulty ramps over time.
 * Waves spawn every ~45 seconds (900 ticks), starting at tick 600 (30s).
 * Final wave at wave 10 (around 7.5 minutes).
 */
export function generateWaves(totalWaves = 10): WaveConfig[] {
  const waves: WaveConfig[] = [];
  const firstWaveTick = 600; // 30 seconds
  const waveInterval = 900;  // 45 seconds

  for (let i = 0; i < totalWaves; i++) {
    const spawnTick = firstWaveTick + i * waveInterval;
    const raiders = 3 + i * 2;
    const heavies = i >= 3 ? Math.floor((i - 2) * 1.5) : 0;
    const archers = i >= 5 ? Math.floor((i - 4) * 1.2) : 0;

    const units: { defId: string; count: number }[] = [
      { defId: 'raider', count: raiders },
    ];
    if (heavies > 0) {
      units.push({ defId: 'heavy', count: heavies });
    }
    if (archers > 0) {
      units.push({ defId: 'enemyArcher', count: archers });
    }

    waves.push({ waveNumber: i + 1, spawnTick, units });
  }
  return waves;
}
