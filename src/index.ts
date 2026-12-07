/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Point d’entrée public de LibreCircuit (noyau simulation AVR).
 *
 * Responsabilités :
 * - Ré-exporter l’API stable consommée par HackCable, Kablix, eBlockly, etc.
 */
export { AVRRunner } from "./avr-runner.js"
export { MegaAvrRunner, isMegaAvrRunner } from "./mega-avr-runner.js"
export type { MegaUsartChannel } from "./mega-avr-runner.js"
export {
    decodeDifferentialAdc,
    encodeDifferentialAdc,
    installSignedDifferentialAdc,
} from "./mega-adc-signed.js"
export {
    megaAdcConfig,
    megaAdcMuxChannels,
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
} from "./avr-mega-configs.js"
export {
    isUnoBuiltinLedPin,
    normalizeUnoPinKey,
    resolveUnoAvrPin,
} from "./avr-uno-pins.js"
export type { AvrPinRef } from "./avr-gpio-port.js"
export type { AvrGpioPortName } from "./avr-gpio-port.js"
export {
    isMegaBuiltinLedPin,
    normalizeMegaPinKey,
    resolveMegaAvrPin,
} from "./avr-mega-pins.js"
export {
    avrBoardVariantFromPartType,
    isAvrBuiltinLedPin,
    resolveAvrBoardPin,
} from "./avr-board-pins.js"
export type { AvrBoardVariant } from "./avr-board-pins.js"
export {
    compileToHex,
    getCompileUrl,
    setCompileUrl,
    DEFAULT_COMPILE_URL,
} from "./compiler.js"
export type { CompileResult, CompileOptions } from "./compiler.js"
export { EmulatorManager } from "./emulator-manager.js"
export type {
    AvrGpioListener,
    AvrMcuKind,
    AvrRunnerLike,
    AvrSerialListener,
    RpGpioListener,
} from "./emulator-manager.js"
export {
    SIM_WORKER_PROTOCOL_VERSION,
    isSimWorkerCommand,
    isSimWorkerReply,
} from "./sim-worker-protocol.js"
export type {
    SimWorkerCommand,
    SimWorkerPort,
    SimWorkerReply,
} from "./sim-worker-protocol.js"
export { bindSimWorkerServer } from "./sim-worker-server.js"
export type { BindSimWorkerServerOptions } from "./sim-worker-server.js"
export { SimWorkerClient } from "./sim-worker-client.js"
export { WorkerDeviceRegistry } from "./sim-worker-devices.js"
export type {
    WorkerAttachI2cSpec,
    WorkerAttachNeoSpec,
    WorkerAttachSpiSpec,
    WorkerDeviceState,
    WorkerI2cKind,
    WorkerSpiKind,
} from "./sim-worker-devices.js"
export { boardKindFromPartType } from "./board-kind.js"
export type { BoardKind } from "./board-kind.js"
export { RP2040Runner } from "./rp2040-runner.js"
export type { Rp2040GpioListener } from "./rp2040-runner.js"
export { bootromB1 } from "./bootrom-b1.js"
export { loadHexIntoFlash } from "./flash-hex.js"
export { loadUf2IntoFlash } from "./uf2.js"
export type { Uf2LoadResult } from "./uf2.js"
export {
    isNanoRp2040BuiltinLedPin,
    normalizeNanoRp2040PinKey,
    resolveNanoRp2040Gpio,
} from "./pico-nano-pins.js"
export type { PicoGpioRef } from "./pico-nano-pins.js"
export {
    ProbeBuffer,
    ProbeRegistry,
    logicToVolts,
} from "./probes.js"
export type { ProbeId, ProbeSample } from "./probes.js"
export {
    DEFAULT_RAIL_FUSE_MA,
    detectGpioShort,
    detectNamedRailShorts,
    detectRailShorts,
    estimateShortCurrentMa,
    evaluateFuse,
    evaluateFusesForNetlist,
    evaluateLed,
    evaluateNamedRailFuse,
    evaluateNamedRailFuses,
    evaluateRailBudget,
    evaluateServo,
    evaluateVoltageDrop,
    findLedSeriesResistanceOhms,
    findSeriesResistanceOhms,
    isGndPin,
    isPoweredNet,
    isVccPin,
    normalizeRailName,
    parseResistanceOhms,
    TYPICAL_LOAD_MA,
} from "./physics/index.js"
export type {
    FusePhysicsInput,
    FusePhysicsResult,
    LedPhysicsInput,
    LedPhysicsResult,
    NamedRail,
    NamedRailFuseInput,
    NamedRailFuseResult,
    NamedRailShort,
    NamedRailShortsResult,
    RailBudgetInput,
    RailBudgetResult,
    ServoPhysicsInput,
    ServoPhysicsResult,
    ShortCircuitCode,
    ShortCircuitResult,
    VoltageDropInput,
    VoltageDropResult,
} from "./physics/index.js"
export {
    encodeNecBits,
    IrReceiverSimulator,
    necPulseEdges,
} from "./sensors/ir-nec.js"
export type { IrEdge, IrReceiverOptions } from "./sensors/ir-nec.js"
export type {
    AttachI2cOptions,
    AttachSpiOptions,
    BusIndex,
} from "./attach-options.js"
export { normalizeAttachSpiOptions } from "./attach-options.js"
export { parseAvrHex } from "./intel-hex.js"
export type { ParsedAvrHex } from "./intel-hex.js"
export { DEFAULT_MCU_SKETCH } from "./default-sketch.js"
export {
    pinStateToLabel,
    snapshotAvrBoardPins,
    snapshotBoardPins,
    snapshotMegaBoardPins,
} from "./pin-snapshot.js"
export type {
    SimAdcChannelSnapshot,
    SimBoardPinSnapshot,
    SimDigitalPinSnapshot,
    SimPinLevel,
} from "./pin-snapshot.js"
export type {
    CompileBoardOptions,
    PushSketchOptions,
    PushSketchResult,
    SimulatableBoardRef,
} from "./simulation-host-types.js"
export { MicroTaskScheduler } from "./micro-task-scheduler.js"

