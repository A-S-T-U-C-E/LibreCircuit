/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Familles de MCU supportées par le gestionnaire de simulation.
 */

/** Moteur CPU derrière un slot de carte. */
export type BoardKind = "avr" | "rp2040";

/** Déduit le kind depuis un type de pièce / nom Wokwi. */
export function boardKindFromPartType(type: string | undefined): BoardKind {
    const t = (type ?? "").toLowerCase();
    if (t.includes("pico") || t.includes("rp2040") || t.includes("rp2350")) return "rp2040";
    return "avr";
}
