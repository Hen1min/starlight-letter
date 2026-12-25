const storageKey = 'aurora-wishes-v3';

export class WishDeck {
  private readonly notes: string[];
  private firstWish?: string;
  private readonly firstWishKey = 'aurora-special-wish-seen-v1';
  private bag: number[] = [];
  private last = -1;
  private storage?: Pick<Storage, 'getItem' | 'setItem'>;
  constructor(source: string, storage?: Pick<Storage, 'getItem' | 'setItem'>, firstWish?: string) {
    const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    this.notes = [...new Set(lines)];
    if (!this.notes.length) throw new Error('礼物签文件为空');
    this.storage = storage;
    this.firstWish = firstWish;
    try {
      const data = JSON.parse(storage?.getItem(storageKey) || 'null');
      if (
        data &&
        Array.isArray(data.bag) &&
        Number.isInteger(data.last) &&
        data.last >= 0 &&
        data.last < this.notes.length &&
        data.bag.every(
          (n: number) => Number.isInteger(n) && n >= 0 && n < this.notes.length && n !== data.last,
        ) &&
        new Set(data.bag).size === data.bag.length
      ) {
        this.bag = data.bag;
        this.last = data.last;
      }
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  draw() {
    if (this.firstWish) {
      let shown = false;
      try {
        shown = this.storage?.getItem(this.firstWishKey) === '1';
      } catch {
        /* Private browsing can disable storage; show the gift note once this session. */
      }
      if (!shown) {
        const note = this.firstWish;
        try {
          this.storage?.setItem(this.firstWishKey, '1');
        } catch {}
        this.firstWish = undefined;
        return note;
      }
      this.firstWish = undefined;
    }
    if (!this.bag.length) {
      this.bag = Array.from({ length: this.notes.length }, (_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      const end = this.bag.length - 1;
      if (this.bag[end] === this.last) [this.bag[0], this.bag[end]] = [this.bag[end], this.bag[0]];
    }
    this.last = this.bag.pop()!;
    try {
      this.storage?.setItem(storageKey, JSON.stringify({ bag: this.bag, last: this.last }));
    } catch {}
    return this.notes[this.last];
  }
}
