/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2021, Clément Grennerat
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file API publique de simulation multi-MCU (AVR + RP2040).
 *
 * Responsabilités :
 * - Un runner par carte MCU (`figureId`) — AVR ou RP2040
 * - Exécution simultanée entrelacée (boucle d’événements)
 * - Listeners GPIO / série tagués + sondes (`ProbeRegistry`)
 */
import { PinState, type AVRIOPort } from "avr8js";
import {
    normalizeAttachSpiOptions,
    type AttachI2cOptions,
    type AttachSpiOptions,
    type BusIndex,
} from "./attach-options.js";
import type { AvrGpioPortName } from "./avr-gpio-port.js";
import { AVRRunner } from "./avr-runner.js";
import type { BoardKind } from "./board-kind.js";
import type { BusDeviceRegistry } from "./bus/registry.js";
import { SpiCsTracker, type SpiCsBinding } from "./bus/spi-cs.js";
import type { I2cDevice, SpiDevice } from "./bus/types.js";
import { compileToHex, type CompileResult } from "./compiler.js";
import { SimEventBus } from "./events.js";
import { resolveMegaAvrPin } from "./avr-mega-pins.js";
import { MegaAvrRunner, isMegaAvrRunner } from "./mega-avr-runner.js";
import {
    snapshotAvrBoardPins,
    snapshotBoardPins,
    type SimBoardPinSnapshot,
} from "./pin-snapshot.js";
import { ProbeRegistry, logicToVolts } from "./probes.js";
import { RP2040Runner } from "./rp2040-runner.js";

export type { AvrGpioPortName } from "./avr-gpio-port.js";

/** MCU AVR du slot. */
export type AvrMcuKind = "328p" | "2560";

/** Runner AVR (Uno/Nano 328P ou Mega 2560). */
export type AvrRunnerLike = AVRRunner | MegaAvrRunner;

/** Listener appelé à chaque changement d’état d’un port d’une carte. */
export type AvrGpioListener = (
    port: AVRIOPort,
    portName: AvrGpioPortName,
    figureId: string,
) => void;

/** Listener série (MCU → hôte), tagué par carte. */
export type AvrSerialListener = (chunk: string, figureId: string) => void;

/** Listener GPIO Pico (index bank0). */
export type RpGpioListener = (gpioIndex: number, high: boolean, figureId: string) => void;

/** Emplacement firmware / runner pour une instance MCU sur le canvas. */
type BoardSlot = {
    figureId: string;
    kind: BoardKind;
    /** Runner AVR prêt à démarrer (après compile/load), pas encore `run`. */
    loadingRunner?: AvrRunnerLike;
    /** Runner AVR actif (après `run`). */
    runner?: AvrRunnerLike;
    /** Runner déjà câblé avec les listeners GPIO AVR. */
    hardwareRunner?: AvrRunnerLike;
    loadingRp?: RP2040Runner;
    rp?: RP2040Runner;
    hardwareRp?: RP2040Runner;
    /**
     * Firmware exécuté hors UI (ex. `?worker=exclusive`) — pas de runner local.
     * Suffit pour `hasFirmware` / netlist bridge ; le CPU tourne dans le worker.
     */
    remoteFirmware?: boolean;
};

/**
 * Gestionnaire de simulation multi-cartes (sans UI).
 */
export class EmulatorManager {
    private readonly boards = new Map<string, BoardSlot>();
    private readonly gpioListeners = new Set<AvrGpioListener>();
    private readonly rpGpioListeners = new Set<RpGpioListener>();
    private readonly serialListeners = new Set<AvrSerialListener>();
    /** Suivi CS SPI par carte. */
    private readonly spiCsTrackers = new Map<string, SpiCsTracker>();
    private readonly spiCsBindings = new Map<string, SpiCsBinding[]>();
    /** deviceId → index de bus Pico (AVR = toujours 0). */
    private readonly spiDeviceBus = new Map<string, Map<string, BusIndex>>();
    /** Bus typé (série, gpio, lifecycle, fault, probe) pour les hôtes modernes. */
    readonly events = new SimEventBus();
    /** Sondes plotter (hôte peut `attach` / lire `samples`). */
    readonly probes = new ProbeRegistry();
    private probeSampleTimer: ReturnType<typeof setInterval> | undefined;
    /**
     * Compile un sketch sans le charger.
     * @param code - Source Arduino.
     */
    static async compileCode(code: string): Promise<CompileResult> {
        return compileToHex(code);
    }

