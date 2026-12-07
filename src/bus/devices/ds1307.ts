/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave I²C DS1307 (RTC) — registres BCD 0–6 (sec…année).
 */
import type { I2cDevice } from "../types.js";

function toBcd(n: number): number {
    const v = Math.max(0, Math.min(99, Math.floor(n)));
    return ((v / 10) << 4) | (v % 10);
}

function fromBcd(b: number): number {
    return ((b >> 4) & 0x0f) * 10 + (b & 0x0f);
}

/**
 * Horloge DS1307 @ 0x68 (compatible RTClib / Wire).
 * Le temps avance via {@link tickSeconds} (hôte) ou reste figé.
 */
export class Ds1307Device implements I2cDevice {
    readonly address: number;
    /** Registres 0..63 (NVRAM + horloge). */
    readonly regs = new Uint8Array(64);
    private ptr = 0;
    private haveAddr = false;

    constructor(address = 0x68) {
        this.address = address & 0x7f;
        const now = new Date();
        this.setDateTime({
            year: now.getFullYear() % 100,
            month: now.getMonth() + 1,
            date: now.getDate(),
            day: now.getDay() || 7,
            hours: now.getHours(),
            minutes: now.getMinutes(),
            seconds: now.getSeconds(),
        });
    }

    onStart(): void {
        this.haveAddr = false;
    }

    writeByte(value: number): boolean {
        const v = value & 0xff;
        if (!this.haveAddr) {
            this.ptr = v & 0x3f;
            this.haveAddr = true;
            return true;
        }
        this.regs[this.ptr] = v;
        this.ptr = (this.ptr + 1) & 0x3f;
        return true;
    }

    readByte(): number {
        const v = this.regs[this.ptr] ?? 0;
        this.ptr = (this.ptr + 1) & 0x3f;
        return v;
    }

    /** Avance l’horloge d’une seconde (CH bit0 du registre secondes = 0). */
    tickSeconds(n = 1): void {
        if ((this.regs[0] & 0x80) !== 0) return; // clock halt
        for (let i = 0; i < n; i++) this.advanceOneSecond();
    }

    getDateTime(): {
        seconds: number;
        minutes: number;
        hours: number;
        day: number;
        date: number;
        month: number;
        year: number;
    } {
        return {
            seconds: fromBcd(this.regs[0] & 0x7f),
            minutes: fromBcd(this.regs[1] & 0x7f),
            hours: fromBcd(this.regs[2] & 0x3f),
            day: fromBcd(this.regs[3] & 0x07),
            date: fromBcd(this.regs[4] & 0x3f),
            month: fromBcd(this.regs[5] & 0x1f),
            year: fromBcd(this.regs[6]),
        };
    }

    setDateTime(t: {
        seconds?: number;
        minutes?: number;
        hours?: number;
        day?: number;
        date?: number;
        month?: number;
        year?: number;
    }): void {
        if (t.seconds !== undefined) this.regs[0] = toBcd(t.seconds) & 0x7f;
        if (t.minutes !== undefined) this.regs[1] = toBcd(t.minutes) & 0x7f;
        if (t.hours !== undefined) this.regs[2] = toBcd(t.hours) & 0x3f;
        if (t.day !== undefined) this.regs[3] = toBcd(t.day) & 0x07;
        if (t.date !== undefined) this.regs[4] = toBcd(t.date) & 0x3f;
        if (t.month !== undefined) this.regs[5] = toBcd(t.month) & 0x1f;
        if (t.year !== undefined) this.regs[6] = toBcd(t.year);
    }

    /** HH:MM:SS pour l’UI hôte. */
    get timeLabel(): string {
        const t = this.getDateTime();
        const p = (n: number) => String(n).padStart(2, "0");
        return `${p(t.hours)}:${p(t.minutes)}:${p(t.seconds)}`;
    }

    private advanceOneSecond(): void {
        let s = fromBcd(this.regs[0] & 0x7f) + 1;
        let m = fromBcd(this.regs[1] & 0x7f);
        let h = fromBcd(this.regs[2] & 0x3f);
        if (s >= 60) {
            s = 0;
            m += 1;
        }
        if (m >= 60) {
            m = 0;
            h += 1;
        }
        if (h >= 24) h = 0;
        this.regs[0] = toBcd(s);
        this.regs[1] = toBcd(m);
        this.regs[2] = toBcd(h);
    }
}
