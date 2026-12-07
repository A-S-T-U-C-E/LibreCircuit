/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Helpers capteurs paramétriques (ADC volts, ultrason HC-SR04).
 */

/** Convertit une grandeur normalisée 0..1 en tension ADC 0..5 V (Uno). */
export function normalizedToAdcVolts(normalized: number, vref = 5): number {
    const n = Math.min(1, Math.max(0, normalized));
    return n * vref;
}

/** Mappe une température (°C) vers une tension fictive de module NTC (0..5 V). */
export function temperatureToSensorVolts(celsius: number, minC = -10, maxC = 50): number {
    const t = Math.min(maxC, Math.max(minC, celsius));
    return normalizedToAdcVolts((t - minC) / (maxC - minC));
}

/** Lux → tension LDR approximative (log soft). */
export function luxToSensorVolts(lux: number, maxLux = 1000): number {
    const x = Math.min(maxLux, Math.max(0, lux));
    return normalizedToAdcVolts(Math.log10(1 + x) / Math.log10(1 + maxLux));
}

/**
 * Durée d’écho HC-SR04 (µs) pour une distance (cm).
 * ~58 µs/cm aller-retour à ~20 °C (formule courante Arduino).
 */
export function ultrasonicEchoUs(distanceCm: number, usPerCm = 58): number {
    return Math.max(0, distanceCm) * usPerCm;
}

/**
 * Distance (cm) depuis une durée d’écho (µs).
 */
export function ultrasonicDistanceCm(echoUs: number, usPerCm = 58): number {
    return echoUs / usPerCm;
}
