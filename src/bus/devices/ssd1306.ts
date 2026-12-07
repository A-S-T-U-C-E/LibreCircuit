/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave I²C SSD1306 minimal (ACK + framebuffer optionnel).
 */
import type { I2cDevice } from "../types.js";

/**
 * OLED SSD1306 (128×64) — modèle simplifié pour Wire / Adafruit_SSD1306.
 * Premier octet de chaque transaction = contrôle (bit6 : 0=cmd, 1=data).
 */
export class Ssd1306Device implements I2cDevice {
    readonly address: number;
    readonly width: number;
    readonly height: number;
    readonly framebuffer: Uint8Array;

    private mode: "command" | "data" = "command";
    private expectControl = true;
    private displayOn = false;
    private cursor = 0;
    private dirty = true;

    constructor(address = 0x3c, width = 128, height = 64) {
        this.address = address & 0x7f;
        this.width = width;
        this.height = height;
        this.framebuffer = new Uint8Array((width * height) / 8);
    }

    get isDisplayOn(): boolean {
        return this.displayOn;
    }

    get isDirty(): boolean {
        return this.dirty;
    }

    clearDirty(): void {
        this.dirty = false;
    }

    onStart(): void {
        this.expectControl = true;
    }

    onConnect(write: boolean): boolean {
        if (write) this.expectControl = true;
        return true;
    }

    writeByte(value: number): boolean {
        const v = value & 0xff;
        if (this.expectControl) {
            this.expectControl = false;
            this.mode = (v & 0x40) !== 0 ? "data" : "command";
            return true;
        }
        if (this.mode === "command") {
            if (v === 0xae) {
                this.displayOn = false;
                this.dirty = true;
            }
            if (v === 0xaf) {
                this.displayOn = true;
                this.dirty = true;
            }
            return true;
        }
        this.framebuffer[this.cursor % this.framebuffer.length] = v;
        this.cursor += 1;
        this.dirty = true;
        return true;
    }

    readByte(): number {
        return 0x00;
    }
}
