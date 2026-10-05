/**
 * Client-side PNG generator for the "share as image" button. Uses pure Canvas
 * 2D — no external dependencies. Produces a 1080x1920 portrait card suitable
 * for Instagram Stories, TikTok, Reels.
 *
 * Handles CORS-tainted product images gracefully by falling back to a
 * placeholder rendering when the canvas cannot be exported.
 */

import { t } from "../i18n/t";

export type ShareAttempt = {
  isCorrect: boolean;
  proximity: "near" | "far";
};

export type ShareImageInput = {
  itemName: string;
  unit: string | null;
  imageUrl: string | null;
  targetPrice: number;
  attempts: ShareAttempt[];
  status: "won" | "lost";
  challengeDate: string;
  verdictText: string;
};

const W = 1080;
const H = 1920;

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Wrap text to fit a max width. Returns the lines. */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const trial = current ? `${current} ${w}` : w;
    if (ctx.measureText(trial).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      current = trial;
    }
  }
  if (current) lines.push(current);
  // If still overflowing, ellipsize the last line
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 0) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last + (last.length < text.length ? "…" : "");
  }
  return lines;
}

export async function generateResultCardBlob(
  input: ShareImageInput,
  lang: "he" | "en" = "he",
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D not supported");

  const isRTL = lang === "he";
  ctx.textAlign = isRTL ? "right" : "left";
  ctx.textBaseline = "top";
  if ("direction" in ctx) {
    (ctx as CanvasRenderingContext2D & { direction: string }).direction = isRTL
      ? "rtl"
      : "ltr";
  }

  // ── Background gradient ──
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1e3a8a"); // deep blue
  bg.addColorStop(0.6, "#2563eb"); // blue
  bg.addColorStop(1, "#9333ea"); // purple/rose
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle pattern dots
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let y = 40; y < H; y += 80) {
    for (let x = 40; x < W; x += 80) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── Top brand band ──
  const startX = isRTL ? W - 80 : 80;
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "700 56px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif";
  ctx.fillText("🏷️ PriceGuess", startX, 90);

  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = "500 34px system-ui, Arial, sans-serif";
  ctx.fillText(input.challengeDate, startX, 170);

  // ── Headline ──
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 68px system-ui, Arial, sans-serif";
  const headline = t("share.cardHeadline");
  ctx.fillText(headline, startX, 240);

  // ── Main card (rounded white card in middle) ──
  const cardX = 80;
  const cardY = 380;
  const cardW = W - 160;
  const cardH = 1200;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fill();
  ctx.restore();

  // ── Product image (if loads cleanly) ──
  const cardCenter = cardX + cardW / 2;
  let imageLoaded = false;
  if (input.imageUrl) {
    const img = await loadImage(input.imageUrl);
    if (img) {
      const imgSize = 320;
      const ix = cardCenter - imgSize / 2;
      const iy = cardY + 60;
      ctx.save();
      roundRect(ctx, ix, iy, imgSize, imgSize, 32);
      ctx.clip();
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(ix, iy, imgSize, imgSize);
      // Fit image (cover)
      const ratio = Math.max(imgSize / img.width, imgSize / img.height);
      const drawW = img.width * ratio;
      const drawH = img.height * ratio;
      try {
        ctx.drawImage(
          img,
          ix + (imgSize - drawW) / 2,
          iy + (imgSize - drawH) / 2,
          drawW,
          drawH,
        );
        imageLoaded = true;
      } catch {
        /* draw failed — placeholder below */
      }
      ctx.restore();
    }
  }
  if (!imageLoaded) {
    const imgSize = 320;
    const ix = cardCenter - imgSize / 2;
    const iy = cardY + 60;
    ctx.fillStyle = "#f1f5f9";
    roundRect(ctx, ix, iy, imgSize, imgSize, 32);
    ctx.fill();
    ctx.font = "120px system-ui, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("🛒", cardCenter, iy + 100);
    ctx.textAlign = isRTL ? "right" : "left";
  }

  // ── Product name (centered, wrapped) ──
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 56px system-ui, Arial, sans-serif";
  ctx.textAlign = "center";
  const nameLines = wrapText(ctx, input.itemName, cardW - 120, 2);
  let nameY = cardY + 440;
  for (const line of nameLines) {
    ctx.fillText(line, cardCenter, nameY);
    nameY += 72;
  }

  // ── Unit badge ──
  if (input.unit) {
    ctx.fillStyle = "#dbeafe";
    const unitText = t("game.perUnit", { unit: input.unit });
    ctx.font = "700 30px system-ui, Arial, sans-serif";
    const unitW = ctx.measureText(unitText).width + 40;
    const ubX = cardCenter - unitW / 2;
    const ubY = nameY + 10;
    roundRect(ctx, ubX, ubY, unitW, 52, 26);
    ctx.fill();
    ctx.fillStyle = "#1d4ed8";
    ctx.fillText(unitText, cardCenter, ubY + 12);
    nameY = ubY + 70;
  } else {
    nameY += 20;
  }

  // ── Huge price ──
  ctx.fillStyle =
    input.status === "won" ? "#059669" : "#dc2626";
  ctx.font = "900 200px system-ui, Arial, sans-serif";
  const priceText = `₪${input.targetPrice.toFixed(2)}`;
  ctx.fillText(priceText, cardCenter, nameY + 40);

  // ── Verdict text ──
  ctx.fillStyle = "#334155";
  ctx.font = "800 44px system-ui, Arial, sans-serif";
  const verdictLines = wrapText(ctx, input.verdictText, cardW - 120, 2);
  let vY = nameY + 280;
  for (const line of verdictLines) {
    ctx.fillText(line, cardCenter, vY);
    vY += 54;
  }

  // ── Emoji grid ──
  ctx.font = "64px system-ui, Arial, sans-serif";
  const emojiLine = input.attempts
    .map((a) =>
      a.isCorrect ? "🟩" : a.proximity === "near" ? "🟧" : "🟥",
    )
    .join("");
  const score = input.status === "won" ? `${input.attempts.length}/6` : "X/6";
  ctx.fillText(`${emojiLine}  ${score}`, cardCenter, vY + 20);

  // ── Footer ──
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "700 40px system-ui, Arial, sans-serif";
  ctx.fillText(t("share.cardFooter"), W / 2, H - 100);

  // ── Export ──
  return await new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("toBlob returned null"));
        },
        "image/png",
        0.95,
      );
    } catch (err) {
      reject(err);
    }
  });
}
