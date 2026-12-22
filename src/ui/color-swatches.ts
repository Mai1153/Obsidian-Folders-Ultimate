import { setIcon } from 'obsidian'

import { colorName, colorToCss, isPresetColor, PRESET_COLORS, toHex } from '@/style/colors'

export interface SwatchRow {
	el: HTMLElement
	setValue: (value: string | undefined) => void
}

/**
 * A row of color swatches: "none", the theme presets and a free color picker.
 * `onPick` receives a preset id, a `#rrggbb` value or `undefined` for none.
 */
export function createSwatchRow(
	parent: HTMLElement,
	initial: string | undefined,
	onPick: (value: string | undefined) => void,
	options: { allowNone?: boolean, describe?: (text: string) => void } = {},
): SwatchRow {
	const row = parent.createDiv({ cls: 'fu-swatches' })
	const swatches = new Map<string, HTMLElement>()
	let value = initial

	const pick = (next: string | undefined) => {
		value = next
		sync()
		onPick(next)
	}

	if (options.allowNone !== false) {
		const none = row.createEl('button', { cls: 'fu-swatch is-none', attr: { 'aria-label': 'None' } })
		setIcon(none, 'ban')
		none.addEventListener('click', () => pick(undefined))
		swatches.set('', none)
	}

	for (const color of PRESET_COLORS) {
		const swatch = row.createEl('button', { cls: 'fu-swatch', attr: { 'aria-label': color.name } })
		swatch.setCssProps({ '--fu-swatch': color.css })
		swatch.addEventListener('click', () => pick(color.id))
		swatches.set(color.id, swatch)
	}

	const custom = row.createEl('label', { cls: 'fu-swatch is-custom', attr: { 'aria-label': 'Custom color' } })
	const input = custom.createEl('input', { attr: { 'type': 'color', 'aria-label': 'Custom color' } })
	input.addEventListener('input', () => {
		value = input.value
		sync()
	})
	input.addEventListener('change', () => pick(input.value))
	setIcon(custom.createSpan({ cls: 'fu-swatch-plus' }), 'pipette')

	const sync = () => {
		const current = value ?? ''
		const isCustom = current !== '' && !isPresetColor(current)
		for (const [id, el] of swatches) el.toggleClass('is-selected', id === current)
		custom.toggleClass('is-selected', isCustom)
		custom.setCssProps({ '--fu-swatch': isCustom ? colorToCss(current) : '' })
		if (isCustom) input.value = toHex(current)
		options.describe?.(current ? colorName(current) : 'None')
	}
	sync()

	return {
		el: row,
		setValue: next => {
			value = next
			sync()
		},
	}
}

void `css
.fu-swatches {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	padding: 4px 0;

	.fu-swatch {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		min-width: 24px;
		padding: 0;
		border-radius: 50%;
		border: 2px solid transparent;
		background-color: var(--fu-swatch, var(--background-modifier-hover));
		box-shadow: inset 0 0 0 1px var(--background-modifier-border);
		cursor: pointer;
		--icon-size: 14px;

		&:hover {
			transform: scale(1.1);
		}

		&.is-selected {
			border-color: var(--text-normal);
		}

		&.is-none, &.is-custom:not(.is-selected) {
			color: var(--text-muted);
		}

		&.is-custom input {
			position: absolute;
			inset: 0;
			opacity: 0;
			width: 100%;
			height: 100%;
			cursor: pointer;
		}

		&.is-custom.is-selected .fu-swatch-plus {
			display: none;
		}
	}
}
`