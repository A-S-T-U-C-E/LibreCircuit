/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Fusible pédagogique (calibre vs courant de défaut estimé).
 */

export type FusePhysicsInput = {
    /** Défaut présent (court-circuit détecté). */
    shorted: boolean;
    /** Courant de défaut estimé (mA). */
    currentMa?: number;
    /** Calibre du fusible (mA), défaut 500. */
    ratingMa?: number;
};

export type FusePhysicsResult = {
    blown: boolean;
    faultCode?: "fuse-blown";
    faultMessage?: string;
    /** Courant utilisé pour le test (mA). */
    currentMa: number;
};

/** Courants typiques pédagogiques selon le type de défaut. */
export function estimateShortCurrentMa(kind: "gpio" | "rail"): number {
    return kind === "rail" ? 2000 : 500;
}

/**
 * Si court-circuit et I > calibre → fusible grillé.
 */
export function evaluateFuse(input: FusePhysicsInput): FusePhysicsResult {
    if (!input.shorted) {
        return { blown: false, currentMa: 0 };
    }
    const currentMa = input.currentMa ?? 500;
    const ratingMa = input.ratingMa ?? 500;
    if (currentMa > ratingMa) {
        return {
            blown: true,
            currentMa,
            faultCode: "fuse-blown",
            faultMessage: `Fusible grillé (~${Math.round(currentMa)} mA > ${ratingMa} mA).`,
        };
    }
    return { blown: false, currentMa };
}
