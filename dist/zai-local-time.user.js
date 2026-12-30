// ==UserScript==
// @name         z.ai Local Time
// @namespace    zai-local-time
// @version      0.1.0
// @description  Adds your local time beside z.ai Coding Plan reset times.
// @match        https://z.ai/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function() {
	"use strict";
	var UTC8_OFFSET_MS = 288e5;
	var DAY_MS = 864e5;
	var RESET_PATTERN = /^(?:Reset\s+Time\s*[:：]?\s*)?(?:(\d{4})([-/.])(\d{1,2})\2(\d{1,2})[ T]+)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/i;
	function parseResetTime(text, nowMs = Date.now()) {
		const match = RESET_PATTERN.exec(text.trim());
		if (!match) return null;
		const [, yearText, , monthText, dayText, hourText, minuteText, secondText] = match;
		const hour = Number(hourText);
		const minute = Number(minuteText);
		const second = secondText === void 0 ? 0 : Number(secondText);
		if (hour > 23 || minute > 59 || second > 59) return null;
		const hasDate = yearText !== void 0;
		const singapore = new Date(nowMs + UTC8_OFFSET_MS);
		const year = hasDate ? Number(yearText) : singapore.getUTCFullYear();
		const month = hasDate ? Number(monthText) - 1 : singapore.getUTCMonth();
		const day = hasDate ? Number(dayText) : singapore.getUTCDate();
		if (hasDate && (year < 1900 || year > 9999)) return null;
		const sourceMs = Date.UTC(year, month, day, hour, minute, second);
		const source = new Date(sourceMs);
		if (source.getUTCFullYear() !== year || source.getUTCMonth() !== month || source.getUTCDate() !== day || source.getUTCHours() !== hour || source.getUTCMinutes() !== minute || source.getUTCSeconds() !== second) return null;
		let timestamp = sourceMs - UTC8_OFFSET_MS;
		if (!hasDate && timestamp <= nowMs) timestamp += DAY_MS;
		return {
			date: new Date(timestamp),
			hasSeconds: secondText !== void 0
		};
	}
	var formatters = new Map();
	function formatLocalTime(date, hasSeconds = false, locale, timeZone) {
		const key = `${locale ?? ""}|${timeZone ?? ""}|${hasSeconds ? "s" : ""}`;
		let formatter = formatters.get(key);
		if (!formatter) {
			formatter = new Intl.DateTimeFormat(locale, {
				year: "numeric",
				month: "short",
				day: "numeric",
				hour: "numeric",
				minute: "2-digit",
				...hasSeconds ? { second: "2-digit" } : {},
				timeZoneName: "short",
				...timeZone ? { timeZone } : {}
			});
			formatters.set(key, formatter);
		}
		return formatter.format(date);
	}
	function localTimeZone() {
		return Intl.DateTimeFormat().resolvedOptions().timeZone;
	}
	var mark = "data-zai-local-time";
	var annotations = new Map();
	var localZone = localTimeZone();
	function textWithoutAnnotations(element) {
		let text = "";
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const node = walker.currentNode;
			if (node.parentElement?.closest(`[${mark}]`)) continue;
			text += node.data;
		}
		return text;
	}
	function isReset(node) {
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
	function isManageApiKeyPath(pathname) {
		return pathname === "/manage-apikey" || pathname.startsWith("/manage-apikey/");
	}
	function scan() {
		const body = document.body;
		if (!body) return;
		observer.disconnect();
		const active = new Set();
		if (isManageApiKeyPath(location.pathname)) {
			const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
			while (walker.nextNode()) {
				const node = walker.currentNode;
				if (node.parentElement?.closest(`[${mark}], script, style, textarea, input, select, [contenteditable]:not([contenteditable="false"])`)) continue;
				if (!isReset(node)) continue;
				const parsed = parseResetTime(node.data);
				if (!parsed) continue;
				active.add(node);
				let label = annotations.get(node);
				if (!label) {
					label = document.createElement("span");
					label.setAttribute(mark, "");
					label.style.cssText = "font-size:0.9em; margin-inline-start:0.4em; overflow-wrap:anywhere;";
					annotations.set(node, label);
				}
				const text = `→ ${formatLocalTime(parsed.date, parsed.hasSeconds)} (local)`;
				const title = `Original: ${node.data.trim()} (UTC+8 / Singapore)\nLocal zone: ${localZone}`;
				if (label.textContent !== text) label.textContent = text;
				if (label.title !== title) label.title = title;
				if (label.getAttribute("aria-label") !== text) label.setAttribute("aria-label", text);
				if (label.parentNode !== node.parentNode || label.previousSibling !== node) node.parentNode?.insertBefore(label, node.nextSibling);
			}
		}
		for (const [node, label] of annotations) if (!active.has(node)) {
			label.remove();
			annotations.delete(node);
		}
		observer.observe(body, {
			childList: true,
			characterData: true,
			subtree: true
		});
	}
	var scheduled = false;
	function scheduleScan() {
		if (scheduled) return;
		scheduled = true;
		setTimeout(() => {
			scheduled = false;
			scan();
		}, 0);
	}
	var observer = new MutationObserver(scheduleScan);
	window.addEventListener("popstate", scheduleScan);
	window.addEventListener("hashchange", scheduleScan);
	if (document.body) scan();
	else document.addEventListener("DOMContentLoaded", () => scan(), { once: true });
})();
