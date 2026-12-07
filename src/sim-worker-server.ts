/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Côté worker : {@link EmulatorManager} + devices bus + snapshots / états UI.
 */
import type { AvrGpioPortName } from "./avr-gpio-port.js";
import { EmulatorManager } from "./emulator-manager.js";
import type { SimEventMap, SimEventName } from "./events.js";
import { WorkerDeviceRegistry } from "./sim-worker-devices.js";
import {
    isSimWorkerCommand,
    type SimWorkerCommand,
    type SimWorkerPort,
    type SimWorkerReply,
} from "./sim-worker-protocol.js";

const GPIO_FLUSH_MS = 33;
const DEFAULT_SNAPSHOT_MS = 50;

export type BindSimWorkerServerOptions = {
    manager?: EmulatorManager;
    gpioCoalesceMs?: number;
    devices?: WorkerDeviceRegistry;
};

/**
 * Branche un {@link EmulatorManager} sur un port worker / MessagePort.
 * @returns Fonction de dispose.
 */
export function bindSimWorkerServer(
    port: SimWorkerPort,
    options?: BindSimWorkerServerOptions,
): () => void {
    const manager = options?.manager ?? new EmulatorManager();
    const devices = options?.devices ?? new WorkerDeviceRegistry();
    const coalesceMs = options?.gpioCoalesceMs ?? GPIO_FLUSH_MS;
    const unsubs: Array<() => void> = [];
    let disposed = false;
    let snapshotTimer: ReturnType<typeof setInterval> | undefined;

    const post = (msg: SimWorkerReply, transfer?: Transferable[]) => {
        if (disposed) return;
        if (transfer?.length) port.postMessage(msg, transfer);
        else port.postMessage(msg);
    };

    const gpioPending = new Map<string, SimEventMap["gpio"]>();
    let gpioTimer: ReturnType<typeof setTimeout> | undefined;

    const flushGpio = () => {
        gpioTimer = undefined;
        for (const payload of gpioPending.values()) {
            post({ v: 1, type: "event", event: "gpio", payload });
        }
        gpioPending.clear();
    };

    const forwardEvent = <K extends SimEventName>(event: K, payload: SimEventMap[K]) => {
        if (event === "gpio") {
            const g = payload as SimEventMap["gpio"];
            gpioPending.set(`${g.boardId}:${g.portName}`, g);
            if (gpioTimer === undefined) {
                gpioTimer = setTimeout(flushGpio, coalesceMs);
            }
            return;
        }
        post({ v: 1, type: "event", event, payload });
    };

    for (const name of ["serial", "gpio", "fault", "lifecycle", "probe"] as SimEventName[]) {
        unsubs.push(manager.events.on(name, (payload) => forwardEvent(name, payload)));
    }

    const pushDeviceStates = () => {
        const states = devices.collectStates();
        if (states.length === 0) return;
        const transfer: Transferable[] = [];
        for (const s of states) {
            if (s.kind === "ssd1306") {
                transfer.push(s.framebuffer.buffer as ArrayBuffer);
            }
            if (s.kind === "ili9341") {
                transfer.push(s.pixels.buffer as ArrayBuffer);
            }
        }
        post({ v: 1, type: "deviceStatePush", states }, transfer);
    };

    const stopSnapshotPush = () => {
        if (snapshotTimer !== undefined) {
            clearInterval(snapshotTimer);
            snapshotTimer = undefined;
        }
    };

    const startSnapshotPush = (intervalMs: number) => {
        stopSnapshotPush();
        if (intervalMs <= 0) return;
        snapshotTimer = setInterval(() => {
            post({
                v: 1,
                type: "pinSnapshotsPush",
                snapshots: manager.getPinSnapshots(),
            });
            pushDeviceStates();
        }, intervalMs);
    };

    const onMessage = (ev: MessageEvent) => {
        const data = ev.data;
        if (!isSimWorkerCommand(data)) return;
        try {
            handleCommand(manager, devices, data, post, startSnapshotPush, stopSnapshotPush);
        } catch (err) {
            post({
                v: 1,
                type: "error",
                message: err instanceof Error ? err.message : String(err),
                requestId: "requestId" in data ? (data as { requestId?: number }).requestId : undefined,
            });
        }
    };

    port.addEventListener("message", onMessage);
    port.start?.();
    post({ v: 1, type: "ready" });

    return () => {
        if (disposed) return;
        disposed = true;
        stopSnapshotPush();
        if (gpioTimer !== undefined) clearTimeout(gpioTimer);
        for (const off of unsubs) off();
        port.removeEventListener("message", onMessage);
        devices.clear();
        manager.stop();
        manager.events.clear();
    };
}

