/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Client hôte pour piloter la simu dans un Worker / MessagePort.
 *
 * ```ts
 * const worker = new Worker(new URL("./sim.worker.js", import.meta.url), { type: "module" });
 * const client = new SimWorkerClient(worker);
 * await client.whenReady();
 * client.loadCodeForBoard("uno-1", hex);
 * client.events.on("serial", (e) => console.log(e.chunk));
 * client.run();
 * ```
 */
import type { AvrMcuKind } from "./emulator-manager.js";
import { SimEventBus } from "./events.js";
import type { SimBoardPinSnapshot } from "./pin-snapshot.js";
import type {
    WorkerAttachI2cSpec,
    WorkerAttachNeoSpec,
    WorkerAttachSpiSpec,
    WorkerDeviceState,
} from "./sim-worker-devices.js";
import {
    isSimWorkerReply,
    type SimWorkerCommand,
    type SimWorkerPort,
} from "./sim-worker-protocol.js";

type Pending = {
    resolve: (value: unknown) => void;
    reject: (err: Error) => void;
};

type SnapshotPushListener = (snapshots: SimBoardPinSnapshot[]) => void;
type DeviceStateListener = (states: WorkerDeviceState[]) => void;

/**
 * Façade thread UI : commandes vers le worker + bus d’événements local.
 */
export class SimWorkerClient {
    /** Miroir des événements worker (serial, gpio, fault, lifecycle, probe). */
    readonly events = new SimEventBus();
    private readonly port: SimWorkerPort;
    private readonly pending = new Map<number, Pending>();
    private readonly snapshotListeners = new Set<SnapshotPushListener>();
    private readonly deviceStateListeners = new Set<DeviceStateListener>();
    private reqId = 1;
    private ready = false;
    private readyWaiters: Array<() => void> = [];
    private disposed = false;
    private readonly onMessage: (ev: MessageEvent) => void;

    constructor(port: SimWorkerPort) {
        this.port = port;
        this.onMessage = (ev: MessageEvent) => this.handleReply(ev.data);
        port.addEventListener("message", this.onMessage);
        port.start?.();
    }

    /** Résout dès le message `ready` du worker. */
    whenReady(): Promise<void> {
        if (this.ready) return Promise.resolve();
        return new Promise((resolve) => {
            this.readyWaiters.push(resolve);
        });
    }

    loadCodeForBoard(boardId: string, hex: string, options?: { mcu?: AvrMcuKind }): void {
        this.send({
            v: 1,
            type: "loadHex",
            boardId,
            hex,
            mcu: options?.mcu,
        });
    }

    loadUf2ForBoard(boardId: string, uf2: Uint8Array): void {
        const copy = Uint8Array.from(uf2).buffer as ArrayBuffer;
        this.send({ v: 1, type: "loadUf2", boardId, uf2: copy }, [copy]);
    }

    loadRp2040HexForBoard(boardId: string, hex: string): void {
        this.send({ v: 1, type: "loadRpHex", boardId, hex });
    }

    run(): void {
        this.send({ v: 1, type: "run" });
    }

    stop(): void {
        this.send({ v: 1, type: "stop" });
    }

    setPaused(paused: boolean): void {
        this.send({ v: 1, type: "setPaused", paused });
    }

    writeSerial(text: string, boardId?: string): void {
        this.send({ v: 1, type: "writeSerial", text, boardId });
    }

    stepMilliseconds(ms = 1): void {
        this.send({ v: 1, type: "stepMs", ms });
    }

    stepInstructions(count = 1): void {
        this.send({ v: 1, type: "stepInstructions", count });
    }

    attachProbe(probeId: string, label?: string): void {
        this.send({ v: 1, type: "attachProbe", probeId, label });
    }

    detachProbe(probeId: string): void {
        this.send({ v: 1, type: "detachProbe", probeId });
    }

    /** Démarre le push périodique de snapshots (bridge overlays). */
    startSnapshotPush(intervalMs = 50): void {
        this.send({ v: 1, type: "startSnapshotPush", intervalMs });
    }

    stopSnapshotPush(): void {
        this.send({ v: 1, type: "stopSnapshotPush" });
    }

    /** Abonnement aux snapshots poussés par le worker. */
    onPinSnapshots(listener: SnapshotPushListener): () => void {
        this.snapshotListeners.add(listener);
        return () => {
            this.snapshotListeners.delete(listener);
        };
    }

    setGpioInput(boardId: string, port: string, bit: number, high: boolean): void {
        this.send({ v: 1, type: "setGpioInput", boardId, port, bit, high });
    }

    setAdcChannel(boardId: string, channel: number, volts: number): void {
        this.send({ v: 1, type: "setAdcChannel", boardId, channel, volts });
    }

