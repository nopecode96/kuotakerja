import QRCode from "qrcode";

/**
 * Generates an inline SVG QR code string for candidate interview / walk-in check-in.
 */
export async function generateCheckinQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    width: 220,
    margin: 1,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}
