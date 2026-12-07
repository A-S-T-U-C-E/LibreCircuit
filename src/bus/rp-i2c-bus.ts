/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Routeur RPI2C (rp2040js) → périphériques {@link I2cDevice}.
 */
import { I2CMode, type RPI2C } from "rp2040js";
import type { I2cDevice } from "./types.js";

/**
 * Branche les callbacks maître I²C0/1 Pico vers les esclaves enregistrés.
 * Même contrat que {@link I2cBusHandler} (AVR TWI).
 */
export class RpI2cBusHandler {
    private readonly devices = new Map<number, I2cDevice>();
    private active: I2cDevice | null = null;
    private writing = false;

    constructor(private readonly i2c: RPI2C) {
        this.i2c.onStart = (repeated) => {
            this.active?.onStart?.(repeated);
            this.i2c.completeStart();
        };
        this.i2c.onConnect = (address, mode) => {
            const device = this.devices.get(address & 0x7f) ?? null;
            this.active = device;
            this.writing = mode === I2CMode.Write;
            const ack = device ? (device.onConnect?.(this.writing) ?? true) : false;
            this.i2c.completeConnect(ack);
        };
        this.i2c.onWriteByte = (value) => {
            const ack = this.active ? this.active.writeByte(value & 0xff) : false;
            this.i2c.completeWrite(ack);
        };
        this.i2c.onReadByte = (_ack) => {
            const value = this.active && !this.writing ? this.active.readByte() & 0xff : 0xff;
            this.i2c.completeRead(value);
        };
        this.i2c.onStop = () => {
            this.active?.onStop?.();
            this.active = null;
            this.i2c.completeStop();
        };
    }

    /** Enregistre (ou remplace) un esclave. */
    attach(device: I2cDevice): void {
        this.devices.set(device.address & 0x7f, device);
    }

    /** Retire un esclave par adresse. */
    detach(address: number): void {
        this.devices.delete(address & 0x7f);
        if (this.active?.address === (address & 0x7f)) this.active = null;
    }

    clear(): void {
        this.devices.clear();
        this.active = null;
    }

    list(): I2cDevice[] {
        return [...this.devices.values()];
    }

    get(address: number): I2cDevice | undefined {
        return this.devices.get(address & 0x7f);
    }
}
