export interface UpgradeDef {
  id: string;
  displayName: string;
  description: string;
  cost: { ore: number };
  researchTime: number;  // ticks
  effect: {
    type: 'turretRange' | 'unitHp' | 'workerCapacity';
    value: number; // additive bonus
  };
}

export const UPGRADE_DEFS: Record<string, UpgradeDef> = {
  turretRange: {
    id: 'turretRange',
    displayName: 'Long Bows',
    description: 'Tower range +2',
    cost: { ore: 300 },
    researchTime: 200,
    effect: { type: 'turretRange', value: 2 },
  },
  unitHp: {
    id: 'unitHp',
    displayName: 'Iron Armor',
    description: 'Military HP +30',
    cost: { ore: 250 },
    researchTime: 160,
    effect: { type: 'unitHp', value: 30 },
  },
  workerCapacity: {
    id: 'workerCapacity',
    displayName: 'Wheelbarrows',
    description: 'Peasant carry +10',
    cost: { ore: 200 },
    researchTime: 140,
    effect: { type: 'workerCapacity', value: 10 },
  },
};