    setRpGpioInput(boardId: string, gpio: number, high: boolean): void {
        this.send({ v: 1, type: "setRpGpioInput", boardId, gpio, high });
    }

    attachBuiltinI2c(spec: WorkerAttachI2cSpec): void {
        this.send({ v: 1, type: "attachBuiltinI2c", spec });
    }

    attachBuiltinSpi(spec: WorkerAttachSpiSpec): void {
        this.send({ v: 1, type: "attachBuiltinSpi", spec });
    }

    attachBuiltinNeo(spec: WorkerAttachNeoSpec): void {
        this.send({ v: 1, type: "attachBuiltinNeo", spec });
    }

    detachI2c(boardId: string, address: number): void {
        this.send({ v: 1, type: "detachI2c", boardId, address });
    }

    detachSpi(boardId: string, deviceId: string): void {
        this.send({ v: 1, type: "detachSpi", boardId, deviceId });
    }

    detachNeo(boardId: string, deviceId: string): void {
        this.send({ v: 1, type: "detachNeo", boardId, deviceId });
    }

    setIliDc(boardId: string, deviceId: string, data: boolean): void {
        this.send({ v: 1, type: "setIliDc", boardId, deviceId, data });
    }

    onDeviceState(listener: DeviceStateListener): () => void {
        this.deviceStateListeners.add(listener);
        return () => {
            this.deviceStateListeners.delete(listener);
        };
    }

    /** Demande les snapshots GPIO/ADC (aller-retour asynchrone). */
    getPinSnapshots(): Promise<SimBoardPinSnapshot[]> {
        const requestId = this.nextId();
        return this.request(requestId, () => {
            this.send({ v: 1, type: "getPinSnapshots", requestId });
        }) as Promise<SimBoardPinSnapshot[]>;
    }

    /** Ping de santé du worker. */
    ping(): Promise<void> {
        const requestId = this.nextId();
        return this.request(requestId, () => {
            this.send({ v: 1, type: "ping", requestId });
        }).then(() => undefined);
    }

    /** Coupe l’écoute et envoie `dispose` (n’appelle pas `terminate`). */
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        try {
            this.send({ v: 1, type: "dispose" });
        } catch {
            /* port déjà fermé */
        }
        this.port.removeEventListener("message", this.onMessage);
        for (const [, p] of this.pending) {
            p.reject(new Error("SimWorkerClient disposed"));
        }
        this.pending.clear();
        this.snapshotListeners.clear();
        this.deviceStateListeners.clear();
        this.events.clear();
    }

    /** Termine le Worker s’il expose `terminate`. */
    terminate(): void {
        this.dispose();
        this.port.terminate?.();
    }

    private nextId(): number {
        const id = this.reqId;
        this.reqId += 1;
        return id;
    }

    private send(cmd: SimWorkerCommand, transfer?: Transferable[]): void {
        if (this.disposed) throw new Error("SimWorkerClient disposed");
        if (transfer?.length) this.port.postMessage(cmd, transfer);
        else this.port.postMessage(cmd);
    }

    private request(requestId: number, send: () => void): Promise<unknown> {
        return new Promise((resolve, reject) => {
            this.pending.set(requestId, { resolve, reject });
            try {
                send();
            } catch (err) {
                this.pending.delete(requestId);
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        });
    }

    private handleReply(data: unknown): void {
        if (!isSimWorkerReply(data)) return;
        switch (data.type) {
            case "ready":
                this.ready = true;
                for (const w of this.readyWaiters) w();
                this.readyWaiters = [];
                return;
            case "pong": {
                const p = this.pending.get(data.requestId);
                if (p) {
                    this.pending.delete(data.requestId);
                    p.resolve(undefined);
                }
                return;
            }
            case "pinSnapshots": {
                const p = this.pending.get(data.requestId);
                if (p) {
                    this.pending.delete(data.requestId);
                    p.resolve(data.snapshots);
                }
                return;
            }
            case "pinSnapshotsPush":
                for (const fn of [...this.snapshotListeners]) {
                    fn(data.snapshots);
                }
                return;
            case "deviceStatePush":
                for (const fn of [...this.deviceStateListeners]) {
                    fn(data.states);
                }
                return;
            case "attachResult":
                return;
            case "event":
                this.events.emit(data.event, data.payload);
                return;
            case "error": {
                if (data.requestId !== undefined) {
                    const p = this.pending.get(data.requestId);
                    if (p) {
                        this.pending.delete(data.requestId);
                        p.reject(new Error(data.message));
                        return;
                    }
                }
                this.events.emit("fault", {
                    code: "worker-error",
                    message: data.message,
                });
                return;
            }
            case "writeSerialResult":
                return;
            default: {
                const _exhaustive: never = data;
                void _exhaustive;
            }
        }
    }
}
