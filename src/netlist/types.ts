/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Types du modèle de schéma pur (sans DOM / draw2d).
 */

/** Extrémité d’un fil : pièce + broche. */
export interface Endpoint {
    partId: string;
    pin: string;
}

/** Fil électrique entre deux extrémités. */
export interface Wire {
    id: string;
    a: Endpoint;
    b: Endpoint;
    /** Points intermédiaires optionnels (coordonnées monde hôte). */
    points?: Array<{ x: number; y: number }>;
    /** Couleur / style hôte (Dupont, etc.). */
    color?: string;
    /** Fil implicite (enfichage platine, rail…). */
    auto?: boolean;
    /** Label optionnel. */
    label?: string;
}

/** Instance de composant sur le plan. */
export interface Part {
    id: string;
    /** Type logique (ex. `wokwi-arduino-uno`, `led`, `servo`). */
    type: string;
    x?: number;
    y?: number;
    rotation?: number;
    /** Attributs libres (couleur LED, valeur R…). */
    attrs?: Record<string, string>;
    /**
     * Rôle simulation : `mcu` pour une carte adressable par le moteur.
     * Absent = composant passif / périphérique.
     */
    role?: "mcu" | "passive" | "instrument";
    /**
     * Courts-circuits internes (ex. résistance `[["1","2"]]`).
     * Si absent, {@link buildNetlist} peut en déduire selon `type`.
     */
    shorts?: string[][];
}

/** Schéma complet (données pures). */
export interface Diagram {
    parts: Part[];
    wires: Wire[];
}

/** Nœud électrique (ensemble d’extrémités connectées). */
export interface Net {
    /** Identifiant stable dérivé d’un représentant. */
    id: string;
    endpoints: Endpoint[];
}

/** Résultat de {@link buildNetlist}. */
export interface Netlist {
    diagram: Diagram;
    nets: Net[];
    /** Clé `partId/pin` → id de net. */
    endpointToNet: Map<string, string>;
}

/** Clé canonique d’une extrémité. */
export function endpointKey(e: Endpoint): string {
    return `${e.partId}/${e.pin}`;
}

export function parseEndpointKey(key: string): Endpoint | undefined {
    const i = key.indexOf("/");
    if (i <= 0 || i === key.length - 1) return undefined;
    return { partId: key.slice(0, i), pin: key.slice(i + 1) };
}
