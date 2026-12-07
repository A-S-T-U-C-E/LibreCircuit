/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Simulateur HX711 (DT/SCK) — 24 bits signés, MSB d’abord.
 */

/**
 * Cellule de charge HX711.
 * - Au repos : `dtLevel === false` (bas = data prête).
 * - Sur chaque front montant SCK : sort le prochain bit sur DT.
 */
export class Hx711Simulator {
    /** Valeur 24 bits signée (−8 388 608…8 388 607). */
    raw = 0;
    private remaining = 0;
    private shift = 0;
    private lastSck = false;
    private currentBit = false;

    setGrams(grams: number, countsPerGram = 1000): void {
        const v = Math.round(grams * countsPerGram);
        this.raw = Math.max(-0x800000, Math.min(0x7fffff, v));
    }

    /** Niveau logique DT (DOUT). */
    get dtLevel(): boolean {
        if (this.remaining > 0) return this.currentBit;
        return false; // prêt
    }

    /** Front / niveau SCK. */
    onSck(high: boolean): void {
        if (high === this.lastSck) return;
        const rising = high && !this.lastSck;
        this.lastSck = high;
        if (!rising) return;

        if (this.remaining <= 0) {
            this.shift = this.raw & 0xffffff;
            this.remaining = 24;
        }

        this.currentBit = ((this.shift >> 23) & 1) !== 0;
        this.shift = (this.shift << 1) & 0xffffff;
        this.remaining -= 1;
    }
}
