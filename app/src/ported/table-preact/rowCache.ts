/** Small LRU cache for expensive derived row sets (tab + unit + column filters). */
export class RowCache<V> {
  private readonly maxSize: number;
  private readonly map = new Map<string, V>();

  constructor(maxSize = 32) {
    this.maxSize = Math.max(1, maxSize);
  }

  get(key: string, compute: () => V): V {
    const hit = this.map.get(key);
    if (hit !== undefined) {
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }

    const value = compute();
    if (this.map.size >= this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, value);
    return value;
  }

  clear(): void {
    this.map.clear();
  }
}
