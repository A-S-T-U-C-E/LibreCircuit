/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Résolution broches AVR selon la variante de carte (Uno / Nano / Mega).
 */
import {
    isMegaBuiltinLedPin,
    resolveMegaAvrPin,
} from "./avr-mega-pins.js";
import {
    isUnoBuiltinLedPin,
    resolveUnoAvrPin,
    type AvrPinRef,
} from "./avr-uno-pins.js";

/** Variante Arduino AVR pédagogique (MCU réel peut différer). */
export type AvrBoardVariant = "uno" | "nano" | "mega";

/**
 * Déduit la variante depuis un type de pièce / classe Wokwi.
 */
export function avrBoardVariantFromPartType(type: string | undefined): AvrBoardVariant {
    const t = (type ?? "").toLowerCase();
    if (t.includes("mega")) return "mega";
    if (t.includes("nano") && !t.includes("rp2040") && !t.includes("pico")) return "nano";
    return "uno";
}

/**
 * Résout une broche silk → port+bit selon la variante.
 */
export function resolveAvrBoardPin(
    pinKey: string,
    variant: AvrBoardVariant = "uno",
): AvrPinRef | undefined {
    if (variant === "mega") return resolveMegaAvrPin(pinKey);
    return resolveUnoAvrPin(pinKey);
}

/** LED intégrée (D13) selon variante. */
export function isAvrBuiltinLedPin(
    pinKey: string,
    variant: AvrBoardVariant = "uno",
): boolean {
    if (variant === "mega") return isMegaBuiltinLedPin(pinKey);
    return isUnoBuiltinLedPin(pinKey);
}
