/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Exécution RP2040 (Pico) via rp2040js — socle GPIO + UART0.
 *
 * Charge le bootrom B1 (pico-bootrom) par défaut, puis le firmware en flash.
 * PC démarré à `0x10000000` (comme le demo wokwi/rp2040js).
 */
import {
    GPIOPinState,
    Simulator,
    type GPIOPin,
    type RP2040,
} from "rp2040js";
import { BusDeviceRegistry } from "./bus/registry.js";
import { RpI2cBusHandler } from "./bus/rp-i2c-bus.js";
import { RpSpiBusRouter } from "./bus/rp-spi-bus.js";
import { bootromB1 } from "./bootrom-b1.js";
import { loadHexIntoFlash } from "./flash-hex.js";
import { loadUf2IntoFlash } from "./uf2.js";

/** XIP flash base (RP2040). */
const FLASH_START_ADDRESS = 0x10000000;

/** Listener GPIO Pico (broche 0–29). */
export type Rp2040GpioListener = (gpioIndex: number, high: boolean) => void;

/**
 * Runner RP2040 avec tranches non bloquantes (esprit {@link AVRRunner}).
 */
export class RP2040Runner {
    readonly simulator: Simulator;
    readonly rp2040: RP2040;
    /** Bus I²C0 / SPI0 → devices LibreCircuit. */
    readonly bus: BusDeviceRegistry;
    /** Bus I²C1 / SPI1 → devices LibreCircuit. */
    readonly bus1: BusDeviceRegistry;
    /** Fréquence sys par défaut du simulateur (Hz). */
    readonly speed = 125e6;
    onSerialTransmit: ((chunk: string) => void) | null = null;

    private readonly gpioUnsubs: Array<() => void> = [];
    private gpioListeners = new Set<Rp2040GpioListener>();
    private tickCallback: (() => void) | null = null;
    private executeTimer: ReturnType<typeof setTimeout> | null = null;
    private stopped = true;
    private pausedFlag = false;
    private readonly instructionsPerSlice = 500_000;

    constructor(options?: { skipBootrom?: boolean }) {
        this.simulator = new Simulator();
        this.rp2040 = this.simulator.rp2040;
        if (!options?.skipBootrom) {
            this.rp2040.loadBootrom(bootromB1);
        }
        const i2c0 = this.rp2040.i2c[0];
        const i2c1 = this.rp2040.i2c[1];
        const spi0 = this.rp2040.spi[0];
        const spi1 = this.rp2040.spi[1];
        if (!i2c0 || !spi0 || !i2c1 || !spi1) {
            throw new Error("Périphériques I2C/SPI absents du RP2040 simulé.");
        }
        this.bus = new BusDeviceRegistry(new RpI2cBusHandler(i2c0), new RpSpiBusRouter(spi0));
        this.bus1 = new BusDeviceRegistry(new RpI2cBusHandler(i2c1), new RpSpiBusRouter(spi1));
        this.wireUart0();
    }

    /** Registre de bus Pico (`0` = I2C0/SPI0, `1` = I2C1/SPI1). */
    busAt(index: 0 | 1): BusDeviceRegistry {
        return index === 1 ? this.bus1 : this.bus;
    }

    /** Charge un UF2 dans la flash XIP. */
    loadUf2(uf2: Uint8Array): void {
        loadUf2IntoFlash(uf2, this.rp2040.flash);
        this.bootFromFlash();
    }

    /** Charge des octets bruts en tête de flash (offset 0). */
    loadFlashBytes(data: Uint8Array, offset = 0): void {
        if (offset + data.length > this.rp2040.flash.length) {
            throw new Error("Firmware trop grand pour la flash RP2040 simulée.");
        }
        this.rp2040.flash.set(data, offset);
        this.bootFromFlash();
    }

    /**
     * Intel HEX avec adresses absolues XIP (`0x10000000+`).
     */
    loadIntelHex(hex: string): void {
        loadHexIntoFlash(hex, this.rp2040.flash, FLASH_START_ADDRESS);
        this.bootFromFlash();
    }

    /** Remplace / recharge le bootrom puis reset. */
    loadBootrom(bootrom: Uint32Array): void {
        this.rp2040.loadBootrom(bootrom);
    }

