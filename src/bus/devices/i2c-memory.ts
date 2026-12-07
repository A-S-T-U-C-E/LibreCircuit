/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave I²C mémoire simple (tests / mock EEPROM).
 */
import type { I2cDevice } from "../types.js";

/** RAM adressable : write addr puis data ; read après addr. */
export class I2cMemoryDevice implements I2cDevice {
    readonly address: number;
    readonly memory: Uint8Array;
    private ptr = 0;
    private haveAddr = false;

    constructor(address: number, size = 256) {
        this.address = address & 0x7f;
        this.memory = new Uint8Array(size);
    }

    onStart(): void {
        this.haveAddr = false;
    }

    writeByte(value: number): boolean {
        if (!this.haveAddr) {
            this.ptr = value % this.memory.length;
            this.haveAddr = true;
            return true;
        }
        this.memory[this.ptr] = value & 0xff;
        this.ptr = (this.ptr + 1) % this.memory.length;
        return true;
    }

    readByte(): number {
        const v = this.memory[this.ptr] ?? 0;
        this.ptr = (this.ptr + 1) % this.memory.length;
        return v;
    }
}
