export const escape = value => String(value).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

export function tableRegion(label, body, classes = "") {
  return `<div class="market-values ${classes}" role="region" tabindex="0" aria-label="${escape(label)}">${body}</div>`;
}
