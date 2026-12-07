/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Requêtes sur une {@link Netlist} (peers, nets MCU…).
 */
import { endpointKey, type Endpoint, type Net, type Netlist, type Part } from "./types.js";

/** Net contenant une extrémité, ou `undefined`. */
export function findNet(netlist: Netlist, endpoint: Endpoint): Net | undefined {
    const id = netlist.endpointToNet.get(endpointKey(endpoint));
    if (!id) return undefined;
    return netlist.nets.find((n) => n.id === id);
}

/**
 * Autres extrémités du même net (hors l’origine).
 */
export function peersOf(netlist: Netlist, endpoint: Endpoint): Endpoint[] {
    const net = findNet(netlist, endpoint);
    if (!net) return [];
    const self = endpointKey(endpoint);
    return net.endpoints.filter((e) => endpointKey(e) !== self);
}

/** Pièces `role: "mcu"` du diagramme. */
export function listMcuParts(netlist: Netlist): Part[] {
    return netlist.diagram.parts.filter((p) => p.role === "mcu");
}

/**
 * Pour chaque broche MCU touchée par un fil, liste les peers (hors autres broches de la même MCU optionnellement).
 */
export function mcuPinPeers(
    netlist: Netlist,
    mcuPartId: string,
    options?: { excludeSamePart?: boolean },
): Array<{ pin: string; peers: Endpoint[] }> {
    const excludeSame = options?.excludeSamePart !== false;
    const out: Array<{ pin: string; peers: Endpoint[] }> = [];
    const seenPins = new Set<string>();

    for (const net of netlist.nets) {
        const mcuEps = net.endpoints.filter((e) => e.partId === mcuPartId);
        for (const me of mcuEps) {
            if (seenPins.has(me.pin)) continue;
            seenPins.add(me.pin);
            const peers = net.endpoints.filter((e) => {
                if (e.partId === mcuPartId && e.pin === me.pin) return false;
                if (excludeSame && e.partId === mcuPartId) return false;
                return true;
            });
            out.push({ pin: me.pin, peers });
        }
    }

    out.sort((a, b) => a.pin.localeCompare(b.pin, undefined, { numeric: true }));
    return out;
}
