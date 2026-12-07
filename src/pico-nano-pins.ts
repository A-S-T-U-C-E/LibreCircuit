/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Silk Arduino Nano RP2040 Connect (Wokwi) → index GPIO RP2040.
 */

/** Référence GPIO Pico (bank0). */
export type PicoGpioRef = {
    gpio: number;
};

/**
 * Mapping d’après `@wokwi/elements` `NanoRP2040ConnectElement.pinInfo`
 * (description GPIO…).
 */
const NANO_RP2040_MAP: Record<string, number> = {
    TX: 0,
    RX: 1,
    D2: 25,
    "2": 25,
    D3: 15,
    "3": 15,
    D4: 16,
    "4": 16,
    D5: 17,
    "5": 17,
    D6: 18,
    "6": 18,
    D7: 19,
    "7": 19,
    D8: 20,
    "8": 20,
    D9: 21,
    "9": 21,
    D10: 5,
    "10": 5,
    D11: 7,
    "11": 7,
    D12: 4,
    "12": 4,
    D13: 6,
    "13": 6,
    A0: 26,
    A1: 27,
    A2: 28,
    A3: 29,
    A4: 12,
    A5: 13,
};

/**
 * Normalise une pastille Wokwi Nano RP2040 → clé de map.
 */
export function normalizeNanoRp2040PinKey(pinKey: string): string | undefined {
    const raw = pinKey.trim();
    if (!raw) return undefined;
    const base = raw.includes(".") ? raw.slice(0, raw.indexOf(".")) : raw;
    const upper = base.toUpperCase();
    if (NANO_RP2040_MAP[upper] !== undefined) return upper;
    if (NANO_RP2040_MAP[base] !== undefined) return base;
    if (/^D\d{1,2}$/i.test(base)) {
        const k = base.toUpperCase();
        if (NANO_RP2040_MAP[k] !== undefined) return k;
    }
    return undefined;
}

/** Résout silk → index GPIO, ou `undefined`. */
export function resolveNanoRp2040Gpio(pinKey: string): PicoGpioRef | undefined {
    const key = normalizeNanoRp2040PinKey(pinKey);
    if (!key) return undefined;
    const gpio = NANO_RP2040_MAP[key];
    return gpio === undefined ? undefined : { gpio };
}

/** LED intégrée Nano RP2040 Connect = D13 / GPIO6. */
export function isNanoRp2040BuiltinLedPin(pinKey: string): boolean {
    const key = normalizeNanoRp2040PinKey(pinKey);
    return key === "D13" || key === "13";
}
