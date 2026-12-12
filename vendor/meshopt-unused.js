// Stands in for three.js's mesh decompressor. SOMA's characters are not compressed, and the real one compiles WebAssembly
// as soon as it loads, which the portal's content security policy refuses.
export const MeshoptDecoder = null;
