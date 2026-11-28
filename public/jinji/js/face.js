/* 丸い顔（問72・問110）：髪型・髪色・肌・服・眼鏡・表情の組み合わせ。右下に動物の小さな印、左上に「新」「!」 */
import { ANIMALS } from "./data.js";
const SK = ["#f6d7bd", "#eec6a4", "#e0b089", "#c98f66"];
const HC = ["#2b2320", "#4a3426", "#6b4a2f", "#9aa0aa", "#a0522d", "#1f2a44"];
const CL = ["#2d4270", "#5b7aa8", "#7a8b6f", "#b8695a", "#4f5d75", "#8c6d9e"];
let fid = 0;
/* o: { look, mood: 0笑顔 1ふつう 2曇り, an: 動物（null で出さない）, mark: "新"|"!", ring } */
export function face(o, size = 40) {
  const L = o.look || {};
  const sk = SK[L.sk || 0], hc = HC[L.hc || 0], cl = CL[L.c || 0], id = "fc" + fid++;
  const gray = o.old ? HC[3] : hc;
  const back = { 1: `<path d="M8.5 25 Q7 5.5 20 5.5 Q33 5.5 31.5 25 Z" fill="${gray}"/>`, 3: `<path d="M8 31 Q5.5 5.5 20 5.5 Q34.5 5.5 32 31 Z" fill="${gray}"/>` }[L.h] || "";
  const front = [
    `<path d="M9.5 17 Q9.5 6.5 20 6.5 Q30.5 6.5 30.5 17 Q27.5 11 20 11.5 Q12.5 11 9.5 17Z" fill="${gray}"/>`,
    `<path d="M9.3 18 Q10 7 20 7 Q30 7 30.7 18 Q28 12 22 12.5 Q15 12 9.3 18Z" fill="${gray}"/>`,
    `<path d="M9.5 15.5 Q10.5 6.5 20 6.5 Q29.5 6.5 30.5 15.5 Q25 9.8 15 12.2 Q12 13 9.5 15.5Z" fill="${gray}"/>`,
    `<path d="M9.3 17 Q10 6.8 20 6.8 Q30 6.8 30.7 17 Q26 10.5 18 12 Q13 12.8 9.3 17Z" fill="${gray}"/>`,
    `<path d="M9.8 15.5 Q12 8.5 20 8.5 Q28 8.5 30.2 15.5 Q26 11.2 20 11.6 Q14 11.2 9.8 15.5Z" fill="${gray}"/>`,
  ][L.h || 0];
  const m = o.mood || 0;
  const mouth = m === 2 ? "M17 23.6 Q20 21.8 23 23.6" : m === 1 ? "M17.6 23 L22.4 23" : "M16.8 21.8 Q20 25 23.2 21.8";
  const brow = m === 2 ? `<path d="M13.6 14.6 L17.4 15.6 M26.4 14.6 L22.6 15.6" stroke="#3a2c25" stroke-width="1.1" stroke-linecap="round"/>` : "";
  const blush = m === 0 ? `<circle cx="13.6" cy="20.6" r="1.7" fill="#e88a7a" opacity=".35"/><circle cx="26.4" cy="20.6" r="1.7" fill="#e88a7a" opacity=".35"/>` : "";
  const gl = L.g ? `<g fill="none" stroke="#1b2a4a" stroke-width="1"><circle cx="16" cy="18" r="3.1"/><circle cx="24" cy="18" r="3.1"/><path d="M19.1 18 L20.9 18"/></g>` : "";
  const badge = o.an != null ? `<circle cx="33.5" cy="33.5" r="6.3" fill="#fff" stroke="#d8dee8"/><text x="33.5" y="36.1" font-size="7.4" text-anchor="middle">${ANIMALS[o.an].e}</text>` : "";
  const ring = o.ring ? `<circle cx="20" cy="20" r="18.7" fill="none" stroke="${o.ring}" stroke-width="2"/>` : "";
  const mark = o.mark ? `<circle cx="6.5" cy="6.5" r="5.2" fill="${o.mark === "!" ? "#d98a1c" : "#2d4270"}" stroke="#fff" stroke-width="1"/><text x="6.5" y="8.8" font-size="6.4" font-weight="700" fill="#fff" text-anchor="middle">${o.mark}</text>` : "";
  return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="20" cy="20" r="17.5"/></clipPath></defs>` +
    `<circle cx="20" cy="20" r="17.5" fill="#e6ebf3"/><g clip-path="url(#${id})">${back}` +
    `<path d="M5 42 Q6.5 29.5 20 29.5 Q33.5 29.5 35 42Z" fill="${cl}"/><path d="M16.5 29.6 L20 33.5 L23.5 29.6Z" fill="#fff"/>` +
    `<rect x="17.4" y="25.5" width="5.2" height="5" fill="${sk}"/><ellipse cx="20" cy="17.8" rx="10.3" ry="10.8" fill="${sk}"/>${front}</g>` +
    `${brow}${blush}<ellipse cx="16" cy="18" rx="1.15" ry="1.35" fill="#2b2320"/><ellipse cx="24" cy="18" rx="1.15" ry="1.35" fill="#2b2320"/>${gl}` +
    `<path d="${mouth}" stroke="#7a3d33" stroke-width="1.2" fill="none" stroke-linecap="round"/>${ring}${badge}${mark}</svg>`;
}
