import "server-only";
import bwipjs from "bwip-js/node";

const BCID: Record<string, string> = {
  ean13: "ean13",
  ean8: "ean8",
  upca: "upca",
  code128: "code128",
  qr: "qrcode",
  other: "code128",
};

/** Renders a barcode as an SVG string (server side). Returns null for invalid data. */
export function barcodeSvg(text: string, symbology: string): string | null {
  try {
    const bcid = BCID[symbology] ?? "code128";
    return bwipjs.toSVG({
      bcid,
      text,
      scale: 2,
      height: bcid === "qrcode" ? 18 : 10,
      includetext: bcid !== "qrcode",
      textxalign: "center",
    });
  } catch {
    return null;
  }
}