    /**
     * Compile puis prépare un runner pour une carte (pas encore démarré).
     * @param figureId - Id draw2d de la figure MCU.
     * @param code - Source Arduino.
     * @param options - `mcu` / `fqbn` (Mega → `arduino:avr:mega`).
     */
    async compileAndLoadBoard(
        figureId: string,
        code: string,
        options?: { mcu?: AvrMcuKind; fqbn?: string },
    ): Promise<CompileResult> {
        const mcu = options?.mcu ?? "328p";
        const fqbn =
            options?.fqbn ??
            (mcu === "2560" ? "arduino:avr:mega" : undefined);
        const data = await compileToHex(code, fqbn ? { fqbn } : undefined);
        if (data.hex?.trim()) {
            this.loadCodeForBoard(figureId, data.hex, { mcu });
        } else {
            const slot = this.ensureSlot(figureId, "avr");
            slot.loadingRunner = undefined;
        }
        return data;
    }

    /**
     * @deprecated Préférer {@link compileAndLoadBoard}. Conserve un slot `"default"`.
     * @param code - Source Arduino.
     */
    async compileAndLoadCode(code: string): Promise<CompileResult> {
        return this.compileAndLoadBoard("default", code);
    }

    /**
     * Prépare un runner à partir d’un Intel HEX pour une carte.
     * @param figureId - Id draw2d de la figure MCU.
     * @param hexCode - Firmware Intel HEX.
     * @param options - `mcu: "2560"` pour Arduino Mega (sinon 328P).
     */
    loadCodeForBoard(
        figureId: string,
        hexCode: string,
        options?: { mcu?: AvrMcuKind },
    ): void {
        const slot = this.ensureSlot(figureId, "avr");
        slot.kind = "avr";
        slot.loadingRp = undefined;
        slot.rp = undefined;
        slot.loadingRunner =
            options?.mcu === "2560" ? new MegaAvrRunner(hexCode) : new AVRRunner(hexCode);
    }

    /**
     * @deprecated Préférer {@link loadCodeForBoard}.
     * @param hexCode - Firmware Intel HEX.
     */
    loadCode(hexCode: string): void {
        this.loadCodeForBoard("default", hexCode);
    }

    /**
     * Charge un UF2 Pico / RP2040 pour une carte.
     * @param figureId - Id draw2d.
     * @param uf2 - Contenu binaire UF2.
     */
    loadUf2ForBoard(figureId: string, uf2: Uint8Array): void {
        const slot = this.ensureSlot(figureId, "rp2040");
        slot.kind = "rp2040";
        slot.loadingRunner = undefined;
        slot.runner = undefined;
        const rp = new RP2040Runner();
        rp.loadUf2(uf2);
        slot.loadingRp = rp;
    }

    /**
     * Charge un Intel HEX dans la flash RP2040 (vecteur en tête de flash).
     */
    loadRp2040HexForBoard(figureId: string, hexCode: string): void {
        const slot = this.ensureSlot(figureId, "rp2040");
        slot.kind = "rp2040";
        slot.loadingRunner = undefined;
        slot.runner = undefined;
        const rp = new RP2040Runner();
        rp.loadIntelHex(hexCode);
        slot.loadingRp = rp;
    }

