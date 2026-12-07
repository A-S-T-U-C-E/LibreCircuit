/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave SPI ILI9341 minimal (commande 0x2C RAMWR + pixels RGB565).
 */
import type { SpiDevice } from "../types.js";

const CMD_RAMWR = 0x2c;
const CMD_CASET = 0x2a;
const CMD_PASET = 0x2b;
const CMD_SWRESET = 0x01;
const CMD_DISPOFF = 0x28;
const CMD_DISPON = 0x29;

/**
 * Afficheur 240×320 — modèle simplifié pour Adafruit_ILI9341 / TFT_eSPI.
 * L’hôte pilote D/C via {@link setDc} et CS via le routeur SPI.
 */
export class Ili9341SpiDevice implements SpiDevice {
    readonly id: string;
    readonly width: number;
    readonly height: number;
    /** Pixels RGB565 (row-major). */
    readonly pixels: Uint16Array;
    displayOn = true;
    private dcData = false;
    private cmd = 0;
    private param: number[] = [];
    private highByte: number | null = null;
    private x0 = 0;
    private x1: number;
    private y0 = 0;
    private y1: number;
    private cx = 0;
    private cy = 0;
    private dirty = true;

    constructor(id = "ili9341", width = 240, height = 320) {
        this.id = id;
        this.width = width;
        this.height = height;
        this.pixels = new Uint16Array(width * height);
        this.x1 = width - 1;
        this.y1 = height - 1;
    }

    /** `true` = data (D/C haut), `false` = commande. */
    setDc(data: boolean): void {
        this.dcData = data;
        if (!data) {
            this.param = [];
            this.highByte = null;
        }
    }

    get isDirty(): boolean {
        return this.dirty;
    }

    clearDirty(): void {
        this.dirty = false;
    }

    transfer(mosi: number): number {
        const v = mosi & 0xff;
        if (!this.dcData) {
            this.cmd = v;
            this.param = [];
            this.highByte = null;
            if (v === CMD_SWRESET) {
                this.pixels.fill(0);
                this.dirty = true;
            }
            if (v === CMD_DISPON) this.displayOn = true;
            if (v === CMD_DISPOFF) this.displayOn = false;
            if (v === CMD_RAMWR) {
                this.cx = this.x0;
                this.cy = this.y0;
                this.highByte = null;
            }
            return 0;
        }

        if (this.cmd === CMD_CASET || this.cmd === CMD_PASET) {
            this.param.push(v);
            if (this.param.length >= 4) {
                const a = ((this.param[0] << 8) | this.param[1]) & 0xffff;
                const b = ((this.param[2] << 8) | this.param[3]) & 0xffff;
                if (this.cmd === CMD_CASET) {
                    this.x0 = Math.min(a, this.width - 1);
                    this.x1 = Math.min(b, this.width - 1);
                } else {
                    this.y0 = Math.min(a, this.height - 1);
                    this.y1 = Math.min(b, this.height - 1);
                }
                this.param = [];
            }
            return 0;
        }

        if (this.cmd === CMD_RAMWR) {
            if (this.highByte === null) {
                this.highByte = v;
                return 0;
            }
            const pixel = ((this.highByte << 8) | v) & 0xffff;
            this.highByte = null;
            const i = this.cy * this.width + this.cx;
            if (i >= 0 && i < this.pixels.length) {
                this.pixels[i] = pixel;
                this.dirty = true;
            }
            this.cx += 1;
            if (this.cx > this.x1) {
                this.cx = this.x0;
                this.cy += 1;
                if (this.cy > this.y1) this.cy = this.y0;
            }
        }
        return 0;
    }
}

/** Convertit RGB565 → RGBA dans un ImageData (ou buffer plat). */
export function ili9341ToRgba(
    device: Ili9341SpiDevice,
    rgba: Uint8ClampedArray,
): void {
    const n = device.pixels.length;
    for (let i = 0; i < n; i++) {
        const p = device.displayOn ? (device.pixels[i] ?? 0) : 0;
        const r = ((p >> 11) & 0x1f) * (255 / 31);
        const g = ((p >> 5) & 0x3f) * (255 / 63);
        const b = (p & 0x1f) * (255 / 31);
        const o = i * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = 255;
    }
}
