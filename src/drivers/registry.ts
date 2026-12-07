/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Registre de descripteurs de drivers composants.
 */
import type { ComponentDriverDesc } from "./types.js"

/**
 * Registre extensible : l’hôte enregistre des drivers ou utilise les builtins.
 */
export class DriverRegistry {
    private readonly byId = new Map<string, ComponentDriverDesc>();

    /** Enregistre (ou remplace) un descripteur. */
    register(desc: ComponentDriverDesc): void {
        this.byId.set(desc.id, desc);
    }

    /** Enregistre plusieurs descripteurs. */
    registerAll(descs: Iterable<ComponentDriverDesc>): void {
        for (const d of descs) this.register(d);
    }

    get(id: string): ComponentDriverDesc | undefined {
        return this.byId.get(id);
    }

    has(id: string): boolean {
        return this.byId.has(id);
    }

    list(): ComponentDriverDesc[] {
        return [...this.byId.values()];
    }

    clear(): void {
        this.byId.clear();
    }
}

/** Instance partagée optionnelle (hôtes mono-page). */
export const defaultDriverRegistry = new DriverRegistry();