    /**
     * Démarre (ou redémarre) toutes les cartes qui ont un firmware chargé.
     * @throws Si aucune carte n’a de firmware.
     */
    run(): void {
        const runnable = [...this.boards.values()].filter(
            (s) => s.loadingRunner || s.runner || s.loadingRp || s.rp,
        );
        if (runnable.length === 0) {
            throw new Error("Aucun firmware chargé. Compilez au moins une carte d’abord.");
        }

        // Stoppe d’abord toutes les boucles, puis (re)démarre chaque slot.
        for (const slot of this.boards.values()) {
            slot.runner?.stop();
            slot.rp?.stop();
        }

        for (const slot of runnable) {
            if (slot.kind === "rp2040" || slot.loadingRp || slot.rp) {
                slot.rp = slot.loadingRp ?? slot.rp;
                slot.loadingRp = undefined;
                if (!slot.rp) continue;
                if (slot.hardwareRp !== slot.rp) {
                    this.setupRp2040Hardware(slot.rp, slot.figureId);
                    slot.hardwareRp = slot.rp;
                }
                this.events.emit("lifecycle", { boardId: slot.figureId, state: "run" });
                slot.rp.execute(() => {
                    /* tick UI libre */
                });
                continue;
            }

            slot.runner = slot.loadingRunner ?? slot.runner;
            slot.loadingRunner = undefined;
            if (!slot.runner) continue;
            if (slot.hardwareRunner !== slot.runner) {
                this.setupHardware(slot.runner, slot.figureId);
                slot.hardwareRunner = slot.runner;
            }
            this.events.emit("lifecycle", { boardId: slot.figureId, state: "run" });
            slot.runner.execute(() => {
                /* tick UI libre — GPIO / série via listeners */
            });
        }
        this.startProbeSampling();
    }

    /**
     * Pause / reprise de toutes les cartes en cours.
     * @param pause - `true` pour geler les CPU.
     */
    setPaused(pause: boolean): void {
        for (const slot of this.boards.values()) {
            if (slot.runner) slot.runner.pause = pause;
            if (slot.rp) slot.rp.pause = pause;
        }
        this.events.emit("lifecycle", { state: pause ? "pause" : "resume" });
    }

    /** `true` si aucune carte en cours, ou toutes en pause. */
    isPaused(): boolean {
        const active = [...this.boards.values()].filter((s) => s.runner || s.rp);
        if (active.length === 0) return true;
        return active.every((s) => (s.runner?.pause ?? true) && (s.rp?.pause ?? true));
    }

    /**
     * Avance toutes les cartes actives d’environ `ms` ms simulées, puis reste en pause.
     * @param ms - Durée simulée (défaut 1 ms).
     */
    stepMilliseconds(ms = 1): void {
        for (const slot of this.boards.values()) {
            if (slot.runner) slot.runner.stepMilliseconds(ms);
            // RP2040 : approx instructions ∝ ms @ 125 MHz
            if (slot.rp) slot.rp.stepInstructions(Math.max(1, Math.floor((125e6 * ms) / 1000)));
        }
    }

    /**
     * Avance toutes les cartes actives de `count` instructions, puis reste en pause.
     * @param count - Nombre d’instructions (défaut 1).
     */
    stepInstructions(count = 1): void {
        for (const slot of this.boards.values()) {
            if (slot.runner) slot.runner.stepInstructions(count);
            if (slot.rp) slot.rp.stepInstructions(count);
        }
    }
    /**
     * Instantanés GPIO/ADC de toutes les cartes avec runner actif.
     * @returns Un snapshot par `figureId`.
     */
    getPinSnapshots(): SimBoardPinSnapshot[] {
        const out: SimBoardPinSnapshot[] = [];
        for (const [figureId, slot] of this.boards) {
            if (!slot.runner) continue;
            out.push(snapshotAvrBoardPins(figureId, slot.runner));
        }
        return out;
    }

    /** Arrête toutes les boucles CPU (conserve les firmwares chargés). */
    stop(): void {
        this.stopProbeSampling();
        for (const slot of this.boards.values()) {
            slot.runner?.stop();
            slot.rp?.stop();
        }
        this.events.emit("lifecycle", { state: "stop" });
    }

    /**
     * Force un niveau d’entrée GPIO AVR (boutons, etc.) sur une carte.
     * @returns `false` si runner / port introuvable.
     */
    setGpioInput(
        figureId: string,
        portName: AvrGpioPortName,
        bit: number,
        high: boolean,
    ): boolean {
        const runner = this.getRunner(figureId) ?? this.boards.get(figureId)?.loadingRunner;
        if (!runner) return false;
        if (isMegaAvrRunner(runner)) {
            runner.portByName(portName).setPin(bit, high);
            return true;
        }
        if (portName === "B") runner.portB.setPin(bit, high);
        else if (portName === "C") runner.portC.setPin(bit, high);
        else if (portName === "D") runner.portD.setPin(bit, high);
        else return false;
        return true;
    }

