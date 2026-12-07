/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Protocole de messages hôte ↔ worker de simulation multi-cartes.
 */
import type { AvrMcuKind } from "./emulator-manager.js";
import type { SimBoardPinSnapshot } from "./pin-snapshot.js";
import type { SimEventMap, SimEventName } from "./events.js";
import type {
    WorkerAttachI2cSpec,
    WorkerAttachNeoSpec,
    WorkerAttachSpiSpec,
    WorkerDeviceState,
} from "./sim-worker-devices.js";

/** Version du protocole (incrémenter si breaking). */
export const SIM_WORKER_PROTOCOL_VERSION = 1 as const;

/** Port minimal (Worker, MessagePort, mock de test). */
export type SimWorkerPort = {
    postMessage(message: unknown, transfer?: Transferable[]): void;
    addEventListener(
        type: "message",
        listener: (ev: MessageEvent) => void,
        options?: boolean | AddEventListenerOptions,
    ): void;
    removeEventListener(
        type: "message",
        listener: (ev: MessageEvent) => void,
        options?: boolean | EventListenerOptions,
    ): void;
    /** Démarre le port (MessagePort) si besoin. */
    start?: () => void;
    /** Worker uniquement. */
    terminate?: () => void;
};

/** Commandes hôte → worker. */
export type SimWorkerCommand =
    | { v: 1; type: "ping"; requestId: number }
    | {
          v: 1;
          type: "loadHex";
          boardId: string;
          hex: string;
          mcu?: AvrMcuKind;
      }
    | {
          v: 1;
          type: "loadUf2";
          boardId: string;
          /** Buffer UF2 (transférable). */
          uf2: ArrayBuffer;
      }
    | { v: 1; type: "loadRpHex"; boardId: string; hex: string }
    | { v: 1; type: "run" }
    | { v: 1; type: "stop" }
    | { v: 1; type: "setPaused"; paused: boolean }
    | { v: 1; type: "writeSerial"; text: string; boardId?: string }
    | { v: 1; type: "stepMs"; ms: number }
    | { v: 1; type: "stepInstructions"; count: number }
    | { v: 1; type: "getPinSnapshots"; requestId: number }
    | { v: 1; type: "attachProbe"; probeId: string; label?: string }
    | { v: 1; type: "detachProbe"; probeId: string }
    | {
          v: 1;
          type: "startSnapshotPush";
          /** Période ms (défaut 50). `0` = stop. */
          intervalMs?: number;
      }
    | { v: 1; type: "stopSnapshotPush" }
    | {
          v: 1;
          type: "setGpioInput";
          boardId: string;
          port: string;
          bit: number;
          high: boolean;
      }
    | {
          v: 1;
          type: "setAdcChannel";
          boardId: string;
          channel: number;
          volts: number;
      }
    | {
          v: 1;
          type: "setRpGpioInput";
          boardId: string;
          gpio: number;
          high: boolean;
      }
    | { v: 1; type: "attachBuiltinI2c"; spec: WorkerAttachI2cSpec }
    | { v: 1; type: "attachBuiltinSpi"; spec: WorkerAttachSpiSpec }
    | { v: 1; type: "attachBuiltinNeo"; spec: WorkerAttachNeoSpec }
    | {
          v: 1;
          type: "detachI2c";
          boardId: string;
          address: number;
      }
    | {
          v: 1;
          type: "detachSpi";
          boardId: string;
          deviceId: string;
      }
    | {
          v: 1;
          type: "detachNeo";
          boardId: string;
          deviceId: string;
      }
    | {
          v: 1;
          type: "setIliDc";
          boardId: string;
          deviceId: string;
          data: boolean;
      }
    | { v: 1; type: "dispose" };

/** Réponses / événements worker → hôte. */
export type SimWorkerReply =
    | { v: 1; type: "ready" }
    | { v: 1; type: "pong"; requestId: number }
    | { v: 1; type: "error"; message: string; requestId?: number }
    | {
          v: 1;
          type: "event";
          event: SimEventName;
          payload: SimEventMap[SimEventName];
      }
    | {
          v: 1;
          type: "pinSnapshots";
          requestId: number;
          snapshots: SimBoardPinSnapshot[];
      }
    /** Push périodique (bridge overlays hôte). */
    | {
          v: 1;
          type: "pinSnapshotsPush";
          snapshots: SimBoardPinSnapshot[];
      }
    | {
          v: 1;
          type: "deviceStatePush";
          states: WorkerDeviceState[];
      }
    | { v: 1; type: "writeSerialResult"; accepted: number }
    | { v: 1; type: "attachResult"; ok: boolean };

export function isSimWorkerCommand(msg: unknown): msg is SimWorkerCommand {
    return (
        Boolean(msg) &&
        typeof msg === "object" &&
        (msg as SimWorkerCommand).v === 1 &&
        typeof (msg as SimWorkerCommand).type === "string"
    );
}

export function isSimWorkerReply(msg: unknown): msg is SimWorkerReply {
    return (
        Boolean(msg) &&
        typeof msg === "object" &&
        (msg as SimWorkerReply).v === 1 &&
        typeof (msg as SimWorkerReply).type === "string"
    );
}
