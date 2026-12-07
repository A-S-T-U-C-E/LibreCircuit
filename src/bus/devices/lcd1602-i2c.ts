/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file LCD 1602 via backpack PCF8574 (I²C, mode 4 bits).
 */
import type { I2cDevice } from "../types.js";
import { Hd44780 } from "./hd44780.js";

/**
 * Bits PCF8574 : P0=RS, P1=RW, P2=E, P3=backlight, P4..P7=D4..D7.
 * Quartet verrouillé sur front descendant de E.
 */
export class Lcd1602I2cDevice implements I2cDevice {
    readonly address: number;
    private readonly core: Hd44780;
    private lastByte = 0;
    private static readonly E = 0x04;

    /**
     * @param address - Adresse 7 bits (souvent 0x27 ou 0x3F).
     * @param cols - Colonnes (16).
     * @param rows - Lignes (2).
     */
    constructor(address = 0x27, cols = 16, rows = 2) {
        this.address = address & 0x7f;
        this.core = new Hd44780(cols, rows);
    }

    /** Lignes affichées (pour l’UI hôte). */
    get lines(): readonly string[] {
        return this.core.text;
    }

    get backlight(): boolean {
        return (this.lastByte & 0x08) !== 0;
    }

    writeByte(value: number): boolean {
        const v = value & 0xff;
        const prev = this.lastByte;
        this.lastByte = v;
        const eWas = (prev & Lcd1602I2cDevice.E) !== 0;
        const eNow = (v & Lcd1602I2cDevice.E) !== 0;
        if (eWas && !eNow) {
            const rs = (v & 0x01) !== 0;
            const nib = (v >> 4) & 0x0f;
            this.core.writeNibble(nib, rs);
        }
        return true;
    }

    readByte(): number {
        return this.lastByte;
    }
}