    /**
     * Injecte une tension ADC (0–5 V typ.) sur un canal.
     */
    setAdcChannel(figureId: string, channel: number, volts: number): boolean {
        const runner = this.getRunner(figureId) ?? this.boards.get(figureId)?.loadingRunner;
        if (!runner || channel < 0) return false;
        const max = isMegaAvrRunner(runner) ? 15 : 7;
        if (channel > max) return false;
        runner.adc.channelValues[channel] = Math.max(0, Math.min(5, volts));
        return true;
    }

    /**
     * Force un GPIO Pico (entrée).
     */
    setRpGpioInput(figureId: string, gpio: number, high: boolean): boolean {
        const rp = this.getRp2040Runner(figureId) ?? this.boards.get(figureId)?.loadingRp;
        if (!rp) return false;
        rp.setGpioInput(gpio, high);
        return true;
    }

    /**
     * Envoie du texte série vers une carte (ou toutes si `figureId` omis).
     * @returns Total d’octets acceptés.
     */
    writeSerial(text: string, figureId?: string): number {
        let n = 0;
        if (figureId !== undefined) {
            const slot = this.boards.get(figureId);
            if (slot?.rp) return slot.rp.writeSerial(text);
            return slot?.runner ? slot.runner.writeSerial(text) : 0;
        }
        for (const slot of this.boards.values()) {
            if (slot.runner) n += slot.runner.writeSerial(text);
            if (slot.rp) n += slot.rp.writeSerial(text);
        }
        return n;
    }

    /**
     * S’abonne à la sortie série USART0 de toutes les cartes.
     * @returns Désabonnement.
     */
    onSerial(listener: AvrSerialListener): () => void {
        this.serialListeners.add(listener);
        return () => {
            this.serialListeners.delete(listener);
        };
    }

    /**
     * Attache un esclave I²C au runner d’une carte (AVR ou Pico, après load/run).
     * @param options - `bus` Pico 0|1 (défaut 0).
     * @returns `false` si aucun runner pour `figureId`.
     */
    attachI2cDevice(
        figureId: string,
        device: I2cDevice,
        options?: AttachI2cOptions,
    ): boolean {
        const busIndex: BusIndex = options?.bus ?? 0;
        const registry = this.resolveBusRegistry(figureId, busIndex);
        if (!registry) return false;
        registry.attachI2c(device);
        return true;
    }

    /**
     * Attache un esclave SPI (AVR ou Pico).
     * @param selectOrOptions - Ancien booléen `select`, ou {@link AttachSpiOptions}
     *   (`cs` = suivi GPIO automatique, `bus` Pico 0|1).
     */
    attachSpiDevice(
        figureId: string,
        device: SpiDevice,
        selectOrOptions: boolean | AttachSpiOptions = true,
    ): boolean {
        const opts = normalizeAttachSpiOptions(selectOrOptions);
        const registry = this.resolveBusRegistry(figureId, opts.bus);
        if (!registry) return false;
        registry.attachSpi(device);
        this.rememberSpiBus(figureId, device.id, opts.bus);

        if (opts.cs) {
            // CS câblé : sélection pilotée par GPIO (pas de select permanent).
            this.upsertSpiCsBinding(figureId, {
                deviceId: device.id,
                pin: opts.cs,
                activeLow: opts.activeLow,
            });
        } else if (opts.select) {
            registry.selectSpi(device.id);
        }
        return true;
    }

    /**
     * Marque une carte comme ayant un firmware distant (worker exclusif).
     * N’instancie pas de runner UI ; libère d’éventuels runners locaux.
     */
    markRemoteFirmware(figureId: string, kind: BoardKind = "avr"): void {
        const slot = this.ensureSlot(figureId, kind);
        slot.kind = kind;
        slot.remoteFirmware = true;
        slot.loadingRunner?.stop();
        slot.runner?.stop();
        slot.loadingRp?.stop();
        slot.rp?.stop();
        slot.loadingRunner = undefined;
        slot.runner = undefined;
        slot.hardwareRunner = undefined;
        slot.loadingRp = undefined;
        slot.rp = undefined;
        slot.hardwareRp = undefined;
    }

