/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Union-find paresseux pour regrouper les extrémités connectées.
 */

/** Structure Union-Find sur des clés string. */
export class UnionFind {
    private readonly parent = new Map<string, string>();

    /** Assure l’existence d’une clé. */
    add(key: string): void {
        if (!this.parent.has(key)) this.parent.set(key, key);
    }

    /** `true` si la clé a déjà été vue. */
    has(key: string): boolean {
        return this.parent.has(key);
    }

    find(key: string): string {
        this.add(key);
        let root = key;
        for (;;) {
            const parent = this.parentOf(root);
            if (parent === root) break;
            root = parent;
        }
        // Compression de chemin
        let cur = key;
        while (cur !== root) {
            const next = this.parentOf(cur);
            this.parent.set(cur, root);
            cur = next;
        }
        return root;
    }

    private parentOf(key: string): string {
        const parent = this.parent.get(key);
        if (parent === undefined) {
            throw new Error(`UnionFind : clé absente « ${key} »`);
        }
        return parent;
    }

    union(a: string, b: string): void {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra !== rb) this.parent.set(ra, rb);
    }

    /** Groupes : racine → membres. */
    groups(): Map<string, string[]> {
        const out = new Map<string, string[]>();
        for (const key of this.parent.keys()) {
            const root = this.find(key);
            let list = out.get(root);
            if (!list) {
                list = [];
                out.set(root, list);
            }
            list.push(key);
        }
        return out;
    }
}
