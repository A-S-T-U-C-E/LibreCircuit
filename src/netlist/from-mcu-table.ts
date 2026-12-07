/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Adaptateur depuis la table MCU style HackCable → {@link Diagram}.
 */

import type { Diagram, Part, Wire } from "./types.js";

/** Peer câblé (miroir de `McuPinPeerConnection` HackCable). */
export type McuTablePeer = {
    peerFigureId: string;
    peerComponentId?: number;
    peerPortKey: string;
    peerPortLabel?: string;
    wireLabel?: string;
};

/** Broche d’une carte (miroir de `McuPinStatus`). */
export type McuTablePin = {
    pinKey: string;
    pinLabel?: string;
    connected?: boolean;
    connections: McuTablePeer[];
};

/** Entrée carte (miroir de `McuBoardPinTable`). */
export type McuTableBoard = {
    figureId: string;
    componentId?: number;
    boardName?: string;
    source?: string;
    pins: McuTablePin[];
};

export type McuPinConnectionTableLike = McuTableBoard[];

export type DiagramFromMcuTableOptions = {
    /** Types / attrs pour les peers non-MCU déjà connus. */
    partHints?: Record<string, Partial<Part>>;
};

/**
 * Construit un {@link Diagram} à partir de la table « broches MCU × fils »
 * exposée par un éditeur (HackCable `getMcuPinConnectionTable()`).
 *
 * Les peers apparaissent comme pièces génériques si absents des hints.
 * Chaque connexion MCU→peer produit un fil (dédupliqué).
 */
export function diagramFromMcuPinTable(
    table: McuPinConnectionTableLike,
    options?: DiagramFromMcuTableOptions,
): Diagram {
    const parts = new Map<string, Part>();
    const wires: Wire[] = [];
    const wireSeen = new Set<string>();
    const hints = options?.partHints ?? {};

    for (const board of table) {
        parts.set(board.figureId, {
            id: board.figureId,
            type: board.boardName ?? "mcu",
            role: "mcu",
            attrs: {
                ...(board.componentId !== undefined
                    ? { componentId: String(board.componentId) }
                    : {}),
                ...(board.source ? { source: board.source } : {}),
            },
        });

        for (const pin of board.pins) {
            for (const peer of pin.connections) {
                if (!parts.has(peer.peerFigureId)) {
                    const hint = hints[peer.peerFigureId];
                    parts.set(peer.peerFigureId, {
                        id: peer.peerFigureId,
                        type: hint?.type ?? "component",
                        role: hint?.role,
                        attrs: {
                            ...(peer.peerComponentId !== undefined
                                ? { componentId: String(peer.peerComponentId) }
                                : {}),
                            ...hint?.attrs,
                        },
                        x: hint?.x,
                        y: hint?.y,
                    });
                }

                const a = { partId: board.figureId, pin: pin.pinKey };
                const b = { partId: peer.peerFigureId, pin: peer.peerPortKey };
                const dedupe = [endpointDedupe(a), endpointDedupe(b)].sort().join("|");
                if (wireSeen.has(dedupe)) continue;
                wireSeen.add(dedupe);
                wires.push({
                    id: `w-${wires.length}`,
                    a,
                    b,
                    label: peer.wireLabel,
                });
            }
        }
    }

    return { parts: [...parts.values()], wires };
}

function endpointDedupe(e: { partId: string; pin: string }): string {
    return `${e.partId}/${e.pin}`;
}
