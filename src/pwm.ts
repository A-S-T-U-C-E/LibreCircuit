/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Lecture OCR / estimation PWM et angle servo (ATmega328P @ 16 MHz).
 */
import type { CPU } from "avr8js";

/** Adresses registres OCR / ICR ATmega328P (I/O map avr8js = data[]). */
const REG = {
    OCR0A: 0x47,
    OCR0B: 0x48,
    OCR1AL: 0x88,
    OCR1AH: 0x89,
    OCR1BL: 0x8a,
    OCR1BH: 0x8b,
    ICR1L: 0x86,
    ICR1H: 0x87,
    OCR2A: 0xb3,
    OCR2B: 0xb4,
} as const;

/** Broches Arduino Uno capables de `analogWrite` / PWM matériel. */
export type UnoPwmPin = 3 | 5 | 6 | 9 | 10 | 11;

function readU16(cpu: CPU, lo: number, hi: number): number {
    return (cpu.data[hi] << 8) | cpu.data[lo];
}

/**
 * Valeur OCR brute associée à une broche PWM Uno.
 * @returns `undefined` si la broche n’est pas PWM.
 */
export function readUnoPwmOcr(cpu: CPU, pin: number): number | undefined {
    switch (pin as UnoPwmPin) {
        case 3:
            return cpu.data[REG.OCR2B];
        case 5:
            return cpu.data[REG.OCR0B];
        case 6:
            return cpu.data[REG.OCR0A];
        case 9:
            return readU16(cpu, REG.OCR1AL, REG.OCR1AH);
        case 10:
            return readU16(cpu, REG.OCR1BL, REG.OCR1BH);
        case 11:
            return cpu.data[REG.OCR2A];
        default:
            return undefined;
    }
}

/**
 * Rapport cyclique 0..1 pour une broche PWM 8 bits (0–255) ou Timer1 (TOP = ICR1).
 */
export function estimatePwmDuty(cpu: CPU, pin: number): number | undefined {
    const ocr = readUnoPwmOcr(cpu, pin);
    if (ocr === undefined) return undefined;
    if (pin === 9 || pin === 10) {
        const top = readU16(cpu, REG.ICR1L, REG.ICR1H) || 0xffff;
        return Math.min(1, Math.max(0, ocr / top));
    }
    return Math.min(1, Math.max(0, ocr / 255));
}

/**
 * Angle servo approximatif (0..180°) à partir du pulse Timer1 (pins 9/10).
 * Convention Arduino Servo : ~544 µs = 0°, ~2400 µs = 180°, période ~20 ms.
 * @param cpuFrequencyHz - Horloge CPU (défaut 16e6).
 */
export function estimateServoAngleDeg(
    cpu: CPU,
    pin: number,
    cpuFrequencyHz = 16e6,
): number | undefined {
    if (pin !== 9 && pin !== 10) {
        // Hors Timer1 : repli duty × 180 (moins fidèle).
        const duty = estimatePwmDuty(cpu, pin);
        return duty === undefined ? undefined : duty * 180;
    }
    const ocr = readUnoPwmOcr(cpu, pin);
    if (ocr === undefined) return undefined;
    // Mode Servo Arduino : souvent prescaler 8 → 2 MHz timer ticks.
    const ticksPerUs = cpuFrequencyHz / 8 / 1e6;
    const pulseUs = ocr / ticksPerUs;
    const angle = ((pulseUs - 544) / (2400 - 544)) * 180;
    return Math.min(180, Math.max(0, angle));
}
