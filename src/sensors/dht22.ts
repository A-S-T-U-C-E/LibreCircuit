/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Simulateur DHT22 / AM2302 (1-wire bit-bang) via clock events CPU.
 */

export type Dht22Options = {
    temperatureC?: number;
    humidity?: number;
    /** Cycles CPU par µs (16 @ 16 MHz). */
    cyclesPerUs?: number;
    /** Largeur mini du start MCU (µs), défaut ~800. */
    minStartUs?: number;
};

type CpuClock = {
    cycles: number;
    addClockEvent: (cb: () => void, cyclesFromNow: number) => () => void;
    clearClockEvent: (cb: () => void) => boolean;
};

/**
 * Répond à un pulse start MCU (DATA bas ≥ ~1 ms puis relâché)
 * en bit-banguant les 40 bits DHT22 sur la broche.
 */
export class Dht22Simulator {
    temperatureC: number;
    humidity: number;
    private readonly cyclesPerUs: number;
    private readonly minStartCycles: number;
    private startLowSince: number | null = null;
    private readonly pendingCbs: Array<() => void> = [];

    constructor(options: Dht22Options = {}) {
        this.temperatureC = options.temperatureC ?? 25;
        this.humidity = options.humidity ?? 50;
        this.cyclesPerUs = options.cyclesPerUs ?? 16;
        this.minStartCycles = Math.round((options.minStartUs ?? 800) * this.cyclesPerUs);
    }

    setClimate(temperatureC: number, humidity: number): void {
        this.temperatureC = Math.min(80, Math.max(-40, temperatureC));
        this.humidity = Math.min(100, Math.max(0, humidity));
    }

    /**
     * Niveau piloté par le MCU sur DATA (`true` = haut / relâché, `false` = forcé bas).
     * Au relâchement après un start valide, programme la réponse.
     */
    onDataLevel(
        cycle: number,
        high: boolean,
        cpu: CpuClock,
        setPin: (high: boolean) => void,
    ): void {
        if (!high) {
            if (this.startLowSince === null) this.startLowSince = cycle;
            return;
        }
        if (this.startLowSince === null) return;
        const width = cycle - this.startLowSince;
        this.startLowSince = null;
        if (width < this.minStartCycles) return;
        this.scheduleResponse(cpu, setPin);
    }

    clear(cpu?: CpuClock): void {
        if (cpu) {
            for (const cb of this.pendingCbs) cpu.clearClockEvent(cb);
        }
        this.pendingCbs.length = 0;
        this.startLowSince = null;
    }

    private scheduleResponse(cpu: CpuClock, setPin: (high: boolean) => void): void {
        this.clear(cpu);
        const events: Array<{ fromNowUs: number; level: boolean }> = [];
        let cursor = 30;
        events.push({ fromNowUs: cursor, level: false });
        cursor += 80;
        events.push({ fromNowUs: cursor, level: true });
        cursor += 80;

        const payload = buildDht22Payload(this.temperatureC, this.humidity);
        for (const byte of payload) {
            for (let bit = 7; bit >= 0; bit--) {
                const one = ((byte >> bit) & 1) !== 0;
                events.push({ fromNowUs: cursor, level: false });
                cursor += 50;
                events.push({ fromNowUs: cursor, level: true });
                cursor += one ? 70 : 27;
            }
        }
        events.push({ fromNowUs: cursor, level: true });

        for (const ev of events) {
            const cb = () => setPin(ev.level);
            this.pendingCbs.push(cb);
            cpu.addClockEvent(cb, Math.max(0, Math.round(ev.fromNowUs * this.cyclesPerUs)));
        }
    }
}

/** 5 octets DHT22 : hum_H, hum_L, temp_H, temp_L, checksum. */
export function buildDht22Payload(temperatureC: number, humidity: number): Uint8Array {
    const h = Math.max(0, Math.round(humidity * 10));
    let t = Math.round(temperatureC * 10);
    let tempH: number;
    let tempL: number;
    if (t < 0) {
        t = -t;
        tempH = ((t >> 8) & 0xff) | 0x80;
        tempL = t & 0xff;
    } else {
        tempH = (t >> 8) & 0xff;
        tempL = t & 0xff;
    }
    const humH = (h >> 8) & 0xff;
    const humL = h & 0xff;
    const sum = (humH + humL + tempH + tempL) & 0xff;
    return new Uint8Array([humH, humL, tempH, tempL, sum]);
}
