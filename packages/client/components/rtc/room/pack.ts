/**
 * Reads the files written by art/characters/v5/pack.py: a JSON header and
 * typed arrays, gzipped. Much smaller than a GLB for the same mesh.
 */
const TYPES = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array } as const;

export interface Pack<M> {
  meta: M;
  array(name: string): Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array;
}

export async function loadPack<M>(url: string): Promise<Pack<M>> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as {
    meta: M;
    arrays: Record<string, [keyof typeof TYPES, number, number]>;
  };
  return {
    meta: head.meta,
    array(name) {
      const [type, at, length] = head.arrays[name];
      return new TYPES[type](raw, 4 + size + at, length);
    },
  };
}
