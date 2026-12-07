/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Silk Arduino Mega 2560 (Wokwi) → ports ATmega2560.
 *
 * Mapping d’après ArduinoCore-avr `variants/mega/pins_arduino.h`.
 */
import type { AvrPinRef } from "./avr-gpio-port.js";

type PortBit = AvrPinRef;

/** Table D0–D53 + A0–A15 (indices Arduino 54–69). */
const MEGA_DIGITAL: PortBit[] = [
    { port: "E", bit: 0 }, // 0 RX0
    { port: "E", bit: 1 }, // 1 TX0
    { port: "E", bit: 4 }, // 2
    { port: "E", bit: 5 }, // 3
    { port: "G", bit: 5 }, // 4
    { port: "E", bit: 3 }, // 5
    { port: "H", bit: 3 }, // 6
    { port: "H", bit: 4 }, // 7
    { port: "H", bit: 5 }, // 8
    { port: "H", bit: 6 }, // 9
    { port: "B", bit: 4 }, // 10
    { port: "B", bit: 5 }, // 11
    { port: "B", bit: 6 }, // 12
    { port: "B", bit: 7 }, // 13 LED
    { port: "J", bit: 1 }, // 14
    { port: "J", bit: 0 }, // 15
    { port: "H", bit: 1 }, // 16
    { port: "H", bit: 0 }, // 17
    { port: "D", bit: 3 }, // 18
    { port: "D", bit: 2 }, // 19
    { port: "D", bit: 1 }, // 20 SDA
    { port: "D", bit: 0 }, // 21 SCL
    { port: "A", bit: 0 }, // 22
    { port: "A", bit: 1 },
    { port: "A", bit: 2 },
    { port: "A", bit: 3 },
    { port: "A", bit: 4 },
    { port: "A", bit: 5 },
    { port: "A", bit: 6 },
    { port: "A", bit: 7 }, // 29
    { port: "C", bit: 7 }, // 30
    { port: "C", bit: 6 },
    { port: "C", bit: 5 },
    { port: "C", bit: 4 },
    { port: "C", bit: 3 },
    { port: "C", bit: 2 },
    { port: "C", bit: 1 },
    { port: "C", bit: 0 }, // 37
    { port: "D", bit: 7 }, // 38
    { port: "G", bit: 2 }, // 39
    { port: "G", bit: 1 }, // 40
    { port: "G", bit: 0 }, // 41
    { port: "L", bit: 7 }, // 42
    { port: "L", bit: 6 },
    { port: "L", bit: 5 },
    { port: "L", bit: 4 },
    { port: "L", bit: 3 },
    { port: "L", bit: 2 },
    { port: "L", bit: 1 },
    { port: "L", bit: 0 }, // 49
    { port: "B", bit: 3 }, // 50 MISO
    { port: "B", bit: 2 }, // 51 MOSI
    { port: "B", bit: 1 }, // 52 SCK
    { port: "B", bit: 0 }, // 53 SS
];

const MEGA_ANALOG: PortBit[] = [
    { port: "F", bit: 0 }, // A0 = 54
    { port: "F", bit: 1 },
    { port: "F", bit: 2 },
    { port: "F", bit: 3 },
    { port: "F", bit: 4 },
    { port: "F", bit: 5 },
    { port: "F", bit: 6 },
    { port: "F", bit: 7 }, // A7
    { port: "K", bit: 0 }, // A8
    { port: "K", bit: 1 },
    { port: "K", bit: 2 },
    { port: "K", bit: 3 },
    { port: "K", bit: 4 },
    { port: "K", bit: 5 },
    { port: "K", bit: 6 },
    { port: "K", bit: 7 }, // A15
];

const MEGA_ALIASES: Record<string, PortBit> = {
    SDA: MEGA_DIGITAL[20],
    SCL: MEGA_DIGITAL[21],
    SS: MEGA_DIGITAL[53],
    MOSI: MEGA_DIGITAL[51],
    MISO: MEGA_DIGITAL[50],
    SCK: MEGA_DIGITAL[52],
};

/**
 * Normalise une pastille Mega vers un index Arduino (0–69) ou alias.
 */
export function normalizeMegaPinKey(pinKey: string): string | undefined {
    const raw = pinKey.trim();
    if (!raw) return undefined;
    const base = raw.includes(".") ? raw.slice(0, raw.indexOf(".")) : raw;
    const upper = base.toUpperCase();

    if (MEGA_ALIASES[upper]) return upper;
    if (/^A\d{1,2}$/i.test(base)) return upper;
    if (/^D\d{1,2}$/i.test(base)) return base.slice(1);
    if (/^\d{1,2}$/.test(base)) return base;
    return undefined;
}

/**
 * Résout une broche Mega → port+bit ATmega2560.
 */
export function resolveMegaAvrPin(pinKey: string): AvrPinRef | undefined {
    const key = normalizeMegaPinKey(pinKey);
    if (!key) return undefined;

    if (MEGA_ALIASES[key]) return { ...MEGA_ALIASES[key] };

    if (/^A\d{1,2}$/i.test(key)) {
        const n = Number(key.slice(1));
        if (n >= 0 && n <= 15) return { ...MEGA_ANALOG[n] };
        return undefined;
    }

    const n = Number(key);
    if (!Number.isFinite(n) || n < 0 || n > 53) return undefined;
    return { ...MEGA_DIGITAL[n] };
}

/** LED intégrée Mega = D13 / PB7. */
export function isMegaBuiltinLedPin(pinKey: string): boolean {
    const key = normalizeMegaPinKey(pinKey);
    return key === "13";
}
