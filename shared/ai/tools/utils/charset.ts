/** What Windows-1252 puts where Latin-1 has nothing to show. */
const WINDOWS_1252 =
  "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";

/** The page says its encoding in the header, or in its first lines. */
export function isLegacyPage(contentType: string, start: string): boolean {
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    start.slice(0, 2_048).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  return /^(?:iso-8859-1|iso-8859-15|latin1|windows-1252)$/i.test(
    charset ?? "",
  );
}

/** The decoder of React Native only knows UTF-8. */
function decodeLatin(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 4_096) {
    text += String.fromCharCode(...bytes.subarray(at, at + 4_096));
  }
  return text.replace(
    /[\u0080-\u009f]/g,
    (letter) => WINDOWS_1252[letter.charCodeAt(0) - 0x80],
  );
}

export function decodePage(bytes: Uint8Array, contentType: string): string {
  const start = decodeLatin(bytes.subarray(0, 2_048));
  return isLegacyPage(contentType, start)
    ? decodeLatin(bytes)
    : new TextDecoder("utf-8").decode(bytes);
}