    /** Retire le marqueur firmware distant (une carte ou toutes). */
    clearRemoteFirmware(figureId?: string): void {
        if (figureId !== undefined) {
            const slot = this.boards.get(figureId);
            if (slot) slot.remoteFirmware = false;
            return;
        }
        for (const slot of this.boards.values()) {
            slot.remoteFirmware = false;
        }
    }

    /**
     * Indique si au moins une carte a un firmware prêt à tourner.
     * @param figureId - Si fourni, teste uniquement cette carte.
     */
    hasFirmware(figureId?: string): boolean {
        if (figureId !== undefined) {
            const slot = this.boards.get(figureId);
            return Boolean(
                slot?.loadingRunner ||
                    slot?.runner ||
                    slot?.loadingRp ||
                    slot?.rp ||
                    slot?.remoteFirmware,
            );
        }
        for (const slot of this.boards.values()) {
            if (
                slot.loadingRunner ||
                slot.runner ||
                slot.loadingRp ||
                slot.rp ||
                slot.remoteFirmware
            ) {
                return true;
            }
        }
        return false;
    }

    /** Nombre de cartes avec firmware chargé. */
    get firmwareBoardCount(): number {
        let n = 0;
        for (const slot of this.boards.values()) {
            if (
                slot.loadingRunner ||
                slot.runner ||
                slot.loadingRp ||
                slot.rp ||
                slot.remoteFirmware
            ) {
                n += 1;
            }
        }
        return n;
    }

    /**
     * Runner AVR actif d’une carte, ou premier runner AVR (compat mono-carte).
     * @param figureId - Id optionnel.
     */
    getRunner(figureId?: string): AvrRunnerLike | undefined {
        if (figureId !== undefined) return this.boards.get(figureId)?.runner;
        for (const slot of this.boards.values()) {
            if (slot.runner) return slot.runner;
        }
        return undefined;
    }

    /** Runner AVR actif ou en cours de chargement (attach devices / NeoPixel avant `run`). */
    getAvrRunnerOrLoading(figureId: string): AvrRunnerLike | undefined {
        const slot = this.boards.get(figureId);
        return slot?.runner ?? slot?.loadingRunner;
    }

    /** Runner RP2040 actif. */
    getRp2040Runner(figureId?: string): RP2040Runner | undefined {
        if (figureId !== undefined) return this.boards.get(figureId)?.rp;
        for (const slot of this.boards.values()) {
            if (slot.rp) return slot.rp;
        }
        return undefined;
    }

    /** Kind du slot (défaut `avr`). */
    getBoardKind(figureId: string): BoardKind {
        return this.boards.get(figureId)?.kind ?? "avr";
    }

    /** @deprecated Utiliser {@link getRunner}. */
    get activeRunner(): AvrRunnerLike | undefined {
        return this.getRunner();
    }

    /** Runners AVR en cours d’exécution, indexés par `figureId`. */
    getActiveRunners(): ReadonlyMap<string, AvrRunnerLike> {
        const map = new Map<string, AvrRunnerLike>();
        for (const [id, slot] of this.boards) {
            if (slot.runner) map.set(id, slot.runner);
        }
        return map;
    }

    /** Runners RP2040 actifs. */
    getActiveRp2040Runners(): ReadonlyMap<string, RP2040Runner> {
        const map = new Map<string, RP2040Runner>();
        for (const [id, slot] of this.boards) {
            if (slot.rp) map.set(id, slot.rp);
        }
        return map;
    }

    /** Nombre de cartes (AVR + RP2040) réellement en exécution. */
    get activeBoardCount(): number {
        let n = 0;
        for (const slot of this.boards.values()) {
            if (slot.runner || slot.rp) n += 1;
        }
        return n;
    }

    /**
     * Retire le slot d’une figure (ex. suppression sur le canvas).
     * @param figureId - Id draw2d.
     */
    removeBoard(figureId: string): void {
        const slot = this.boards.get(figureId);
        if (!slot) return;
        slot.runner?.stop();
        slot.rp?.stop();
        this.boards.delete(figureId);
        this.spiCsTrackers.get(figureId)?.clear();
        this.spiCsTrackers.delete(figureId);
        this.spiCsBindings.delete(figureId);
        this.spiDeviceBus.delete(figureId);
    }

