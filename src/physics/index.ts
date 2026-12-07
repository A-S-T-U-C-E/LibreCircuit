/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 */
export {
    evaluateLed,
    parseResistanceOhms,
    type LedPhysicsInput,
    type LedPhysicsResult,
} from "./led.js";
export {
    findLedSeriesResistanceOhms,
    findSeriesResistanceOhms,
} from "./series-resistance.js";
export {
    evaluateServo,
    type ServoPhysicsInput,
    type ServoPhysicsResult,
} from "./servo.js";
export { isPoweredNet } from "./power-on-net.js";
export {
    detectGpioShort,
    detectRailShorts,
    isGndPin,
    isVccPin,
    type ShortCircuitCode,
    type ShortCircuitResult,
} from "./short-circuit.js";
export {
    estimateShortCurrentMa,
    evaluateFuse,
    type FusePhysicsInput,
    type FusePhysicsResult,
} from "./fuse.js";
export {
    DEFAULT_RAIL_FUSE_MA,
    detectNamedRailShorts,
    evaluateFusesForNetlist,
    evaluateNamedRailFuse,
    evaluateNamedRailFuses,
    normalizeRailName,
    type NamedRail,
    type NamedRailFuseInput,
    type NamedRailFuseResult,
    type NamedRailShort,
    type NamedRailShortsResult,
} from "./named-rail-fuse.js";
export {
    evaluateRailBudget,
    TYPICAL_LOAD_MA,
    type RailBudgetInput,
    type RailBudgetResult,
} from "./rail-budget.js";
export {
    evaluateVoltageDrop,
    type VoltageDropInput,
    type VoltageDropResult,
} from "./voltage-drop.js";
