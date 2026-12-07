/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Simulateur moteur pas-à-pas bipolaire (bobines A+/A-/B+/B-).
 */

export type StepperOptions = {
    /** Degrés par pas plein (NEMA 1.8° → 1.8). */
    stepDeg?: number;
};

/**
 * Suit la séquence de phases des 4 bobines et accumule l’angle.
 */
export class StepperSimulator {
    angle = 0;
    private readonly stepDeg: number;
    private lastPhase: number | null = null;

    constructor(options: StepperOptions = {}) {
        this.stepDeg = options.stepDeg ?? 1.8;
    }

    /**
     * Met à jour l’angle selon l’état des bobines.
     * @returns Angle courant (degrés, non borné).
     */
    update(aPlus: boolean, aMinus: boolean, bPlus: boolean, bMinus: boolean): number {
        const a = (aPlus ? 1 : 0) - (aMinus ? 1 : 0);
        const b = (bPlus ? 1 : 0) - (bMinus ? 1 : 0);
        if (a === 0 && b === 0) return this.angle;

        // 4 phases : 0=A+, 1=B+, 2=A-, 3=B-
        let phase: number;
        if (a > 0 && b === 0) phase = 0;
        else if (a === 0 && b > 0) phase = 1;
        else if (a < 0 && b === 0) phase = 2;
        else if (a === 0 && b < 0) phase = 3;
        else if (a > 0 && b > 0) phase = 0; // demi-pas → phase A
        else if (a < 0 && b > 0) phase = 1;
        else if (a < 0 && b < 0) phase = 2;
        else phase = 3;

        if (this.lastPhase !== null && phase !== this.lastPhase) {
            const diff = (phase - this.lastPhase + 4) % 4;
            if (diff === 1) this.angle += this.stepDeg;
            else if (diff === 3) this.angle -= this.stepDeg;
            else if (diff === 2) this.angle += this.stepDeg * 2;
        }
        this.lastPhase = phase;
        return this.angle;
    }

    reset(): void {
        this.angle = 0;
        this.lastPhase = null;
    }
}
