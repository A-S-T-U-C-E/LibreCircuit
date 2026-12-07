/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Import / export partiel du format Wokwi `diagram.json` (parts + connections).
 */
import type { Diagram, Part, Wire } from "./types.js";

/** Connexion Wokwi : `[ "part:pin", "part:pin", color?, route? ]`. */
export type WokwiConnection = [
    string,
    string,
    string?,
    Array<string | number>?,
];

export type WokwiPart = {
    id: string;
    type: string;
    left?: number;
    top?: number;
    attrs?: Record<string, string>;
    rotate?: number;
};

export type WokwiDiagramJson = {
    version?: number;
    author?: string;
    editor?: string;
    parts: WokwiPart[];
    connections: WokwiConnection[];
};

function parseWokwiEndpoint(spec: string): { partId: string; pin: string } | undefined {
    const i = spec.indexOf(":");
    if (i <= 0) return undefined;
    return { partId: spec.slice(0, i), pin: spec.slice(i + 1) };
}

function isMcuType(type: string): boolean {
    const t = type.toLowerCase();
    return (
        t.includes("arduino") ||
        t.includes("nano") ||
        t.includes("mega") ||
        t.includes("pico") ||
        t.includes("esp32") ||
        t.includes("atmega")
    );
}

/** Convertit un `diagram.json` Wokwi en {@link Diagram} LibreCircuit. */
export function diagramFromWokwi(json: WokwiDiagramJson): Diagram {
    const parts: Part[] = (json.parts ?? []).map((p) => ({
        id: p.id,
        type: p.type,
        x: p.left,
        y: p.top,
        rotation: p.rotate,
        attrs: p.attrs,
        role: isMcuType(p.type) ? "mcu" : undefined,
    }));

    const wires: Wire[] = [];
    for (const conn of json.connections ?? []) {
        const a = parseWokwiEndpoint(conn[0]);
        const b = parseWokwiEndpoint(conn[1]);
        if (!a || !b) continue;
        wires.push({
            id: `w-${wires.length}`,
            a,
            b,
            color: conn[2],
        });
    }

    return { parts, wires };
}

/** Exporte un {@link Diagram} vers un squelette `diagram.json` Wokwi. */
export function diagramToWokwi(diagram: Diagram, meta?: Partial<WokwiDiagramJson>): WokwiDiagramJson {
    return {
        version: 1,
        author: meta?.author ?? "LibreCircuit",
        editor: meta?.editor ?? "librecircuit",
        parts: diagram.parts.map((p) => ({
            id: p.id,
            type: p.type,
            left: p.x ?? 0,
            top: p.y ?? 0,
            rotate: p.rotation,
            attrs: p.attrs,
        })),
        connections: diagram.wires.map(
            (w) =>
                [
                    `${w.a.partId}:${w.a.pin}`,
                    `${w.b.partId}:${w.b.pin}`,
                    w.color ?? "green",
                    [],
                ] satisfies WokwiConnection,
        ),
        ...meta,
    };
}
