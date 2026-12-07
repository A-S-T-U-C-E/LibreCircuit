/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Construction de la netlist électrique depuis un {@link Diagram}.
 */
import { UnionFind } from "./union-find.js";
import {
    endpointKey,
    parseEndpointKey,
    type Diagram,
    type Endpoint,
    type Net,
    type Netlist,
    type Part,
} from "./types.js";

/**
 * Paires de broches court-circuitées pour les passifs courants (Wokwi / LC).
 * Une LED n’est PAS listée (jonction polarisée).
 */
const DEFAULT_TYPE_SHORTS: Record<string, string[][]> = {
    resistor: [
        ["1", "2"],
        ["A", "B"],
    ],
    "wokwi-resistor": [
        ["1", "2"],
    ],
    wire: [
        ["1", "2"],
    ],
};

function shortsForPart(part: Part): string[][] {
    if (part.shorts?.length) return part.shorts;
    const t = part.type.toLowerCase();
    if (DEFAULT_TYPE_SHORTS[t]) return DEFAULT_TYPE_SHORTS[t];
    if (t.includes("resistor") || t.includes("résistance") || t === "r") {
        return DEFAULT_TYPE_SHORTS.resistor;
    }
    return [];
}

/**
 * Calcule les nets (composantes connexes) à partir des fils + courts-circuits internes.
 * Les broches isolées ne créent pas de net tant qu’aucun fil / short ne les touche.
 */
export function buildNetlist(diagram: Diagram): Netlist {
    const uf = new UnionFind();

    for (const wire of diagram.wires) {
        const ka = endpointKey(wire.a);
        const kb = endpointKey(wire.b);
        uf.add(ka);
        uf.add(kb);
        uf.union(ka, kb);
    }

    for (const part of diagram.parts) {
        for (const pair of shortsForPart(part)) {
            if (pair.length < 2) continue;
            const [p0, p1] = pair;
            if (!p0 || !p1) continue;
            const ka = endpointKey({ partId: part.id, pin: p0 });
            const kb = endpointKey({ partId: part.id, pin: p1 });
            // N’ajouter le short que si au moins une patte est déjà câblée.
            if (!uf.has(ka) && !uf.has(kb)) continue;
            uf.add(ka);
            uf.add(kb);
            uf.union(ka, kb);
        }
    }

    const groups = uf.groups();
    const nets: Net[] = [];
    const endpointToNet = new Map<string, string>();

    let i = 0;
    for (const [, members] of groups) {
        members.sort();
        const id = `net-${i++}`;
        const endpoints: Endpoint[] = [];
        for (const key of members) {
            const ep = parseEndpointKey(key);
            if (!ep) continue;
            endpoints.push(ep);
            endpointToNet.set(key, id);
        }
        nets.push({ id, endpoints });
    }

    return { diagram, nets, endpointToNet };
}
