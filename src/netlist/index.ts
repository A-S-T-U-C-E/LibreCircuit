/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file API publique du module netlist.
 */
export type {
    Diagram,
    Endpoint,
    Net,
    Netlist,
    Part,
    Wire,
} from "./types.js";
export { endpointKey, parseEndpointKey } from "./types.js";
export { UnionFind } from "./union-find.js";
export { buildNetlist } from "./build.js";
export { findNet, listMcuParts, mcuPinPeers, peersOf } from "./query.js";
export {
    diagramFromMcuPinTable,
    type DiagramFromMcuTableOptions,
    type McuPinConnectionTableLike,
    type McuTableBoard,
    type McuTablePeer,
    type McuTablePin,
} from "./from-mcu-table.js";
export {
    diagramFromWokwi,
    diagramToWokwi,
    type WokwiConnection,
    type WokwiDiagramJson,
    type WokwiPart,
} from "./wokwi-diagram.js";
