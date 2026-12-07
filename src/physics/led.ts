/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Physique LED simplifiée (luminosité ∝ courant, brûlage sans R).
 */

export type LedPhysicsInput = {
    /** Broche anode pilotée haut (cathode à la masse). */
    anodeHigh: boolean;
    /**
     * Résistance série (Ω). `undefined` / `0` = absente → brûlage si allumée.
     */
    seriesOhms?: number;
    /** Alimentation (V), défaut 5. */
    vSupply?: number;
    /** Tension directe LED (V), défaut 2.0. */
    vFwd?: number;
    /** Courant max avant brûlage (mA), défaut 30. */
    iMaxMa?: number;
    /** Courant nominal pour brightness=1 (mA), défaut 20. */
    iNomMa?: number;
};

export type LedPhysicsResult = {
    /** Intensité visuelle 0…1 (pour overlay Wokwi `value`). */
    brightness: number;
    /** LED détruite (reste éteinte) — surintensité réelle seulement. */
    burned: boolean;
    /**
     * Surmenage sans R série (allume encore, faute pédagogique non fatale).
     * L’hôte peut afficher un marqueur sans figer la LED à noir.
     */
    stressed?: boolean;
    /** Code faute pédagogique, si applicable. */
    faultCode?: "led-no-resistor" | "led-overcurrent";
    faultMessage?: string;
    /** Courant estimé (mA), 0 si off / brûlé. */
    currentMa: number;
};

/**
 * Évalue luminosité / brûlage d’une LED polarisée correctement.
 * Modèle pédagogique (pas SPICE) : I ≈ (Vsupply − Vf) / R.
 *
 * Sans R série : la LED s’allume encore (sinon le clignotement « disparaît »)
 * mais `stressed` + `led-no-resistor` signalent le danger. Seule une vraie
 * surintensité (R trop faible) grille définitivement (`burned`).
 */
export function evaluateLed(input: LedPhysicsInput): LedPhysicsResult {
    const vSupply = input.vSupply ?? 5;
    const vFwd = input.vFwd ?? 2;
    const iMaxMa = input.iMaxMa ?? 30;
    const iNomMa = input.iNomMa ?? 20;

    if (!input.anodeHigh) {
        return { brightness: 0, burned: false, currentMa: 0 };
    }

    const r = input.seriesOhms;
    if (r === undefined || r <= 0) {
        // Courant « infini » pédagogique : on montre l’allumage + stress, pas le noir permanent.
        return {
            brightness: 1,
            burned: false,
            stressed: true,
            currentMa: iMaxMa * 2,
            faultCode: "led-no-resistor",
            faultMessage:
                "LED sans résistance série : risque de grillage (ajoutez ~220–330 Ω).",
        };
    }

    const iMa = Math.max(0, ((vSupply - vFwd) / r) * 1000);
    if (iMa > iMaxMa) {
        return {
            brightness: 0,
            burned: true,
            currentMa: 0,
            faultCode: "led-overcurrent",
            faultMessage: `LED en surintensité (~${iMa.toFixed(0)} mA) : elle grille.`,
        };
    }

    const brightness = Math.min(1, Math.max(0, iMa / iNomMa));
    return { brightness, burned: false, currentMa: iMa };
}

/**
 * Parse une valeur de résistance (attrs `"220"`, `"220Ω"`, `"1k"`…).
 */
export function parseResistanceOhms(raw: string | number | undefined): number | undefined {
    if (raw === undefined || raw === "") return undefined;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    const s = String(raw).trim().toLowerCase().replace(/\s/g, "").replace("ω", "").replace("ohm", "");
    const m = /^([0-9]*\.?[0-9]+)\s*([kmg])?$/.exec(s);
    if (!m) {
        const n = Number(s);
        return Number.isFinite(n) ? n : undefined;
    }
    const base = Number(m[1]);
    const suf = m[2];
    if (!Number.isFinite(base)) return undefined;
    if (suf === "k") return base * 1e3;
    if (suf === "m") return base * 1e6;
    if (suf === "g") return base * 1e9;
    return base;
}
