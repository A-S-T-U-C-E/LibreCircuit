/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Exécution ATmega2560 (Mega) via avr8js — GPIO A–L + Timer0–5 + USART0–3.
 *
 * Socle pédagogique : digitalWrite D0–D53 / A0–A15, Serial/Serial1–3, delay, PWM timers.
 */
import {
    AVRTimer,
    AVRIOPort,
    AVRUSART,
    AVRADC,
    AVRTWI,
    AVRSPI,
    CPU,
    avrInstruction,
    portAConfig,
    portBConfig,
    portCConfig,
    portDConfig,
    portEConfig,
    portFConfig,
    portGConfig,
    portHConfig,
    portJConfig,
    portKConfig,
    portLConfig,
    twiConfig,
    spiConfig,
} from "avr8js";
import { installSignedDifferentialAdc } from "./mega-adc-signed.js";
import {
    megaAdcConfig,
    megaTimer0Config,
    megaTimer1Config,
    megaTimer2Config,
    megaTimer3Config,
    megaTimer4Config,
    megaTimer5Config,
    megaUsart0Config,
    megaUsart1Config,
    megaUsart2Config,
    megaUsart3Config,
} from "./avr-mega-configs.js";
import type { AvrGpioPortName } from "./avr-gpio-port.js";
import { I2cBusHandler } from "./bus/i2c-bus.js";
import { SpiBusRouter } from "./bus/spi-bus.js";
import { BusDeviceRegistry } from "./bus/registry.js";
import { parseAvrHex } from "./intel-hex.js";
import { MicroTaskScheduler } from "./micro-task-scheduler.js";

/** Flash ATmega2560 : 256 KiB = 128K mots. */
const FLASH_WORDS = 0x20000;
/** SRAM ATmega2560 : 8 KiB. */
const SRAM_BYTES = 8192;

/** Canal USART Mega (Serial = 0 … Serial3 = 3). */
export type MegaUsartChannel = 0 | 1 | 2 | 3;

/**
 * Runner ATmega2560 (Arduino Mega).
 * API alignée sur {@link AVRRunner} pour l’hôte (execute / pause / bus / ports).
 */
export class MegaAvrRunner {
    readonly program: Uint16Array;
    readonly cpu: CPU;
    readonly timer0: AVRTimer;
    readonly timer1: AVRTimer;
    readonly timer2: AVRTimer;
    readonly timer3: AVRTimer;
    readonly timer4: AVRTimer;
    readonly timer5: AVRTimer;
    readonly ports: Record<AvrGpioPortName, AVRIOPort>;
    readonly portA: AVRIOPort;
    readonly portB: AVRIOPort;
    readonly portC: AVRIOPort;
    readonly portD: AVRIOPort;
    readonly portE: AVRIOPort;
    readonly portF: AVRIOPort;
    readonly portG: AVRIOPort;
    readonly portH: AVRIOPort;
    readonly portJ: AVRIOPort;
    readonly portK: AVRIOPort;
    readonly portL: AVRIOPort;
    /** USART0 (Serial). */
    readonly usart: AVRUSART;
    readonly usart1: AVRUSART;
    readonly usart2: AVRUSART;
    readonly usart3: AVRUSART;
    readonly adc: AVRADC;
    readonly twi: AVRTWI;
    readonly spi: AVRSPI;
    readonly bus: BusDeviceRegistry;
    readonly speed = 16e6;
    readonly cyclesPerUs = 16;
    readonly workUnitCycles = Math.floor(16e6 / 60);
    readonly taskScheduler = new MicroTaskScheduler();
    /** Distingue ce runner du 328P. */
    readonly mcu = "atmega2560" as const;

    /**
     * TX USART0 (compat AVRRunner). Les canaux 1–3 ont aussi leurs callbacks ;
     * sans callback dédié, le TX est redirigé ici avec préfixe `[Sn]`.
     */
    onSerialTransmit: ((chunk: string) => void) | null = null;
    onSerial1Transmit: ((chunk: string) => void) | null = null;
    onSerial2Transmit: ((chunk: string) => void) | null = null;
    onSerial3Transmit: ((chunk: string) => void) | null = null;