export { SimEventBus } from "./events.js"
export type { SimEventMap, SimEventName } from "./events.js"

export { Ws2812Decoder } from "./ws2812.js"
export type { Rgb8, Ws2812ColorOrder } from "./ws2812.js"

export {
    estimatePwmDuty,
    estimateServoAngleDeg,
    readUnoPwmOcr,
} from "./pwm.js"
export type { UnoPwmPin } from "./pwm.js"

export {
    luxToSensorVolts,
    normalizedToAdcVolts,
    temperatureToSensorVolts,
    ultrasonicDistanceCm,
    ultrasonicEchoUs,
} from "./sensors.js"

export { DriverRegistry, defaultDriverRegistry } from "./drivers/registry.js"
export { BUILTIN_DRIVERS, registerBuiltinDrivers } from "./drivers/builtin.js"
export type {
    ComponentDriverDesc,
    DriverCapability,
    DriverPinDesc,
    DriverRuntimeContext,
    PinRole,
} from "./drivers/types.js"

export {
    buildNetlist,
    diagramFromMcuPinTable,
    diagramFromWokwi,
    diagramToWokwi,
    endpointKey,
    findNet,
    listMcuParts,
    mcuPinPeers,
    parseEndpointKey,
    peersOf,
    UnionFind,
} from "./netlist/index.js";
export type {
    Diagram,
    DiagramFromMcuTableOptions,
    Endpoint,
    McuPinConnectionTableLike,
    McuTableBoard,
    McuTablePeer,
    McuTablePin,
    Net,
    Netlist,
    Part,
    Wire,
    WokwiConnection,
    WokwiDiagramJson,
    WokwiPart,
} from "./netlist/index.js";

export {
    BusDeviceRegistry,
    Ds1307Device,
    Hd44780,
    Mpu6050Device,
    I2cAddressAlias,
    I2cBusHandler,
    I2cMemoryDevice,
    Ili9341SpiDevice,
    ili9341ToRgba,
    Lcd1602I2cDevice,
    lcdI2cAliasAddress,
    LCD_I2C_ALIAS_PAIR,
    Pca9685Device,
    RpI2cBusHandler,
    RpSpiBusRouter,
    SdCardSpiDevice,
    SpiBusRouter,
    SpiCsTracker,
    Ssd1306Device,
    createFat16Image,
    fat16ListRoot,
    fat16ReadFile,
} from "./bus/index.js";
export type {
    BusDeviceKind,
    Fat16FileEntry,
    I2cBusPort,
    I2cDevice,
    SpiBusPort,
    SpiCsAvrPin,
    SpiCsBinding,
    SpiCsPin,
    SpiCsRpPin,
    SpiDevice,
} from "./bus/index.js";

export { HcSr04Simulator } from "./sensors/hcsr04.js";
export type { HcSr04Options } from "./sensors/hcsr04.js";

export { Dht22Simulator, buildDht22Payload } from "./sensors/dht22.js";
export type { Dht22Options } from "./sensors/dht22.js";

export { StepperSimulator } from "./sensors/stepper.js";
export type { StepperOptions } from "./sensors/stepper.js";

export { Hx711Simulator } from "./sensors/hx711.js";

export { resolveI2cAddress } from "./i2c-address.js";

import { registerBuiltinDrivers } from "./drivers/builtin.js";

/** Enregistre les drivers builtins dès l’import du paquet. */
registerBuiltinDrivers();
