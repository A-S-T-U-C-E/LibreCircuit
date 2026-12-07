/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Heuristique : résistance série sur le net d’une LED.
 */
import { findNet, type Netlist } from "../netlist/index.js";
import { parseResistanceOhms } from "./led.js";

function isResistorType(type: string): boolean {
    const t = type.toLowerCase();
    return t.includes("resistor") || t.includes("résistance") || t === "r";
}

/**
 * Cherche une résistance sur le même net qu’une extrémité LED.
 * @returns Ω si trouvée, sinon `undefined` (pas de R → risque brûlage).
 */
export function findSeriesResistanceOhms(
    netlist: Netlist,
    ledPartId: string,
    ledPin: string,
): number | undefined {
    const net = findNet(netlist, { partId: ledPartId, pin: ledPin });
    if (!net) return undefined;

    const partsById = new Map(netlist.diagram.parts.map((p) => [p.id, p]));
    let found: number | undefined;

    for (const ep of net.endpoints) {
        if (ep.partId === ledPartId) continue;
        const part = partsById.get(ep.partId);
        if (!part || !isResistorType(part.type)) continue;
        const ohms =
            parseResistanceOhms(part.attrs?.resistance) ??
            parseResistanceOhms(part.attrs?.value) ??
            parseResistanceOhms(part.attrs?.ohms) ??
            220; // défaut pédagogique si R présente sans valeur
        found = ohms;
        break;
    }
    return found;
}

/** Broches LED courantes (Wokwi / Fritzing). */
const LED_PIN_ORDER = ["A", "ANODE", "C", "K", "CATHODE"];

/**
 * Cherche une R série sur **n’importe quelle** broche de la LED.
 * Cas typique Arduino : MCU→anode, cathode→R→GND — la R n’est pas sur le net piloté.
 * @returns Ω de la plus grande R trouvée, ou `undefined`.
 */
export function findLedSeriesResistanceOhms(
    netlist: Netlist,
    ledPartId: string,
): number | undefined {
    const pins = new Set<string>();
    for (const net of netlist.nets) {
        for (const ep of net.endpoints) {
            if (ep.partId === ledPartId) pins.add(ep.pin);
        }
    }
    for (const hint of LED_PIN_ORDER) {
        pins.add(hint);
    }

    const ranked = [...pins].sort((a, b) => {
        const rank = (p: string): number => {
            const i = LED_PIN_ORDER.indexOf(p.toUpperCase());
            return i >= 0 ? i : LED_PIN_ORDER.length;
        };
        return rank(a) - rank(b);
    });

    let best: number | undefined;
    for (const pin of ranked) {
        const ohms = findSeriesResistanceOhms(netlist, ledPartId, pin);
        if (ohms === undefined) continue;
        if (best === undefined || ohms > best) best = ohms;
    }
    return best;
}
