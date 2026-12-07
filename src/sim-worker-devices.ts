/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Fabrique de périphériques bus / NeoPixel sérialisables pour le worker.
 */
import { PinState } from "avr8js";
import type { AttachI2cOptions, AttachSpiOptions, BusIndex } from "./attach-options.js";
import type { AvrGpioPortName } from "./avr-gpio-port.js";
import type { EmulatorManager } from "./emulator-manager.js";
import { isMegaAvrRunner } from "./mega-avr-runner.js";
import { Ili9341SpiDevice } from "./bus/devices/ili9341.js";
import { Lcd1602I2cDevice } from "./bus/devices/lcd1602-i2c.js";
import { SdCardSpiDevice } from "./bus/devices/sd-card.js";
import { Ssd1306Device } from "./bus/devices/ssd1306.js";
import type { I2cDevice, SpiDevice } from "./bus/types.js";
import { Ws2812Decoder, type Rgb8, type Ws2812ColorOrder } from "./ws2812.js";

export type WorkerI2cKind = "lcd1602" | "ssd1306";
export type WorkerSpiKind = "sd" | "ili9341";

export type WorkerAttachNeoSpec = {
    boardId: string;
    deviceId: string;
    port: AvrGpioPortName;
    bit: number;
    count: number;
    cyclesPerUs?: number;
    order?: Ws2812ColorOrder;
};

export type WorkerAttachI2cSpec = {
    boardId: string;
    kind: WorkerI2cKind;
    address: number;
    bus?: BusIndex;
    cols?: number;
    rows?: number;
    width?: number;
    height?: number;
};

export type WorkerAttachSpiSpec = {
    boardId: string;
    kind: WorkerSpiKind;
    deviceId: string;
    bus?: BusIndex;
    select?: boolean;
    cs?: AttachSpiOptions["cs"];
    activeLow?: boolean;
    blockCount?: number;
    width?: number;
    height?: number;
};

export type WorkerDeviceState =
    | {
          kind: "lcd1602";
          boardId: string;
          address: number;
          lines: string[];
          backlight: boolean;
      }
    | {
          kind: "ssd1306";
          boardId: string;
          address: number;
          width: number;
          height: number;
          displayOn: boolean;
          /** Framebuffer page-mode (copie). */
          framebuffer: Uint8Array;
      }
    | {
          kind: "ili9341";
          boardId: string;
          deviceId: string;
          width: number;
          height: number;
          displayOn: boolean;
          /** RGB565 row-major. */
          pixels: Uint16Array;
      }
    | {
          kind: "sd";
          boardId: string;
          deviceId: string;
          ready: boolean;
          blockCount: number;
      }
    | {
          kind: "neopixel";
          boardId: string;
          deviceId: string;
          colors: Rgb8[];
      };

type Tracked =
    | { bus: "i2c"; boardId: string; address: number; device: I2cDevice; kind: WorkerI2cKind }
    | { bus: "spi"; boardId: string; deviceId: string; device: SpiDevice; kind: WorkerSpiKind };

type NeoTracked = {
    boardId: string;
    deviceId: string;
    port: AvrGpioPortName;
    bit: number;
    decoder: Ws2812Decoder;
    removeListener: () => void;
    dirty: boolean;
};

/**
 * Registre des devices créés dans le worker (pour push d’état UI).
 */
export class WorkerDeviceRegistry {
    private readonly tracked: Tracked[] = [];
    private readonly neos: NeoTracked[] = [];

    attachI2c(manager: EmulatorManager, spec: WorkerAttachI2cSpec): boolean {
        const device = createI2cDevice(spec);
        const ok = manager.attachI2cDevice(spec.boardId, device, {
            bus: spec.bus,
        } satisfies AttachI2cOptions);
        if (!ok) return false;
        this.tracked.push({
            bus: "i2c",
            boardId: spec.boardId,
            address: device.address,
            device,
            kind: spec.kind,
        });
        return true;
    }

    attachSpi(manager: EmulatorManager, spec: WorkerAttachSpiSpec): boolean {
        const device = createSpiDevice(spec);
        const ok = manager.attachSpiDevice(spec.boardId, device, {
            select: spec.select,
            bus: spec.bus,
            cs: spec.cs,
            activeLow: spec.activeLow,
        });
        if (!ok) return false;
        this.tracked.push({
            bus: "spi",
            boardId: spec.boardId,
            deviceId: device.id,
            device,
            kind: spec.kind,
        });
        return true;
    }

    detachI2c(manager: EmulatorManager, boardId: string, address: number): void {
        const avr = manager.getRunner(boardId);
        avr?.bus.detachI2c(address);
        const rp = manager.getRp2040Runner(boardId);
        rp?.bus.detachI2c(address);
        rp?.bus1.detachI2c(address);
        for (let i = this.tracked.length - 1; i >= 0; i--) {
            const t = this.tracked[i];
            if (t.bus === "i2c" && t.boardId === boardId && t.address === address) {
                this.tracked.splice(i, 1);
            }
        }
    }

    detachSpi(manager: EmulatorManager, boardId: string, deviceId: string): void {
        const avr = manager.getRunner(boardId);
        avr?.bus.detachSpi(deviceId);
        const rp = manager.getRp2040Runner(boardId);
        rp?.bus.detachSpi(deviceId);
        rp?.bus1.detachSpi(deviceId);
        for (let i = this.tracked.length - 1; i >= 0; i--) {
            const t = this.tracked[i];
            if (t.bus === "spi" && t.boardId === boardId && t.deviceId === deviceId) {
                this.tracked.splice(i, 1);
            }
        }
    }

