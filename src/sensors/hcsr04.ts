/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Simulateur HC-SR04 : pulse TRIG → ECHO proportionnel à la distance.
 */
import { ultrasonicEchoUs } from "../sensors.js";

export type HcSr04Options = {
    /** Distance mesurée (cm). */
    distanceCm?: number;
    /** Cycles CPU par µs (16 @ 16 MHz). */
    cyclesPerUs?: number;
    /** µs par cm aller-retour (défaut 58). */
    usPerCm?: number;
    /** Largeur mini du TRIG (µs) pour valider la mesure (défaut ~10). */
    minTrigUs?: number;
};

/**
 * Modèle temporel TRIG/ECHO (sans DOM).
 * L’hôte alimente `onTrig(cycle, level)` et lit `echoLevel(cycle)`.
 */
export class HcSr04Simulator {
    distanceCm: number;
    private readonly cyclesPerUs: number;
    private readonly usPerCm: number;
    private readonly minTrigCycles: number;

    private trigHighSince: number | null = null;
    private echoHighUntil: number | null = null;

    constructor(options: HcSr04Options = {}) {
        this.distanceCm = options.distanceCm ?? 100;
        this.cyclesPerUs = options.cyclesPerUs ?? 16;
        this.usPerCm = options.usPerCm ?? 58;
        this.minTrigCycles = Math.round((options.minTrigUs ?? 10) * this.cyclesPerUs);
    }

    /**
     * Front / niveau de TRIG.
     * Un pulse HIGH suffisamment long programme un ECHO à partir de maintenant.
     */
    onTrig(cycle: number, high: boolean): void {
        if (high) {
            if (this.trigHighSince === null) this.trigHighSince = cycle;
            return;
        }
        // Front descendant
        if (this.trigHighSince === null) return;
        const width = cycle - this.trigHighSince;
        this.trigHighSince = null;
        if (width < this.minTrigCycles) return;

        const echoUs = ultrasonicEchoUs(this.distanceCm, this.usPerCm);
        const echoCycles = Math.max(1, Math.round(echoUs * this.cyclesPerUs));
        // Petite latosité (~1 µs) avant le début de l’écho
        const start = cycle + this.cyclesPerUs;
        this.echoHighUntil = start + echoCycles;
        this.echoHighFrom = start;
    }

    private echoHighFrom: number | null = null;

    /** Niveau logique de ECHO au cycle donné. */
    echoLevel(cycle: number): boolean {
        if (this.echoHighFrom === null || this.echoHighUntil === null) return false;
        if (cycle < this.echoHighFrom) return false;
        if (cycle >= this.echoHighUntil) {
            this.echoHighFrom = null;
            this.echoHighUntil = null;
            return false;
        }
        return true;
    }

    /** Force la distance (cm) pour la prochaine mesure (0–400 typique HC-SR04). */
    setDistanceCm(cm: number): void {
        this.distanceCm = Math.min(400, Math.max(0, cm));
    }

    /**
     * Programme ECHO HIGH puis LOW sur le CPU (après un `onTrig` descendant valide).
     * Préférer ceci au polling `echoLevel` pour `pulseIn` / timing cycle-accurate.
     */
    scheduleEcho(
        cpu: {
            cycles: number;
            addClockEvent: (cb: () => void, cyclesFromNow: number) => () => void;
            clearClockEvent: (cb: () => void) => boolean;
        },
        setEcho: (high: boolean) => void,
    ): boolean {
        if (this.echoHighFrom === null || this.echoHighUntil === null) return false;
        if (this.riseCb) cpu.clearClockEvent(this.riseCb);
        if (this.fallCb) cpu.clearClockEvent(this.fallCb);
        const riseAt = this.echoHighFrom;
        const fallAt = this.echoHighUntil;
        this.riseCb = () => setEcho(true);
        this.fallCb = () => {
            setEcho(false);
            this.echoHighFrom = null;
            this.echoHighUntil = null;
        };
        cpu.addClockEvent(this.riseCb, Math.max(0, riseAt - cpu.cycles));
        cpu.addClockEvent(this.fallCb, Math.max(0, fallAt - cpu.cycles));
        return true;
    }

    /** Annule un ECHO programmé (rebuild / detach). */
    clearScheduledEcho(cpu?: {
        clearClockEvent: (cb: () => void) => boolean;
    }): void {
        if (cpu) {
            if (this.riseCb) cpu.clearClockEvent(this.riseCb);
            if (this.fallCb) cpu.clearClockEvent(this.fallCb);
        }
        this.riseCb = null;
        this.fallCb = null;
        this.echoHighFrom = null;
        this.echoHighUntil = null;
        this.trigHighSince = null;
    }

    private riseCb: (() => void) | null = null;
    private fallCb: (() => void) | null = null;
}
