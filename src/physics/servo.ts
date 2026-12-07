/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Physique servo pédagogique (alimentation / angle).
 */

export type ServoPhysicsInput = {
    /** Angle commandé (0…180), `undefined` si pas de PWM valide. */
    commandedDeg?: number;
    /** Présence d’une alimentation sur le net V+/VCC du servo. */
    powered: boolean;
    /** Tension d’alim estimée (V), défaut 5. */
    vSupply?: number;
    /** Seuil sous lequel le servo ne démarre pas (V), défaut 4.5. */
    vMin?: number;
};

export type ServoPhysicsResult = {
    /** Angle affiché (reste à la dernière position si non alimenté). */
    angleDeg: number;
    stalled: boolean;
    faultCode?: "servo-no-power" | "servo-undervoltage";
    faultMessage?: string;
};

/**
 * Si non alimenté / sous-tension : le bras ne suit pas la consigne (Kablix-like).
 * @param lastAngleDeg - Dernier angle affiché (persistance visuelle).
 */
export function evaluateServo(
    input: ServoPhysicsInput,
    lastAngleDeg = 90,
): ServoPhysicsResult {
    const vMin = input.vMin ?? 4.5;
    const v = input.vSupply ?? (input.powered ? 5 : 0);

    if (!input.powered || v <= 0) {
        return {
            angleDeg: lastAngleDeg,
            stalled: true,
            faultCode: "servo-no-power",
            faultMessage: "Servo sans alimentation : il ne bouge pas.",
        };
    }
    if (v < vMin) {
        return {
            angleDeg: lastAngleDeg,
            stalled: true,
            faultCode: "servo-undervoltage",
            faultMessage: `Servo sous-alimenté (~${v.toFixed(1)} V) : démarrage impossible.`,
        };
    }
    const angle = input.commandedDeg ?? lastAngleDeg;
    return {
        angleDeg: Math.min(180, Math.max(0, angle)),
        stalled: false,
    };
}
