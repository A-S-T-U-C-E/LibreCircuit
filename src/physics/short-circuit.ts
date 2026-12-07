/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Détection pédagogique de court-circuits (GPIO ↔ rails, rail↔rail).
 */
import { findNet, type Netlist } from "../netlist/index.js";

export type ShortCircuitCode = "gpio-short-gnd" | "gpio-short-vcc" | "rail-short";

export type ShortCircuitResult = {
    shorted: boolean;
    faultCode?: ShortCircuitCode;
    faultMessage?: string;
};

/**
 * Base pastille : `5V.1` → `5V`, sans casser `3.3V`.
 */
function pinBase(pin: string): string {
    const raw = pin.trim().toUpperCase();
    // 3.3V / 3.3V.1 — le point décimal n’est pas un suffixe d’instance
    if (/^3\.3/.test(raw)) {
        const m = raw.match(/^(3\.3V?)/);
        return m?.[1] === "3.3" ? "3.3V" : (m?.[1] ?? raw);
    }
    return raw.includes(".") ? raw.slice(0, raw.indexOf(".")) : raw;
}

/** Broche masse (GND, GND.1, AGND…). */
export function isGndPin(pin: string): boolean {
    const p = pinBase(pin);
    return p === "GND" || p === "AGND" || p === "0V" || p.startsWith("GND");
}

/** Broche alimentation positive (5V, 3.3V, VCC…). */
export function isVccPin(pin: string): boolean {
    const p = pinBase(pin);
    if (p === "5V" || p === "3.3V" || p === "3V3" || p === "VCC" || p === "VIN" || p === "V+" || p === "VS") {
        return true;
    }
    if (p.startsWith("5V") || p.startsWith("3.3") || p.startsWith("VCC")) return true;
    return false;
}

function netRails(netlist: Netlist, partId: string, pin: string): { gnd: boolean; vcc: boolean } {
    const net = findNet(netlist, { partId, pin });
    let gnd = false;
    let vcc = false;
    if (!net) return { gnd, vcc };
    for (const ep of net.endpoints) {
        if (isGndPin(ep.pin)) gnd = true;
        if (isVccPin(ep.pin)) vcc = true;
    }
    return { gnd, vcc };
}

/**
 * Détecte un court-circuit sur le net d’une broche MCU pilotée.
 * - GPIO HIGH + GND → `gpio-short-gnd`
 * - GPIO LOW + VCC → `gpio-short-vcc`
 * - GND + VCC sur le même net → `rail-short`
 */
export function detectGpioShort(
    netlist: Netlist,
    partId: string,
    pin: string,
    drivenHigh: boolean,
): ShortCircuitResult {
    const { gnd, vcc } = netRails(netlist, partId, pin);
    if (gnd && vcc) {
        return {
            shorted: true,
            faultCode: "rail-short",
            faultMessage: `Court-circuit alimentation : 5V/VCC relié à GND (net de ${pin}).`,
        };
    }
    if (drivenHigh && gnd) {
        return {
            shorted: true,
            faultCode: "gpio-short-gnd",
            faultMessage: `Court-circuit : GPIO ${pin} pilotée à HIGH vers GND.`,
        };
    }
    if (!drivenHigh && vcc) {
        return {
            shorted: true,
            faultCode: "gpio-short-vcc",
            faultMessage: `Court-circuit : GPIO ${pin} pilotée à LOW vers VCC/5V.`,
        };
    }
    return { shorted: false };
}

/**
 * Parcourt tous les nets : `true` dès qu’un rail VCC touche un GND.
 */
export function detectRailShorts(netlist: Netlist): ShortCircuitResult {
    for (const net of netlist.nets) {
        let gnd = false;
        let vcc = false;
        for (const ep of net.endpoints) {
            if (isGndPin(ep.pin)) gnd = true;
            if (isVccPin(ep.pin)) vcc = true;
        }
        if (gnd && vcc) {
            return {
                shorted: true,
                faultCode: "rail-short",
                faultMessage: "Court-circuit alimentation : un net relie VCC/5V et GND.",
            };
        }
    }
    return { shorted: false };
}