    /**
     * Reset + PC sur la flash (comportement demo wokwi).
     */
    bootFromFlash(_vtor = FLASH_START_ADDRESS): void {
        this.rp2040.reset();
        this.rp2040.core.PC = FLASH_START_ADDRESS;
    }

    /** Abonnement changements GPIO bank0. */
    onGpio(listener: Rp2040GpioListener): () => void {
        this.gpioListeners.add(listener);
        if (this.gpioUnsubs.length === 0) this.attachGpioPins();
        return () => {
            this.gpioListeners.delete(listener);
        };
    }

    /** Niveau logique sorti (true = High). */
    isGpioHigh(index: number): boolean {
        return this.gpioPin(index).value === GPIOPinState.High;
    }

    /** Force une entrée GPIO (bouton, capteur). */
    setGpioInput(index: number, high: boolean): void {
        this.gpioPin(index).setInputValue(high);
    }

    gpioPin(index: number): GPIOPin {
        const pin = this.rp2040.gpio[index];
        if (!pin) throw new Error(`GPIO ${index} hors plage`);
        return pin;
    }

    /** Envoie du texte vers UART0 RX. */
    writeSerial(text: string): number {
        const uart = this.rp2040.uart[0];
        if (!uart) return 0;
        let n = 0;
        for (let i = 0; i < text.length; i++) {
            uart.feedByte(text.charCodeAt(i) & 0xff);
            n += 1;
        }
        return n;
    }

    /**
     * Lance la boucle d’exécution.
     * @param callback - Appelé après chaque tranche d’instructions.
     */
    execute(callback?: () => void): void {
        this.tickCallback = callback ?? null;
        this.pausedFlag = false;
        this.stopped = false;
        this.scheduleNext();
    }

    set pause(value: boolean) {
        if (value === this.pausedFlag) return;
        this.pausedFlag = value;
        if (value) {
            this.clearTimer();
        } else if (!this.stopped) {
            this.scheduleNext();
        }
    }

    get pause(): boolean {
        return this.pausedFlag || this.stopped;
    }

    stop(): void {
        this.stopped = true;
        this.pausedFlag = false;
        this.tickCallback = null;
        this.clearTimer();
    }

    /** Avance un budget d’instructions Cortex-M0, puis pause. */
    stepInstructions(count = 1): void {
        this.clearTimer();
        this.pausedFlag = true;
        this.stopped = false;
        const n = Math.max(1, Math.floor(count));
        const cycleNanos = 1e9 / this.speed;
        for (let i = 0; i < n; i++) {
            if (this.rp2040.core.waiting) {
                const nanos = this.simulator.clock.nanosToNextAlarm || cycleNanos;
                this.simulator.clock.tick(nanos);
            } else {
                const c = this.rp2040.core.executeInstruction();
                this.simulator.clock.tick(c * cycleNanos);
            }
        }
        this.tickCallback?.();
    }

    private scheduleNext(): void {
        if (this.stopped || this.pausedFlag) return;
        const cycleNanos = 1e9 / this.speed;
        const clock = this.simulator.clock;
        for (let i = 0; i < this.instructionsPerSlice; i++) {
            if (this.rp2040.core.waiting) {
                const nanos = clock.nanosToNextAlarm;
                if (!(nanos > 0) || !Number.isFinite(nanos)) break;
                clock.tick(nanos);
            } else {
                const c = this.rp2040.core.executeInstruction();
                clock.tick(c * cycleNanos);
            }
        }
        this.tickCallback?.();
        this.executeTimer = setTimeout(() => {
            this.executeTimer = null;
            this.scheduleNext();
        }, 0);
    }

    private clearTimer(): void {
        if (this.executeTimer !== null) {
            clearTimeout(this.executeTimer);
            this.executeTimer = null;
        }
    }

    private wireUart0(): void {
        const uart = this.rp2040.uart[0];
        if (!uart) return;
        uart.onByte = (value) => {
            this.onSerialTransmit?.(String.fromCharCode(value & 0xff));
        };
    }

    private attachGpioPins(): void {
        for (let i = 0; i < this.rp2040.gpio.length; i++) {
            const index = i;
            const unsub = this.rp2040.gpio[i].addListener((state) => {
                const high = state === GPIOPinState.High;
                for (const listener of this.gpioListeners) listener(index, high);
            });
            this.gpioUnsubs.push(() => {
                unsub();
            });
        }
    }
}
