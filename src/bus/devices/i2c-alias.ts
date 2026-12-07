/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Alias d’adresse I²C (ex. LCD 0x27 ↔ 0x3F) vers le même esclave.
 */
import type { I2cDevice } from "../types.js";

/** Délègue toutes les opérations à `target` sous une autre adresse 7 bits. */
export class I2cAddressAlias implements I2cDevice {
    readonly address: number;

    constructor(
        address: number,
        private readonly target: I2cDevice,
    ) {
        this.address = address & 0x7f;
    }

    onStart(repeated: boolean): void {
        this.target.onStart?.(repeated);
    }

    onStop(): void {
        this.target.onStop?.();
    }

    onConnect(write: boolean): boolean {
        return this.target.onConnect?.(write) ?? true;
    }

    writeByte(value: number): boolean {
        return this.target.writeByte(value);
    }

    readByte(): number {
        return this.target.readByte();
    }
}

/** Adresses backpack LCD courantes à aliaser si l’une est utilisée. */
export const LCD_I2C_ALIAS_PAIR = [0x27, 0x3f] as const;

/**
 * Si `address` est 0x27 ou 0x3F, renvoie l’autre adresse ; sinon `undefined`.
 */
export function lcdI2cAliasAddress(address: number): number | undefined {
    const a = address & 0x7f;
    if (a === 0x27) return 0x3f;
    if (a === 0x3f) return 0x27;
    return undefined;
}
