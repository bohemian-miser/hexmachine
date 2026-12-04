/**
 * A program as the part of a link after #, and back. No DOM here, so this file also runs in Node.
 *
 * Two forms. The plain one is the program's UTF-8 bytes in base64url. The short one is `~` and then the
 * bytes deflated (raw, as CompressionStream('deflate-raw') writes them) in base64url; `~` is not a
 * base64url character, so the first character tells them apart.
 */
(function (root) {
  const toBase64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

  /** The plain form. */
  const plain = (text) => toBase64(new TextEncoder().encode(text));

  /** The shorter of the two forms; the plain one where the browser cannot deflate. */
  async function pack(text) {
    const bytes = new TextEncoder().encode(text), long = toBase64(bytes);
    if (typeof CompressionStream === 'undefined') return long;
    const short = '~' + toBase64(await through(bytes, new CompressionStream('deflate-raw')));
    return short.length < long.length ? short : long;
  }

  /** The program a link holds, in either form. Rejects if it is neither. */
  async function unpack(hash) {
    const bytes = hash[0] === '~' ? await through(fromBase64(hash.slice(1)), new DecompressionStream('deflate-raw')) : fromBase64(hash);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  const api = { plain, pack, unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachineLink = api;
})(typeof self !== 'undefined' ? self : this);