    /** DC ILI9341 (hôte → worker). */
    setIliDc(boardId: string, deviceId: string, data: boolean): boolean {
        for (const t of this.tracked) {
            if (t.bus !== "spi" || t.boardId !== boardId || t.deviceId !== deviceId) continue;
            if (t.device instanceof Ili9341SpiDevice) {
                t.device.setDc(data);
                return true;
            }
        }
        return false;
    }

    /**
     * Attache un décodeur WS2812 sur une GPIO AVR (écoute des fronts).
     */
    attachNeopixel(manager: EmulatorManager, spec: WorkerAttachNeoSpec): boolean {
        const slotRunner = manager.getAvrRunnerOrLoading(spec.boardId);
        if (!slotRunner) return false;

        const port = isMegaAvrRunner(slotRunner)
            ? slotRunner.portByName(spec.port)
            : spec.port === "B"
              ? slotRunner.portB
              : spec.port === "C"
                ? slotRunner.portC
                : spec.port === "D"
                  ? slotRunner.portD
                  : undefined;
        if (!port) return false;

        this.detachNeopixel(spec.boardId, spec.deviceId);

        const decoder = new Ws2812Decoder(
            spec.count,
            spec.cyclesPerUs ?? slotRunner.cyclesPerUs,
            spec.order ?? "grb",
        );
        let lastHigh =
            port.pinState(spec.bit) === PinState.High ||
            port.pinState(spec.bit) === PinState.InputPullUp;

        const listener = () => {
            const st = port.pinState(spec.bit);
            const high = st === PinState.High || st === PinState.InputPullUp;
            if (high === lastHigh) return;
            lastHigh = high;
            decoder.edge(slotRunner.cpu.cycles, high);
            const neo = this.neos.find(
                (n) => n.boardId === spec.boardId && n.deviceId === spec.deviceId,
            );
            if (neo) neo.dirty = true;
        };
        port.addListener(listener);

        this.neos.push({
            boardId: spec.boardId,
            deviceId: spec.deviceId,
            port: spec.port,
            bit: spec.bit,
            decoder,
            removeListener: () => port.removeListener(listener),
            dirty: true,
        });
        return true;
    }

    detachNeopixel(boardId: string, deviceId: string): void {
        for (let i = this.neos.length - 1; i >= 0; i--) {
            const n = this.neos[i];
            if (n.boardId === boardId && n.deviceId === deviceId) {
                n.removeListener();
                this.neos.splice(i, 1);
            }
        }
    }

    collectStates(): WorkerDeviceState[] {
        const out: WorkerDeviceState[] = [];
        for (const t of this.tracked) {
            if (t.bus === "i2c" && t.device instanceof Lcd1602I2cDevice) {
                out.push({
                    kind: "lcd1602",
                    boardId: t.boardId,
                    address: t.address,
                    lines: [...t.device.lines],
                    backlight: t.device.backlight,
                });
            } else if (t.bus === "i2c" && t.device instanceof Ssd1306Device) {
                if (!t.device.isDirty) continue;
                out.push({
                    kind: "ssd1306",
                    boardId: t.boardId,
                    address: t.address,
                    width: t.device.width,
                    height: t.device.height,
                    displayOn: t.device.isDisplayOn,
                    framebuffer: t.device.framebuffer.slice(),
                });
                t.device.clearDirty();
            } else if (t.bus === "spi" && t.device instanceof Ili9341SpiDevice) {
                if (!t.device.isDirty) continue;
                out.push({
                    kind: "ili9341",
                    boardId: t.boardId,
                    deviceId: t.deviceId,
                    width: t.device.width,
                    height: t.device.height,
                    displayOn: t.device.displayOn,
                    pixels: t.device.pixels.slice(),
                });
                t.device.clearDirty();
            } else if (t.bus === "spi" && t.device instanceof SdCardSpiDevice) {
                out.push({
                    kind: "sd",
                    boardId: t.boardId,
                    deviceId: t.deviceId,
                    ready: t.device.ready,
                    blockCount: t.device.blockCount,
                });
            }
        }
        for (const n of this.neos) {
            if (!n.dirty) continue;
            n.decoder.flush();
            out.push({
                kind: "neopixel",
                boardId: n.boardId,
                deviceId: n.deviceId,
                colors: n.decoder.colors.map((c) => ({ r: c.r, g: c.g, b: c.b })),
            });
            n.dirty = false;
        }
        return out;
    }

    clear(): void {
        for (const n of this.neos) n.removeListener();
        this.neos.length = 0;
        this.tracked.length = 0;
    }
}

function createI2cDevice(spec: WorkerAttachI2cSpec): I2cDevice {
    switch (spec.kind) {
        case "lcd1602":
            return new Lcd1602I2cDevice(spec.address, spec.cols ?? 16, spec.rows ?? 2);
        case "ssd1306":
            return new Ssd1306Device(spec.address, spec.width ?? 128, spec.height ?? 64);
        default: {
            const _e: never = spec.kind;
            throw new Error(`I2C kind inconnu: ${_e}`);
        }
    }
}

function createSpiDevice(spec: WorkerAttachSpiSpec): SpiDevice {
    switch (spec.kind) {
        case "sd":
            return new SdCardSpiDevice(spec.deviceId, spec.blockCount ?? 64);
        case "ili9341":
            return new Ili9341SpiDevice(spec.deviceId, spec.width ?? 240, spec.height ?? 320);
        default: {
            const _e: never = spec.kind;
            throw new Error(`SPI kind inconnu: ${_e}`);
        }
    }
}
