/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Heuristique : une extrémité est-elle sur un net d’alimentation ?
 */
import { findNet, type Netlist } from "../netlist/index.js";

const POWER_PINS = new Set([
    "VCC",
    "5V",
    "3.3V",
    "3V3",
    "VIN",
    "V+",
    "VS",
    "PWR",
    "+",
]);

/**
 * `true` si le net de `(partId, pin)` touche une broche d’alimentation connue
 * (MCU 5V/3.3V, rail, etc.).
 */
export function isPoweredNet(
    netlist: Netlist,
    partId: string,
    pin: string,
): boolean {
    const net = findNet(netlist, { partId, pin });
    if (!net) return false;
    for (const ep of net.endpoints) {
        const p = ep.pin.trim().toUpperCase();
        if (POWER_PINS.has(p)) return true;
        if (p.startsWith("VCC") || p.startsWith("5V") || p.startsWith("3.3")) return true;
    }
    return false;
}
