/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Encodage NEC IR + simulateur récepteur (broche DAT, idle haut).
 */

/** Front DAT : instant relatif (µs) et niveau logique. */
export type IrEdge = {
    tUs: number;
    /** `true` = DAT haut (idle / espace). */
    level: boolean;
};

/**
 * Bits NEC (LSB first) pour adresse + commande (+ compléments).
 */
export function encodeNecBits(address: number, command: number): boolean[] {
    const bytes = [
        address & 0xff,
        (~address) & 0xff,
        command & 0xff,
        (~command) & 0xff,
    ];
    const bits: boolean[] = [];
    for (const b of bytes) {
        for (let i = 0; i < 8; i++) bits.push(((b >> i) & 1) === 1);
    }
    return bits;
}

/**
 * Train d’impulsions NEC (DAT actif bas, idle haut) — compatible IRremote.
 */
export function necPulseEdges(address: number, command: number): IrEdge[] {
    const edges: IrEdge[] = [];
    let t = 0;
    const push = (level: boolean, durUs: number) => {
        edges.push({ tUs: t, level });
        t += durUs;
    };

    push(false, 9000); // leader
    push(true, 4500);
    for (const bit of encodeNecBits(address, command)) {
        push(false, 560);
        push(true, bit ? 1690 : 560);
    }
    push(false, 560); // stop
    push(true, 0);
    return edges;
}

export type IrReceiverOptions = {
    /** Cycles CPU par µs (16 @ 16 MHz AVR, ~125 @ 125 MHz Pico). */
    cyclesPerUs?: number;
};

/**
 * Récepteur IR : `transmit` programme une trame ; `datLevel(cycle)` donne DAT.
 * Idle = haut (pull-up TSOP).
 */
export class IrReceiverSimulator {
    private edges: IrEdge[] = [];
    private startCycle = 0;
    private readonly cyclesPerUs: number;

    constructor(options: IrReceiverOptions = {}) {
        this.cyclesPerUs = options.cyclesPerUs ?? 16;
    }

    /** Programme une trame NEC à partir du cycle CPU courant. */
    transmit(command: number, startCycle: number, address = 0x00): void {
        this.edges = necPulseEdges(address & 0xff, command & 0xff);
        this.startCycle = startCycle;
    }

    /** Niveau DAT au cycle donné (`true` = haut). */
    datLevel(cycle: number): boolean {
        if (this.edges.length === 0) return true;
        const us = (cycle - this.startCycle) / this.cyclesPerUs;
        if (us < 0) return true;
        let level = true;
        for (const e of this.edges) {
            if (us >= e.tUs) level = e.level;
            else break;
        }
        // Fin de trame → idle
        const last = this.edges[this.edges.length - 1];
        if (last && us > last.tUs + 1000) return true;
        return level;
    }

    /** `true` si une trame est encore en cours. */
    get busy(): boolean {
        return this.edges.length > 0;
    }

    clear(): void {
        this.edges = [];
    }
}
