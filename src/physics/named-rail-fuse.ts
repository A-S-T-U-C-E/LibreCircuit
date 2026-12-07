/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Fusibles pédagogiques par rail nommé (5V, 3V3, VIN…).
 */
import type { Netlist } from "../netlist/index.js";
import { estimateShortCurrentMa, evaluateFuse, type FusePhysicsResult } from "./fuse.js";
import { isGndPin, isVccPin } from "./short-circuit.js";

/** Noms de rails normalisés. */
export type NamedRail = "5V" | "3V3" | "VIN" | "VCC" | "USB" | "OTHER";

/** Calibres fusible par défaut (mA) selon le rail. */
export const DEFAULT_RAIL_FUSE_MA: Record<NamedRail, number> = {
    "5V": 500,
    USB: 500,
    "3V3": 300,
    VIN: 1000,
    VCC: 500,
    OTHER: 500,
};

export type NamedRailFuseInput = {
    /** Identifiant rail (`5V`, `3V3`, …). */
    rail: string;
    shorted: boolean;
    /** Courant de défaut (mA) ; défaut = court-circuit rail. */
    currentMa?: number;
    /** Calibre (mA) ; défaut selon {@link DEFAULT_RAIL_FUSE_MA}. */
    ratingMa?: number;
};

export type NamedRailFuseResult = FusePhysicsResult & {
    rail: NamedRail;
    /** Libellé d’origine (ex. `3.3V`). */
    railLabel: string;
};

/**
 * Base pastille : `5V.1` → `5V`, sans casser `3.3V`.
 */
function pinBase(pin: string): string {
    const raw = pin.trim().toUpperCase();
    if (/^3\.3/.test(raw)) {
        const m = raw.match(/^(3\.3V?)/);
        return m?.[1] === "3.3" ? "3.3V" : (m?.[1] ?? raw);
    }
    return raw.includes(".") ? raw.slice(0, raw.indexOf(".")) : raw;
}

/**
 * Normalise une pastille / libellé d’alim vers un rail nommé.
 */
export function normalizeRailName(pinOrLabel: string): NamedRail {
    const p = pinBase(pinOrLabel);
    if (p === "USB" || p.startsWith("USB")) return "USB";
    if (p === "VIN" || p === "V+" || p === "VS") return "VIN";
    if (p === "3.3V" || p === "3V3" || p.startsWith("3.3") || p.startsWith("3V3")) return "3V3";
    if (p === "5V" || p.startsWith("5V")) return "5V";
    if (p === "VCC" || p.startsWith("VCC")) return "VCC";
    return "OTHER";
}

/**
 * Évalue un fusible pour un rail nommé.
 */
export function evaluateNamedRailFuse(input: NamedRailFuseInput): NamedRailFuseResult {
    const rail = normalizeRailName(input.rail);
    const ratingMa = input.ratingMa ?? DEFAULT_RAIL_FUSE_MA[rail];
    const currentMa = input.currentMa ?? (input.shorted ? estimateShortCurrentMa("rail") : 0);
    const base = evaluateFuse({
        shorted: input.shorted,
        currentMa,
        ratingMa,
    });
    if (base.blown && base.faultMessage) {
        return {
            ...base,
            rail,
            railLabel: input.rail,
            faultMessage: `Fusible ${rail} grillé (~${Math.round(base.currentMa)} mA > ${ratingMa} mA).`,
        };
    }
    return { ...base, rail, railLabel: input.rail };
}

/**
 * Évalue plusieurs rails (ex. après détection de courts-circuits nommés).
 */
export function evaluateNamedRailFuses(inputs: NamedRailFuseInput[]): NamedRailFuseResult[] {
    return inputs.map(evaluateNamedRailFuse);
}

export type NamedRailShort = {
    rail: NamedRail;
    /** Pastille VCC rencontrée sur le net court-circuité. */
    railPin: string;
    netId: string;
};

export type NamedRailShortsResult = {
    shorted: boolean;
    /** Rails en court-circuit avec GND (uniques). */
    rails: NamedRailShort[];
    faultCode?: "rail-short";
    faultMessage?: string;
};

/**
 * Détecte quels rails VCC touchent GND (fusible ciblé par rail).
 */
export function detectNamedRailShorts(netlist: Netlist): NamedRailShortsResult {
    const rails: NamedRailShort[] = [];
    const seen = new Set<NamedRail>();

    for (const net of netlist.nets) {
        let gnd = false;
        const vccPins: string[] = [];
        for (const ep of net.endpoints) {
            if (isGndPin(ep.pin)) gnd = true;
            if (isVccPin(ep.pin)) vccPins.push(ep.pin);
        }
        if (!gnd || vccPins.length === 0) continue;
        for (const pin of vccPins) {
            const rail = normalizeRailName(pin);
            if (seen.has(rail)) continue;
            seen.add(rail);
            rails.push({ rail, railPin: pinBase(pin), netId: net.id });
        }
    }

    if (rails.length === 0) {
        return { shorted: false, rails: [] };
    }

    const labels = rails.map((r) => r.rail).join(", ");
    return {
        shorted: true,
        rails,
        faultCode: "rail-short",
        faultMessage: `Court-circuit alimentation : rail(s) ${labels} relié(s) à GND.`,
    };
}

/**
 * Fusibles grillés pour les rails en court-circuit sur la netlist.
 */
export function evaluateFusesForNetlist(
    netlist: Netlist,
    ratings?: Partial<Record<NamedRail, number>>,
): NamedRailFuseResult[] {
    const shorts = detectNamedRailShorts(netlist);
    if (!shorts.shorted) return [];
    return evaluateNamedRailFuses(
        shorts.rails.map((r) => ({
            rail: r.rail,
            shorted: true,
            ratingMa: ratings?.[r.rail],
        })),
    ).filter((r) => r.blown);
}
