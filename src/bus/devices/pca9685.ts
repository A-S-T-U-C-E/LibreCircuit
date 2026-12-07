/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave I²C PCA9685 (16 canaux PWM) — modèle simplifié Adafruit_PWMServoDriver.
 */
import type { I2cDevice } from "../types.js";

const MODE1 = 0x00;
const LED0_ON_L = 0x06;
const PRE_SCALE = 0xfe;
const CHANNELS = 16;

/**
 * PCA9685 : écriture registre + auto-incrément.
 * Duty cycle par canal dérivé des registres ON/OFF (12 bits).
 */
export class Pca9685Device implements I2cDevice {
    readonly address: number;
    private readonly regs = new Uint8Array(256);
    private ptr = 0;
    private haveAddr = false;

    constructor(address = 0x40) {
        this.address = address & 0x7f;
        this.regs[MODE1] = 0x00;
        this.regs[PRE_SCALE] = 0x1e; // ~200 Hz @ 25 MHz osc interne typique
        for (let ch = 0; ch < CHANNELS; ch++) {
            // OFF = 0 → duty 0
            this.regs[LED0_ON_L + ch * 4 + 2] = 0;
            this.regs[LED0_ON_L + ch * 4 + 3] = 0;
        }
    }

    onStart(): void {
        this.haveAddr = false;
    }

    writeByte(value: number): boolean {
        const v = value & 0xff;
        if (!this.haveAddr) {
            this.ptr = v;
            this.haveAddr = true;
            return true;
        }
        this.regs[this.ptr] = v;
        this.ptr = (this.ptr + 1) & 0xff;
        return true;
    }

    readByte(): number {
        const v = this.regs[this.ptr] ?? 0;
        this.ptr = (this.ptr + 1) & 0xff;
        return v;
    }

    /** Duty 0–1 pour le canal `0…15` (plein = 4096 ticks). */
    channelDuty(channel: number): number {
        const ch = channel | 0;
        if (ch < 0 || ch >= CHANNELS) return 0;
        const base = LED0_ON_L + ch * 4;
        const on = this.regs[base] | (this.regs[base + 1] << 8);
        const off = this.regs[base + 2] | (this.regs[base + 3] << 8);
        const onFull = (on & 0x1000) !== 0;
        const offFull = (off & 0x1000) !== 0;
        if (onFull) return 1;
        if (offFull) return 0;
        const on12 = on & 0x0fff;
        const off12 = off & 0x0fff;
        let ticks = off12 - on12;
        if (ticks < 0) ticks += 4096;
        return Math.min(1, Math.max(0, ticks / 4096));
    }

    /** Angle servo approximatif (0–180°) si pulse 500–2500 µs @ période 20 ms. */
    channelServoAngleDeg(channel: number): number {
        const duty = this.channelDuty(channel);
        // période ~20 ms → pulse = duty * 20000 µs
        const pulseUs = duty * 20_000;
        const angle = ((pulseUs - 500) / 2000) * 180;
        return Math.min(180, Math.max(0, angle));
    }
}
