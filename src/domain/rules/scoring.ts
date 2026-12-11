/**
 * Combo / score tracker (pure rules, no rendering).
 * Every kill raises the combo counter and refreshes a timer. If the timer runs
 * out the combo is lost. The multiplier grows with the combo.
 */
export class ComboTracker {
  count = 0;
  timer = 0;
  window = 2.6;
  bestCount = 0;
  score = 0;

  /** x1 for 0-2 kills, x2 for 3-5, x3 for 6-8 ... capped at x10. */
  get multiplier(): number {
    return Math.min(10, 1 + Math.floor(this.count / 3));
  }

  /** Fraction (0..1) of the combo window that is left. */
  get timeLeft01(): number {
    return this.count > 0 ? Math.max(0, this.timer / this.window) : 0;
  }

  /** Registers a kill worth `basePoints`; returns the points actually added. */
  registerKill(basePoints: number, extraWindow = 0): number {
    this.count += 1;
    this.window = 2.6 + extraWindow;
    this.timer = this.window;
    this.bestCount = Math.max(this.bestCount, this.count);
    const gained = Math.round(basePoints * this.multiplier);
    this.score += gained;
    return gained;
  }

  /** Taking damage breaks the combo immediately. */
  reset(): void {
    this.count = 0;
    this.timer = 0;
  }

  /** Advances the timer; returns true when the combo has just expired. */
  update(dt: number): boolean {
    if (this.count === 0) return false;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.reset();
      return true;
    }
    return false;
  }
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

/** Letter grade for a cleared floor, based on speed, combo and damage taken. */
export function gradeFloor(seconds: number, bestCombo: number, damageTaken: number): Grade {
  let points = 0;
  points += seconds < 45 ? 3 : seconds < 75 ? 2 : seconds < 110 ? 1 : 0;
  points += bestCombo >= 25 ? 3 : bestCombo >= 15 ? 2 : bestCombo >= 8 ? 1 : 0;
  points += damageTaken === 0 ? 3 : damageTaken === 1 ? 1 : 0;
  if (points >= 8) return 'S';
  if (points >= 6) return 'A';
  if (points >= 4) return 'B';
  if (points >= 2) return 'C';
  return 'D';
}
