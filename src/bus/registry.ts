/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Registre d’attache des périphériques I²C/SPI à un runner.
 */
import type { I2cDevice, SpiDevice } from "./types.js";

/** Port I²C minimal (AVR TWI ou Pico RPI2C). */
export type I2cBusPort = {
    attach(device: I2cDevice): void;
    detach(address: number): void;
    clear(): void;
    list(): I2cDevice[];
};

/** Port SPI minimal (AVR SPI ou Pico RPSPI). */
export type SpiBusPort = {
    attach(device: SpiDevice): void;
    detach(id: string): void;
    clear(): void;
    select(id: string | null): void;
};

/** Façade pour attacher des devices aux bus d’un runner (AVR ou RP2040). */
export class BusDeviceRegistry {
    constructor(
        readonly i2c: I2cBusPort,
        readonly spi: SpiBusPort,
    ) {}

    attachI2c(device: I2cDevice): void {
        this.i2c.attach(device);
    }

    detachI2c(address: number): void {
        this.i2c.detach(address);
    }

    attachSpi(device: SpiDevice): void {
        this.spi.attach(device);
    }

    detachSpi(id: string): void {
        this.spi.detach(id);
    }

    selectSpi(id: string | null): void {
        this.spi.select(id);
    }

    clear(): void {
        this.i2c.clear();
        this.spi.clear();
    }
}
