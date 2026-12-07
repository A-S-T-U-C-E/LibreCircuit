/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Noms de ports GPIO AVR (328P ⊂ Mega 2560).
 */

/** Ports GPIO ATmega2560 (Uno/Nano n’utilisent que B/C/D). */
export type AvrGpioPortName =
    | "A"
    | "B"
    | "C"
    | "D"
    | "E"
    | "F"
    | "G"
    | "H"
    | "J"
    | "K"
    | "L";

/** Localisation d’une GPIO. */
export type AvrPinRef = {
    port: AvrGpioPortName;
    bit: number;
};
