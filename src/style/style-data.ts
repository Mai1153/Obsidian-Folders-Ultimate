import { isColor } from '@/style/colors'
import type { AppearanceSettings, ItemStyle, StyleRule } from '@/types'

export const DEFAULT_APPEARANCE: AppearanceSettings = {
	showIcons: true,
	folderIcon: 'folder',
	folderOpenIcon: 'folder-open',
	fileIcon: 'file-text',
	fileTypeIcons: true,
	fileTypeColors: true,
	folderIconColor: '',
	fileIconColor: '',
	iconSize: 16,
	hideFileExtensionBadge: false,

	folderDefaults: {},
	fileDefaults: {},

	colorMode: 'off',
	palette: ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'],
	colorScope: 'root',
	colorText: true,
	colorIcons: true,
	colorBackground: false,
	colorGuides: true,
	inheritColors: true,
	depthFade: 15,
	backgroundStrength: 15,

	rules: [],
}

/** Drops empty and invalid fields; a style with nothing left becomes `{}`. */
export function cleanStyle(style: ItemStyle): ItemStyle {
	const out: ItemStyle = {}
	if (typeof style.icon === 'string' && style.icon) out.icon = style.icon
	if (typeof style.iconOpen === 'string' && style.iconOpen) out.iconOpen = style.iconOpen
	if (isColor(style.iconColor)) out.iconColor = style.iconColor
	if (isColor(style.textColor)) out.textColor = style.textColor
	if (isColor(style.background)) out.background = style.background
	if (style.bold === true) out.bold = true
	if (style.italic === true) out.italic = true
	if (style.size === 'small' || style.size === 'large') out.size = style.size
	if (style.inherit === true) out.inherit = true
	return out
}

export const isEmptyStyle = (style: ItemStyle): boolean => Object.keys(style).length === 0

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value)

/** Merges stored appearance settings over the defaults and validates them. */
export function sanitizeAppearance(raw: unknown): AppearanceSettings {
	const data = isObject(raw) ? raw : {}
	const out = { ...DEFAULT_APPEARANCE, ...data }
	out.folderDefaults = cleanStyle(isObject(data.folderDefaults) ? data.folderDefaults : {})
	out.fileDefaults = cleanStyle(isObject(data.fileDefaults) ? data.fileDefaults : {})
	out.palette = Array.isArray(data.palette) ? data.palette.filter(isColor) : [...DEFAULT_APPEARANCE.palette]
	out.rules = Array.isArray(data.rules)
		? (data.rules as unknown[]).filter(isObject).map(rule => sanitizeRule(rule))
		: []
	return out
}

function sanitizeRule(rule: Record<string, unknown>): StyleRule {
	return {
		id: typeof rule.id === 'string' ? rule.id : newRuleId(),
		enabled: rule.enabled !== false,
		name: typeof rule.name === 'string' ? rule.name : '',
		pattern: typeof rule.pattern === 'string' ? rule.pattern : '',
		target: rule.target === 'files' || rule.target === 'folders' ? rule.target : 'all',
		style: cleanStyle(isObject(rule.style) ? rule.style : {}),
	}
}

export const newRuleId = (): string => Math.random().toString(36).slice(2, 10)

export function sanitizeStyles(raw: unknown): Record<string, ItemStyle> {
	const styles: Record<string, ItemStyle> = {}
	if (!isObject(raw)) return styles
	for (const [path, value] of Object.entries(raw)) {
		const style = cleanStyle(isObject(value) ? value : {})
		if (!isEmptyStyle(style)) styles[path] = style
	}
	return styles
}

/** Re-keys `oldPath` and everything inside it after a rename or move. Returns whether anything changed. */
export function moveStyles(styles: Record<string, ItemStyle>, oldPath: string, newPath: string): boolean {
	let changed = false
	const prefix = `${oldPath}/`
	for (const key of Object.keys(styles)) {
		let next: string | null = null
		if (key === oldPath) next = newPath
		else if (key.startsWith(prefix)) next = newPath + key.slice(oldPath.length)
		if (next === null || next === key) continue
		styles[next] = styles[key]
		delete styles[key]
		changed = true
	}
	return changed
}

/** Removes `path` and everything inside it. Returns whether anything changed. */
export function removeStyles(styles: Record<string, ItemStyle>, path: string): boolean {
	let changed = false
	const prefix = `${path}/`
	for (const key of Object.keys(styles)) {
		if (key === path || key.startsWith(prefix)) {
			delete styles[key]
			changed = true
		}
	}
	return changed
}

/** Copies the styles of `sourcePath` and everything inside it to `copyPath`. */
export function copyStyles(styles: Record<string, ItemStyle>, sourcePath: string, copyPath: string): void {
	const prefix = `${sourcePath}/`
	for (const [key, style] of Object.entries(styles)) {
		if (key === sourcePath) styles[copyPath] = structuredClone(style)
		else if (key.startsWith(prefix)) styles[copyPath + key.slice(sourcePath.length)] = structuredClone(style)
	}
}