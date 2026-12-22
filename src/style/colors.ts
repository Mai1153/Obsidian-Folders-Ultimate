/**
 * Colors are stored either as a preset id (a theme variable, so it follows light and dark themes) or as any
 * CSS color the user picked, usually `#rrggbb`.
 */

export interface PresetColor {
	id: string
	name: string
	css: string
}

export const PRESET_COLORS: PresetColor[] = [
	{ id: 'accent', name: 'Accent', css: 'var(--color-accent)' },
	{ id: 'red', name: 'Red', css: 'var(--color-red)' },
	{ id: 'orange', name: 'Orange', css: 'var(--color-orange)' },
	{ id: 'yellow', name: 'Yellow', css: 'var(--color-yellow)' },
	{ id: 'green', name: 'Green', css: 'var(--color-green)' },
	{ id: 'cyan', name: 'Cyan', css: 'var(--color-cyan)' },
	{ id: 'blue', name: 'Blue', css: 'var(--color-blue)' },
	{ id: 'purple', name: 'Purple', css: 'var(--color-purple)' },
	{ id: 'pink', name: 'Pink', css: 'var(--color-pink)' },
	{ id: 'gray', name: 'Gray', css: 'var(--text-muted)' },
]

const PRESETS = new Map(PRESET_COLORS.map(color => [color.id, color]))

export interface PalettePreset {
	name: string
	colors: string[]
}

export const PALETTE_PRESETS: PalettePreset[] = [
	{ name: 'Theme colors', colors: ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'] },
	// the colors of the "Colored Sidebar Items" snippet by CyanVoxel (MIT)
	{
		name: 'Colored sidebar',
		colors: ['#52eea3', '#51e1e9', '#54b6f8', '#437cf3', '#9446f8', '#c952ed', '#e54f9b', '#e3365e'],
	},
	{ name: 'Rainbow', colors: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6'] },
	{ name: 'Pastel', colors: ['#f4a6a6', '#f6c89f', '#f3e3a1', '#b5e3b0', '#a8d8ea', '#b7b5f0', '#e3b5e6'] },
	{ name: 'Sunset', colors: ['#ffd166', '#f78c6b', '#ef476f', '#a23b72'] },
	{ name: 'Ocean', colors: ['#90e0ef', '#00b4d8', '#0077b6', '#03045e'] },
	{ name: 'Forest', colors: ['#d8f3dc', '#95d5b2', '#52b788', '#2d6a4f', '#1b4332'] },
	{ name: 'Accent shades', colors: ['#ffffff', 'accent', '#000000'] },
]

const isBrowserColor = (value: string): boolean =>
	typeof CSS !== 'undefined' && CSS.supports('color', value)

export const isPresetColor = (value: string): boolean => PRESETS.has(value)

export const isColor = (value: unknown): value is string =>
	typeof value === 'string' && value.trim() !== '' && (PRESETS.has(value) || isBrowserColor(value))

/** Stored value → CSS value. */
export const colorToCss = (value: string): string => PRESETS.get(value)?.css ?? value

export const colorName = (value: string): string => PRESETS.get(value)?.name ?? value.toUpperCase()

/** `amount`% of `color` blended with `other` (any CSS color expression). */
export const mix = (color: string, amount: number, other = 'transparent'): string => {
	const clamped = Math.max(0, Math.min(100, Math.round(amount)))
	if (clamped >= 100) return color
	return `color-mix(in oklab, ${color} ${clamped}%, ${other})`
}

/**
 * Color at position `t` (0..1) along the palette, interpolating between neighbouring stops.
 */
export function gradientAt(palette: string[], t: number): string {
	if (!palette.length) return 'var(--color-accent)'
	if (palette.length === 1) return colorToCss(palette[0])

	const scaled = Math.max(0, Math.min(1, t)) * (palette.length - 1)
	const index = Math.min(Math.floor(scaled), palette.length - 2)
	const local = scaled - index
	const from = colorToCss(palette[index])
	const to = colorToCss(palette[index + 1])
	if (local < 0.005) return from
	if (local > 0.995) return to
	return `color-mix(in oklab, ${from} ${Math.round((1 - local) * 100)}%, ${to})`
}

/** Best-effort `#rrggbb` for `<input type="color">`, which accepts nothing else. */
export function toHex(value: string | undefined): string {
	if (!value) return '#888888'
	if (/^#[0-9a-f]{6}$/i.test(value)) return value
	const probe = document.body.createDiv()
	probe.style.color = colorToCss(value)
	const rgb = getComputedStyle(probe).color
	probe.remove()
	const match = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(rgb)
	if (!match) return '#888888'
	return '#' + match.slice(1, 4).map(part => Number(part).toString(16).padStart(2, '0')).join('')
}