    /**
     * S’abonne aux changements GPIO (ports B, C, D) de toutes les cartes.
     * @param listener - Callback port + nom + figureId.
     * @returns Fonction de désabonnement.
     */
    onGpio(listener: AvrGpioListener): () => void {
        this.gpioListeners.add(listener);
        return () => {
            this.gpioListeners.delete(listener);
        };
    }

    /** Abonnement GPIO RP2040 (Nano Pico Connect, etc.). */
    onRpGpio(listener: RpGpioListener): () => void {
        this.rpGpioListeners.add(listener);
        return () => {
            this.rpGpioListeners.delete(listener);
        };
    }

    private ensureSlot(figureId: string, kind: BoardKind = "avr"): BoardSlot {
        let slot = this.boards.get(figureId);
        if (!slot) {
            slot = { figureId, kind };
            this.boards.set(figureId, slot);
        }
        return slot;
    }

    private setupHardware(runner: AvrRunnerLike, figureId: string): void {
        const notify = (port: AVRIOPort, portName: AvrGpioPortName) => {
            for (const listener of this.gpioListeners) {
                listener(port, portName, figureId);
            }
            this.events.emit("gpio", { boardId: figureId, portName });
            this.spiCsTrackers.get(figureId)?.notifyAvr(
                portName,
                (bit) => port.pinState(bit) === PinState.Low,
            );
        };
        if (isMegaAvrRunner(runner)) {
            for (const name of Object.keys(runner.ports) as AvrGpioPortName[]) {
                const port = runner.ports[name];
                port.addListener(() => notify(port, name));
            }
        } else {
            runner.portB.addListener(() => notify(runner.portB, "B"));
            runner.portC.addListener(() => notify(runner.portC, "C"));
            runner.portD.addListener(() => notify(runner.portD, "D"));
        }

        runner.onSerialTransmit = (chunk) => {
            for (const listener of this.serialListeners) {
                listener(chunk, figureId);
            }
            this.events.emit("serial", { boardId: figureId, chunk });
        };
    }

    private setupRp2040Hardware(runner: RP2040Runner, figureId: string): void {
        runner.onGpio((gpioIndex, high) => {
            for (const listener of this.rpGpioListeners) {
                listener(gpioIndex, high, figureId);
            }
            this.events.emit("gpio", { boardId: figureId, portName: `GP${gpioIndex}` });
            this.spiCsTrackers.get(figureId)?.notifyRp(gpioIndex, high);
        });
        runner.onSerialTransmit = (chunk) => {
            for (const listener of this.serialListeners) {
                listener(chunk, figureId);
            }
            this.events.emit("serial", { boardId: figureId, chunk });
        };
    }

    private resolveBusRegistry(
        figureId: string,
        busIndex: BusIndex,
    ): BusDeviceRegistry | undefined {
        const slot = this.boards.get(figureId);
        const avr = this.getRunner(figureId) ?? slot?.loadingRunner;
        if (avr) return avr.bus; // AVR : un seul bus
        const rp = this.getRp2040Runner(figureId) ?? slot?.loadingRp;
        return rp?.busAt(busIndex);
    }

    private rememberSpiBus(figureId: string, deviceId: string, bus: BusIndex): void {
        let map = this.spiDeviceBus.get(figureId);
        if (!map) {
            map = new Map();
            this.spiDeviceBus.set(figureId, map);
        }
        map.set(deviceId, bus);
    }

    private upsertSpiCsBinding(figureId: string, binding: SpiCsBinding): void {
        let list = this.spiCsBindings.get(figureId) ?? [];
        list = list.filter((b) => b.deviceId !== binding.deviceId);
        list.push(binding);
        this.spiCsBindings.set(figureId, list);

        let tracker = this.spiCsTrackers.get(figureId);
        if (!tracker) {
            tracker = new SpiCsTracker((deviceId) => {
                this.applySpiCsSelection(figureId, deviceId);
            });
            this.spiCsTrackers.set(figureId, tracker);
        }
        tracker.setBindings(list);
        this.refreshSpiCsFromHardware(figureId);
    }

