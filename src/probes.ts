/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Sondes de tension (ring buffer) pour plotter hôte type Kablix.
 */

export type ProbeSample = {
    /** Temps mur ou simulé (ms). */
    tMs: number;
    /** Tension estimée (V). */
    volts: number;
};

export type ProbeId = string;

/**
 * Buffer circulaire d’échantillons pour une sonde.
 */
export class ProbeBuffer {
    readonly id: ProbeId;
    readonly label: string;
    private readonly buf: ProbeSample[];
    private readonly capacity: number;
    private write = 0;
    private count = 0;

    constructor(id: ProbeId, label: string, capacity = 2000) {
        this.id = id;
        this.label = label;
        this.capacity = Math.max(16, capacity);
        this.buf = new Array(this.capacity);
    }

    push(tMs: number, volts: number): void {
        this.buf[this.write] = { tMs, volts };
        this.write = (this.write + 1) % this.capacity;
        if (this.count < this.capacity) this.count += 1;
    }

    /** Échantillons du plus ancien au plus récent. */
    samples(): ProbeSample[] {
        const out: ProbeSample[] = [];
        const start = this.count < this.capacity ? 0 : this.write;
        for (let i = 0; i < this.count; i++) {
            const s = this.buf[(start + i) % this.capacity];
            if (s) out.push(s);
        }
        return out;
    }

    clear(): void {
        this.write = 0;
        this.count = 0;
    }
}

/**
 * Registre de sondes pour un atelier (plusieurs plotters possibles).
 */
export class ProbeRegistry {
    private readonly probes = new Map<ProbeId, ProbeBuffer>();

    /** Crée ou remplace une sonde. */
    attach(id: ProbeId, label = id, capacity?: number): ProbeBuffer {
        const buf = new ProbeBuffer(id, label, capacity);
        this.probes.set(id, buf);
        return buf;
    }

    get(id: ProbeId): ProbeBuffer | undefined {
        return this.probes.get(id);
    }

    detach(id: ProbeId): void {
        this.probes.delete(id);
    }

    /** Enregistre un point (no-op si sonde absente). */
    sample(id: ProbeId, tMs: number, volts: number): void {
        this.probes.get(id)?.push(tMs, volts);
    }

    list(): ProbeBuffer[] {
        return [...this.probes.values()];
    }

    clearAll(): void {
        for (const p of this.probes.values()) p.clear();
    }
}

/** Convertit un niveau logique en tension pédagogique. */
export function logicToVolts(high: boolean, vHigh = 5): number {
    return high ? vHigh : 0;
}
