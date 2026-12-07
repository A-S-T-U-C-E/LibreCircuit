/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Helper adresse I²C pour les hôtes (overlays DOM / props).
 */

/** Lit une adresse I²C 7 bits depuis un overlay / attribut DOM (hôte). */
export function resolveI2cAddress(
    source: {
        i2cAddress?: unknown;
        getAttribute?: (name: string) => string | null;
        dataset?: Record<string, string | undefined>;
    },
    fallback: number,
): number {
    const raw =
        source.i2cAddress ??
        source.getAttribute?.("i2c-address") ??
        source.dataset?.i2cAddress ??
        source.dataset?.address;
    if (raw === undefined || raw === null || raw === "") return fallback & 0x7f;
    let n: number;
    if (typeof raw === "number") {
        n = raw;
    } else {
        const s = String(raw).trim();
        n = /^0x/i.test(s) ? Number.parseInt(s, 16) : Number(s);
    }
    if (!Number.isFinite(n)) return fallback & 0x7f;
    return (n | 0) & 0x7f;
}
