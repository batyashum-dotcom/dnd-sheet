import type { Character, Size } from '../model/schema';

const SIZE_MULTIPLIER: Record<Size, number> = {
  tiny: 0.5, small: 1, medium: 1, large: 2, huge: 4, gargantuan: 8,
};

export interface Encumbrance {
  /** Общий вес снаряжения (без хранящихся отдельно), фунты. */
  carried: number;
  /** Грузоподъёмность: Сил × 15 × множитель размера. */
  capacity: number;
  /** Толкать, тянуть, поднимать: удвоенная грузоподъёмность. */
  pushDragLift: number;
  /** Вариантная загруженность (2014): 'none' | 'encumbered' (−10 фт) | 'heavily' (−20 фт и помеха). */
  variant: 'none' | 'encumbered' | 'heavily' | null;
  overCapacity: boolean;
  speedPenalty: number;
}

export function coinsWeight(c: Character): number {
  const { cp, sp, ep, gp, pp } = c.currency;
  return (cp + sp + ep + gp + pp) / 50;
}

export function encumbrance(c: Character, strScore: number): Encumbrance {
  const items = c.inventory
    .filter((i) => i.location !== 'stored')
    .reduce((s, i) => s + i.weight * i.quantity, 0);
  const carried = Math.round((items + (c.settings.coinWeight ? coinsWeight(c) : 0)) * 100) / 100;
  const mult = SIZE_MULTIPLIER[c.info.size];
  const capacity = strScore * 15 * mult;

  let variant: Encumbrance['variant'] = null;
  let speedPenalty = 0;
  if (c.settings.variantEncumbrance) {
    if (carried > strScore * 10 * mult) {
      variant = 'heavily';
      speedPenalty = 20;
    } else if (carried > strScore * 5 * mult) {
      variant = 'encumbered';
      speedPenalty = 10;
    } else variant = 'none';
  }
  return { carried, capacity, pushDragLift: capacity * 2, variant, overCapacity: carried > capacity, speedPenalty };
}