function handleCommand(
    manager: EmulatorManager,
    devices: WorkerDeviceRegistry,
    cmd: SimWorkerCommand,
    post: (msg: SimWorkerReply) => void,
    startSnapshotPush: (ms: number) => void,
    stopSnapshotPush: () => void,
): void {
    switch (cmd.type) {
        case "ping":
            post({ v: 1, type: "pong", requestId: cmd.requestId });
            return;
        case "loadHex":
            manager.loadCodeForBoard(cmd.boardId, cmd.hex, cmd.mcu ? { mcu: cmd.mcu } : undefined);
            return;
        case "loadUf2":
            manager.loadUf2ForBoard(cmd.boardId, new Uint8Array(cmd.uf2));
            return;
        case "loadRpHex":
            manager.loadRp2040HexForBoard(cmd.boardId, cmd.hex);
            return;
        case "run":
            manager.run();
            return;
        case "stop":
            manager.stop();
            return;
        case "setPaused":
            manager.setPaused(cmd.paused);
            return;
        case "writeSerial": {
            const accepted = manager.writeSerial(cmd.text, cmd.boardId);
            post({ v: 1, type: "writeSerialResult", accepted });
            return;
        }
        case "stepMs":
            manager.stepMilliseconds(cmd.ms);
            return;
        case "stepInstructions":
            manager.stepInstructions(cmd.count);
            return;
        case "getPinSnapshots":
            post({
                v: 1,
                type: "pinSnapshots",
                requestId: cmd.requestId,
                snapshots: manager.getPinSnapshots(),
            });
            return;
        case "attachProbe":
            manager.probes.attach(cmd.probeId, cmd.label);
            return;
        case "detachProbe":
            manager.probes.detach(cmd.probeId);
            return;
        case "startSnapshotPush":
            startSnapshotPush(cmd.intervalMs ?? DEFAULT_SNAPSHOT_MS);
            return;
        case "stopSnapshotPush":
            stopSnapshotPush();
            return;
        case "setGpioInput":
            manager.setGpioInput(
                cmd.boardId,
                cmd.port as AvrGpioPortName,
                cmd.bit,
                cmd.high,
            );
            return;
        case "setAdcChannel":
            manager.setAdcChannel(cmd.boardId, cmd.channel, cmd.volts);
            return;
        case "setRpGpioInput":
            manager.setRpGpioInput(cmd.boardId, cmd.gpio, cmd.high);
            return;
        case "attachBuiltinI2c":
            post({ v: 1, type: "attachResult", ok: devices.attachI2c(manager, cmd.spec) });
            return;
        case "attachBuiltinSpi":
            post({ v: 1, type: "attachResult", ok: devices.attachSpi(manager, cmd.spec) });
            return;
        case "attachBuiltinNeo":
            post({ v: 1, type: "attachResult", ok: devices.attachNeopixel(manager, cmd.spec) });
            return;
        case "detachI2c":
            devices.detachI2c(manager, cmd.boardId, cmd.address);
            return;
        case "detachSpi":
            devices.detachSpi(manager, cmd.boardId, cmd.deviceId);
            return;
        case "detachNeo":
            devices.detachNeopixel(cmd.boardId, cmd.deviceId);
            return;
        case "setIliDc":
            devices.setIliDc(cmd.boardId, cmd.deviceId, cmd.data);
            return;
        case "dispose":
            stopSnapshotPush();
            devices.clear();
            manager.stop();
            return;
        default: {
            const _exhaustive: never = cmd;
            void _exhaustive;
        }
    }
}