    private tickCallback: ((cpu: CPU) => void) | null = null;
    private syncWallMs = 0;
    private syncCpuCycles = 0;
    private throttleTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(hex: string) {
        const { data } = parseAvrHex(hex);
        this.program = new Uint16Array(FLASH_WORDS);
        const words = new Uint16Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 2));
        this.program.set(words.subarray(0, FLASH_WORDS));

        this.cpu = new CPU(this.program, SRAM_BYTES);
        this.timer0 = new AVRTimer(this.cpu, megaTimer0Config);
        this.timer1 = new AVRTimer(this.cpu, megaTimer1Config);
        this.timer2 = new AVRTimer(this.cpu, megaTimer2Config);
        this.timer3 = new AVRTimer(this.cpu, megaTimer3Config);
        this.timer4 = new AVRTimer(this.cpu, megaTimer4Config);
        this.timer5 = new AVRTimer(this.cpu, megaTimer5Config);

        this.portA = new AVRIOPort(this.cpu, portAConfig);
        this.portB = new AVRIOPort(this.cpu, portBConfig);
        this.portC = new AVRIOPort(this.cpu, portCConfig);
        this.portD = new AVRIOPort(this.cpu, portDConfig);
        this.portE = new AVRIOPort(this.cpu, portEConfig);
        this.portF = new AVRIOPort(this.cpu, portFConfig);
        this.portG = new AVRIOPort(this.cpu, portGConfig);
        this.portH = new AVRIOPort(this.cpu, portHConfig);
        this.portJ = new AVRIOPort(this.cpu, portJConfig);
        this.portK = new AVRIOPort(this.cpu, portKConfig);
        this.portL = new AVRIOPort(this.cpu, portLConfig);
        this.ports = {
            A: this.portA,
            B: this.portB,
            C: this.portC,
            D: this.portD,
            E: this.portE,
            F: this.portF,
            G: this.portG,
            H: this.portH,
            J: this.portJ,
            K: this.portK,
            L: this.portL,
        };

        this.usart = new AVRUSART(this.cpu, megaUsart0Config, this.speed);
        this.usart1 = new AVRUSART(this.cpu, megaUsart1Config, this.speed);
        this.usart2 = new AVRUSART(this.cpu, megaUsart2Config, this.speed);
        this.usart3 = new AVRUSART(this.cpu, megaUsart3Config, this.speed);
        this.adc = new AVRADC(this.cpu, megaAdcConfig);
        // Différentiel Mega : complément à 2 (−512…511), pas le clamp 0…1023 d’avr8js.
        installSignedDifferentialAdc(this.adc, this.cpu);
        this.twi = new AVRTWI(this.cpu, twiConfig, this.speed);
        this.spi = new AVRSPI(this.cpu, spiConfig, this.speed);
        const i2c = new I2cBusHandler(this.twi);
        this.twi.eventHandler = i2c;
        this.bus = new BusDeviceRegistry(i2c, new SpiBusRouter(this.spi));

        this.usart.onByteTransmit = (value) => {
            this.onSerialTransmit?.(String.fromCharCode(value));
        };
        this.wireExtraUsart(this.usart1, 1, () => this.onSerial1Transmit);
        this.wireExtraUsart(this.usart2, 2, () => this.onSerial2Transmit);
        this.wireExtraUsart(this.usart3, 3, () => this.onSerial3Transmit);

        this.taskScheduler.start();
    }

    private wireExtraUsart(
        uart: AVRUSART,
        channel: 1 | 2 | 3,
        dedicated: () => ((chunk: string) => void) | null,
    ): void {
        uart.onByteTransmit = (value) => {
            const ch = String.fromCharCode(value);
            const fn = dedicated();
            if (fn) {
                fn(ch);
                return;
            }
            this.onSerialTransmit?.(`[S${channel}]${ch}`);
        };
    }

    /** Port par nom (A–L). */
    portByName(name: AvrGpioPortName): AVRIOPort {
        return this.ports[name];
    }

    /** USART par canal (0 = Serial … 3 = Serial3). */
    usartByChannel(channel: MegaUsartChannel = 0): AVRUSART {
        switch (channel) {
            case 1:
                return this.usart1;
            case 2:
                return this.usart2;
            case 3:
                return this.usart3;
            default:
                return this.usart;
        }
    }

    /** Écrit sur Serial (USART0) — compat AVRRunner. */
    writeSerial(text: string): number {
        return this.writeSerialChannel(text, 0);
    }

    /** Écrit sur SerialN (0–3). */
    writeSerialChannel(text: string, channel: MegaUsartChannel = 0): number {
        const uart = this.usartByChannel(channel);
        let accepted = 0;
        for (let i = 0; i < text.length; i++) {
            const ok = uart.writeByte(text.charCodeAt(i) & 0xff);
            if (ok === false) break;
            accepted += 1;
        }
        return accepted;
    }

    execute(callback: (cpu: CPU) => void): void {
        this.tickCallback = callback;
        if (this.taskScheduler.stopped) this.taskScheduler.start();
        this.resetTimingSync();
        this.scheduleNext();
    }

    stepInstructions(count = 1): void {
        const n = Math.max(1, Math.floor(count));
        this.freezeForStep();
        for (let i = 0; i < n; i++) {
            avrInstruction(this.cpu);
            this.cpu.tick();
        }
    }

    stepMilliseconds(ms = 1): void {
        const cycles = Math.max(1, Math.floor((this.speed * Math.max(0, ms)) / 1000));
        this.stepCycles(cycles);
    }

    stepCycles(cycles: number): void {
        const budget = Math.max(1, Math.floor(cycles));
        this.freezeForStep();
        const target = this.cpu.cycles + budget;
        while (this.cpu.cycles < target) {
            avrInstruction(this.cpu);
            this.cpu.tick();
        }
    }

    private freezeForStep(): void {
        this.clearThrottleTimer();
        if (!this.taskScheduler.stopped) this.taskScheduler.stop();
    }

    private resetTimingSync(): void {
        this.clearThrottleTimer();
        this.syncWallMs = performance.now();
        this.syncCpuCycles = this.cpu.cycles;
    }

    private clearThrottleTimer(): void {
        if (this.throttleTimer !== undefined) {
            clearTimeout(this.throttleTimer);
            this.throttleTimer = undefined;
        }
    }

    private scheduleNext(): void {
        const callback = this.tickCallback;
        if (!callback || this.taskScheduler.stopped) return;

        const cyclesToRun = this.cpu.cycles + this.workUnitCycles;
        while (this.cpu.cycles < cyclesToRun) {
            avrInstruction(this.cpu);
            this.cpu.tick();
        }
        callback(this.cpu);

        const wallNow = performance.now();
        const simulatedMs = ((this.cpu.cycles - this.syncCpuCycles) / this.speed) * 1000;
        const wallElapsedMs = wallNow - this.syncWallMs;
        const aheadMs = simulatedMs - wallElapsedMs;

        if (aheadMs > 4) {
            this.throttleTimer = setTimeout(() => {
                this.throttleTimer = undefined;
                this.syncWallMs = performance.now();
                this.syncCpuCycles = this.cpu.cycles;
                if (!this.taskScheduler.stopped && this.tickCallback) {
                    this.taskScheduler.postTask(() => this.scheduleNext());
                }
            }, aheadMs);
            return;
        }
        if (aheadMs < -50) {
            this.syncWallMs = wallNow;
            this.syncCpuCycles = this.cpu.cycles;
        }
        this.taskScheduler.postTask(() => this.scheduleNext());
    }

    set pause(pause: boolean) {
        if (pause && !this.pause) {
            this.clearThrottleTimer();
            this.taskScheduler.stop();
            return;
        }
        if (!pause && this.pause) {
            this.taskScheduler.start();
            this.resetTimingSync();
            if (this.tickCallback) this.scheduleNext();
        }
    }

    get pause(): boolean {
        return this.taskScheduler.stopped;
    }

    stop(): void {
        this.tickCallback = null;
        this.clearThrottleTimer();
        this.taskScheduler.stop();
    }
}

/** Type garde. */
export function isMegaAvrRunner(r: unknown): r is MegaAvrRunner {
    return Boolean(r && typeof r === "object" && (r as MegaAvrRunner).mcu === "atmega2560");
}
