/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Décodeur WS2812 / NeoPixel (protocole 800 kHz, ordre GRB par défaut).
 *
 * Module pur, alimenté par les fronts DIN + horodatage en cycles CPU.
 * Inspiré des pratiques Wokwi / ateliers open-source (MIT) ; réécriture LC.
 */

export interface Rgb8 {
    r: number;
    g: number;
    b: number;
}

/** Ordre des octets sur le fil. */
export type Ws2812ColorOrder = "rgb" | "grb" | "brg";

function channelRanks(order: Ws2812ColorOrder): { r: number; g: number; b: number } {
    return { r: order.indexOf("r"), g: order.indexOf("g"), b: order.indexOf("b") };
}

/**
 * Décode une chaîne NeoPixel à partir des fronts de la broche DIN.
 */
export class Ws2812Decoder {
    readonly colors: Rgb8[];
    private readonly rank: { r: number; g: number; b: number };
    private high = false;
    private riseCycle = 0;
    private lastFall = 0;
    private pendingHigh = -1;
    private maxHigh = 0;
    private bits = 0;
    private nbits = 0;
    private idx = 0;
    private readonly resetCycles: number;
    private readonly minHighOneCycles: number;

    /**
     * @param count - Nombre de LED.
     * @param cyclesPerUs - Cycles CPU par microseconde (16 sur Uno @ 16 MHz).
     * @param order - Ordre des couleurs (défaut GRB).
     * @param resetUs - Pause BAS de fin de trame (µs).
     */
    constructor(
        count: number,
        cyclesPerUs: number,
        order: Ws2812ColorOrder = "grb",
        resetUs = 30,
    ) {
        this.colors = Array.from({ length: Math.max(1, count) }, () => ({ r: 0, g: 0, b: 0 }));
        this.resetCycles = Math.round(resetUs * cyclesPerUs);
        this.minHighOneCycles = 0.5 * cyclesPerUs;
        this.rank = channelRanks(order);
    }

    /** À appeler à chaque changement de niveau DIN. */
    edge(cycle: number, level: boolean): void {
        if (level && !this.high) {
            const low = cycle - this.lastFall;
            if (this.pendingHigh >= 0) {
                this.pushBit(this.pendingHigh > low ? 1 : 0);
                this.pendingHigh = -1;
            }
            if (low > this.resetCycles) this.newFrame();
            this.riseCycle = cycle;
            this.high = true;
        } else if (!level && this.high) {
            this.pendingHigh = cycle - this.riseCycle;
            if (this.pendingHigh > this.maxHigh) this.maxHigh = this.pendingHigh;
            this.lastFall = cycle;
            this.high = false;
        }
    }

    /** Classe le dernier bit en attente (fin de trame). */
    flush(): void {
        if (this.pendingHigh < 0) return;
        const seuil = Math.max(this.maxHigh * 0.6, this.minHighOneCycles);
        this.pushBit(this.pendingHigh >= seuil ? 1 : 0);
        this.pendingHigh = -1;
    }

    private newFrame(): void {
        this.bits = 0;
        this.nbits = 0;
        this.idx = 0;
        this.maxHigh = 0;
    }

    private pushBit(bit: 0 | 1): void {
        this.bits = (this.bits << 1) | bit;
        this.nbits += 1;
        if (this.nbits < 24) return;
        const byte0 = (this.bits >> 16) & 0xff;
        const byte1 = (this.bits >> 8) & 0xff;
        const byte2 = this.bits & 0xff;
        const channels = [byte0, byte1, byte2];
        if (this.idx < this.colors.length) {
            this.colors[this.idx] = {
                r: channels[this.rank.r],
                g: channels[this.rank.g],
                b: channels[this.rank.b],
            };
        }
        this.idx += 1;
        this.bits = 0;
        this.nbits = 0;
    }
}