    private applySpiCsSelection(figureId: string, deviceId: string | null): void {
        const avr = this.getRunner(figureId) ?? this.boards.get(figureId)?.loadingRunner;
        if (avr) {
            avr.bus.selectSpi(deviceId);
            return;
        }
        const rp = this.getRp2040Runner(figureId) ?? this.boards.get(figureId)?.loadingRp;
        if (!rp) return;
        if (deviceId === null) {
            rp.bus.selectSpi(null);
            rp.bus1.selectSpi(null);
            return;
        }
        const busIdx = this.spiDeviceBus.get(figureId)?.get(deviceId) ?? 0;
        const other: BusIndex = busIdx === 0 ? 1 : 0;
        rp.busAt(other).selectSpi(null);
        rp.busAt(busIdx).selectSpi(deviceId);
    }

    private refreshSpiCsFromHardware(figureId: string): void {
        const tracker = this.spiCsTrackers.get(figureId);
        if (!tracker) return;
        const avr = this.getRunner(figureId) ?? this.boards.get(figureId)?.loadingRunner;
        if (avr) {
            for (const name of ["B", "C", "D"] as const) {
                const port = name === "B" ? avr.portB : name === "C" ? avr.portC : avr.portD;
                tracker.notifyAvr(name, (bit) => port.pinState(bit) === PinState.Low);
            }
            return;
        }
        const rp = this.getRp2040Runner(figureId) ?? this.boards.get(figureId)?.loadingRp;
        if (!rp) return;
        for (const b of this.spiCsBindings.get(figureId) ?? []) {
            if (b.pin.kind === "rp") {
                tracker.notifyRp(b.pin.gpio, rp.isGpioHigh(b.pin.gpio));
            }
        }
    }

    private startProbeSampling(): void {
        this.stopProbeSampling();
        // Toujours tourner pendant `run` : les sondes peuvent être attachées après le démarrage.
        this.probeSampleTimer = setInterval(() => this.sampleAttachedProbes(), 50);
    }

    private stopProbeSampling(): void {
        if (this.probeSampleTimer !== undefined) {
            clearInterval(this.probeSampleTimer);
            this.probeSampleTimer = undefined;
        }
    }

    /**
     * Échantillonne les sondes dont l’id est `boardId:pinKey`
     * (ex. `fig1:D13` pour AVR, `fig1:GP25` pour Pico).
     */
    private sampleAttachedProbes(): void {
        const tMs = performance.now();
        for (const probe of this.probes.list()) {
            const sep = probe.id.indexOf(":");
            if (sep <= 0) continue;
            const boardId = probe.id.slice(0, sep);
            const pinKey = probe.id.slice(sep + 1).toUpperCase();
            const slot = this.boards.get(boardId);
            if (!slot) continue;

            let volts: number | undefined;
            if (slot.rp && pinKey.startsWith("GP")) {
                const idx = Number(pinKey.slice(2));
                if (Number.isFinite(idx)) volts = logicToVolts(slot.rp.isGpioHigh(idx), 3.3);
            } else if (slot.runner && isMegaAvrRunner(slot.runner)) {
                const analog = /^A(\d{1,2})$/i.exec(pinKey);
                if (analog) {
                    const ch = Number(analog[1]);
                    if (ch >= 0 && ch <= 15) {
                        volts = Number(slot.runner.adc.channelValues[ch] ?? 0);
                    }
                } else {
                    const ref = resolveMegaAvrPin(pinKey);
                    if (ref) {
                        const st = slot.runner.portByName(ref.port).pinState(ref.bit);
                        volts = logicToVolts(st === PinState.High || st === PinState.InputPullUp);
                    }
                }
            } else if (slot.runner) {
                const snap = snapshotBoardPins(boardId, slot.runner);
                const pin = snap.digital.find((p) => p.label.toUpperCase() === pinKey);
                if (pin) volts = logicToVolts(pin.state === "High" || pin.state === "InputPullUp");
            }
            if (volts === undefined) continue;
            probe.push(tMs, volts);
            this.events.emit("probe", {
                probeId: probe.id,
                tMs,
                volts,
                label: probe.label,
            });
        }
    }
}
