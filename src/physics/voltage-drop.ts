/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Chute de tension pédagogique sur un net (I·R).
 */

export type VoltageDropInput = {
    /** Tension source (V), défaut 5. */
    vSource?: number;
    /** Résistance série du chemin (Ω). */
    seriesOhms: number;
    /** Courant de charge (mA). */
    loadMa: number;
    /** Seuil sous lequel on signale une sous-tension (V), défaut 4.5. */
    vMin?: number;
};

export type VoltageDropResult = {
    /** Tension estimée chez la charge (V). */
    vLoad: number;
    /** Chute I·R (V). */
    dropV: number;
    undervoltage: boolean;
    faultCode?: "net-undervoltage";
    faultMessage?: string;
};

/**
 * Vload = Vsource − (I × R). Modèle linéaire pédagogique.
 */
export function evaluateVoltageDrop(input: VoltageDropInput): VoltageDropResult {
    const vSource = input.vSource ?? 5;
    const vMin = input.vMin ?? 4.5;
    const r = Math.max(0, input.seriesOhms);
    const iA = Math.max(0, input.loadMa) / 1000;
    const dropV = iA * r;
    const vLoad = Math.max(0, vSource - dropV);
    if (vLoad < vMin) {
        return {
            vLoad,
            dropV,
            undervoltage: true,
            faultCode: "net-undervoltage",
            faultMessage: `Sous-tension sur le net (~${vLoad.toFixed(2)} V, chute ${dropV.toFixed(2)} V).`,
        };
    }
    return { vLoad, dropV, undervoltage: false };
}
