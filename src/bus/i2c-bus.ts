/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Routeur TWI avr8js → périphériques {@link I2cDevice}.
 */
import type { AVRTWI, TWIEventHandler } from "avr8js";
import type { I2cDevice } from "./types.js";

/**
 * Handler TWI qui adresse les esclaves enregistrés.
 * À installer : `runner.twi.eventHandler = bus`.
 */
export class I2cBusHandler implements TWIEventHandler {
    private readonly devices = new Map<number, I2cDevice>();
    private active: I2cDevice | null = null;
    private writing = false;

    constructor(private readonly twi: AVRTWI) {}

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

    start(repeated: boolean): void {
        this.active?.onStart?.(repeated);
        this.twi.completeStart();
    }

    stop(): void {
        this.active?.onStop?.();
        this.active = null;
        this.twi.completeStop();
    }

    connectToSlave(addr: number, write: boolean): void {
        const device = this.devices.get(addr & 0x7f) ?? null;
        this.active = device;
        this.writing = write;
        const ack = device ? (device.onConnect?.(write) ?? true) : false;
        this.twi.completeConnect(ack);
    }

    writeByte(value: number): void {
        const ack = this.active ? this.active.writeByte(value & 0xff) : false;
        this.twi.completeWrite(ack);
    }

    readByte(_ack: boolean): void {
        const value = this.active && !this.writing ? this.active.readByte() & 0xff : 0xff;
        this.twi.completeRead(value);
    }
}
