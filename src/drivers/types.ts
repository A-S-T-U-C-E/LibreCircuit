/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Contrats des drivers de composants (indépendants du DOM / draw2d).
 */

/** Rôle électrique d’une broche de composant. */
export type PinRole =
    | "digital"
    | "analog"
    | "pwm"
    | "power"
    | "gnd"
    | "i2c-sda"
    | "i2c-scl"
    | "spi"
    | "uart-tx"
    | "uart-rx"
    | "data"; // WS2812 DIN, 1-Wire, etc.

/** Capacités de simulation déclarées par un driver. */
export type DriverCapability =
    | "led"
    | "rgb-led"
    | "button"
    | "switch"
    | "potentiometer"
    | "servo"
    | "neopixel"
    | "buzzer"
    | "seven-seg"
    | "sensor-digital"
    | "sensor-analog"
    | "sensor-i2c"
    | "display"
    | "passive";

export interface DriverPinDesc {
    name: string;
    role: PinRole;
}

/**
 * Descripteur de driver (métadonnées). L’hôte (HackCable, Kablix…) fournit
 * l’adaptateur visuel ; LC décrit le comportement attendu.
 */
export interface ComponentDriverDesc {
    /** Identifiant stable (ex. `wokwi-led`, `servo`). */
    id: string;
    /** Famille logique. */
    capability: DriverCapability;
    pins: DriverPinDesc[];
    /** Documentation courte. */
    summary?: string;
}

/** Contexte passé aux hooks runtime (optionnel pour l’hôte). */
export interface DriverRuntimeContext {
    boardId: string;
    /** Cycles CPU courants. */
    cycles: number;
    /** Écrire un niveau numérique sur une broche MCU (nom silk Uno). */
    setMcuDigitalPin?: (pinKey: string, high: boolean) => void;
    /** Injecter une tension ADC (0..5 V) sur un canal. */
    setMcuAdcVolts?: (channel: number, volts: number) => void;
}
