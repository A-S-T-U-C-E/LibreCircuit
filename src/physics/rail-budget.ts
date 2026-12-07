/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Budget courant rail pédagogique (surcharge / chute de tension).
 */

export type RailBudgetInput = {
    /** Courant total estimé des charges (mA). */
    loadMa: number;
    /** Capacité du rail / USB / alim (mA), défaut 500 (USB). */
    capacityMa?: number;
    /** Tension nominale (V), défaut 5. */
    vNominal?: number;
    /** Résistance série équivalente de l’alim (Ω), défaut 0.5. */
    rSourceOhms?: number;
    /** Court-circuit détecté sur le rail. */
    shorted?: boolean;
};

export type RailBudgetResult = {
    /** Tension estimée sous charge (V). */
    vRail: number;
    /** Courant de charge (mA), éventuellement saturé. */
    loadMa: number;
    overloaded: boolean;
    undervoltage: boolean;
    faultCode?: "rail-overload" | "rail-undervoltage" | "rail-short";
    faultMessage?: string;
};

/**
 * Estime Vrail ≈ Vnom − I·Rsource et signale surcharge / sous-tension.
 * Modèle pédagogique (pas SPICE).
 */
export function evaluateRailBudget(input: RailBudgetInput): RailBudgetResult {
    const capacityMa = input.capacityMa ?? 500;
    const vNominal = input.vNominal ?? 5;
    const rSource = input.rSourceOhms ?? 0.5;

    if (input.shorted) {
        return {
            vRail: 0,
            loadMa: capacityMa * 4,
            overloaded: true,
            undervoltage: true,
            faultCode: "rail-short",
            faultMessage: "Rail en court-circuit : tension effondrée.",
        };
    }

    const loadMa = Math.max(0, input.loadMa);
    const overloaded = loadMa > capacityMa;
    const iA = (overloaded ? capacityMa : loadMa) / 1000;
    const vRail = Math.max(0, vNominal - iA * rSource);
    const undervoltage = vRail < vNominal * 0.9;

    if (overloaded) {
        return {
            vRail,
            loadMa,
            overloaded: true,
            undervoltage,
            faultCode: "rail-overload",
            faultMessage: `Rail surchargé (~${Math.round(loadMa)} mA > ${capacityMa} mA).`,
        };
    }
    if (undervoltage) {
        return {
            vRail,
            loadMa,
            overloaded: false,
            undervoltage: true,
            faultCode: "rail-undervoltage",
            faultMessage: `Sous-tension rail (~${vRail.toFixed(2)} V).`,
        };
    }
    return { vRail, loadMa, overloaded: false, undervoltage: false };
}

/** Charges typiques pédagogiques (mA). */
export const TYPICAL_LOAD_MA = {
    led: 20,
    servoIdle: 10,
    servoStall: 500,
    neoPixel: 20,
    lcdBacklight: 30,
    mcuIdle: 15,
} as const;
