import { formatLocalTime, localTimeZone, parseResetTime } from './time';

const mark = 'data-zai-local-time';
const annotations = new Map<Text, HTMLSpanElement>();
const localZone = localTimeZone();

function textWithoutAnnotations(element: Element): string {
  let text = '';
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest(`[${mark}]`)) continue;
    text += node.data;
  }
  return text;
}

function isReset(node: Text): boolean {
  if (/reset\s+time/i.test(node.data)) return true;
  let parent = node.parentElement;
  for (let depth = 0; parent && depth < 3; depth++, parent = parent.parentElement) {
    const text = textWithoutAnnotations(parent);
    if (text.length > 160) break;
    if (/refresh/i.test(text)) return false;
    if (/reset\s+time/i.test(text)) return true;
  }
  return false;
}

function isManageApiKeyPath(pathname: string): boolean {
  return pathname === '/manage-apikey' || pathname.startsWith('/manage-apikey/');
}

function scan() {
  const body = document.body;
  if (!body) return;
  observer.disconnect();
  const active = new Set<Text>();
  if (isManageApiKeyPath(location.pathname)) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement?.closest(`[${mark}], script, style, textarea, input, select, [contenteditable]:not([contenteditable="false"])`)) continue;
      if (!isReset(node)) continue;
      const parsed = parseResetTime(node.data);
      if (!parsed) continue;
      active.add(node);
      let label = annotations.get(node);
      if (!label) {
        label = document.createElement('span');
        label.setAttribute(mark, '');
        label.style.cssText = 'font-size:0.9em; margin-inline-start:0.4em; overflow-wrap:anywhere;';
        annotations.set(node, label);
      }
      const text = `→ ${formatLocalTime(parsed.date, parsed.hasSeconds)} (local)`;
      const title = `Original: ${node.data.trim()} (UTC+8 / Singapore)\nLocal zone: ${localZone}`;
      if (label.textContent !== text) label.textContent = text;
      if (label.title !== title) label.title = title;
      if (label.getAttribute('aria-label') !== text) label.setAttribute('aria-label', text);
      if (label.parentNode !== node.parentNode || label.previousSibling !== node) {
        node.parentNode?.insertBefore(label, node.nextSibling);
      }
    }
  }
  for (const [node, label] of annotations) {
    if (!active.has(node)) {
      label.remove();
      annotations.delete(node);
    }
  }
  observer.observe(body, { childList: true, characterData: true, subtree: true });
}

let scheduled = false;
function scheduleScan() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    scan();
  }, 0);
}

const observer = new MutationObserver(scheduleScan);
window.addEventListener('popstate', scheduleScan);
window.addEventListener('hashchange', scheduleScan);
if (document.body) scan();
else document.addEventListener('DOMContentLoaded', () => scan(), { once: true });
