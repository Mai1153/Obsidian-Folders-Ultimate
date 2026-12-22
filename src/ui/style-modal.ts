/**
 * "Edit style" dialog: icon, icon color, name color, background, bold, italic, size and, for folders,
 * whether the colors are passed down to the folder's contents. Every change is applied immediately,
 * with a live preview row at the top.
 */
import { App, Modal, Setting } from 'obsidian'

import { colorToCss, mix } from '@/style/colors'
import { drawIcon, NO_ICON } from '@/style/icons'
import { cleanStyle } from '@/style/style-data'
import { createSwatchRow } from '@/ui/color-swatches'
import { IconPickerModal } from '@/ui/icon-picker'
import type FoldersUltimate from '@/plugin'
import type { IconValue, ItemStyle, TextSize } from '@/types'

export interface StyleTarget {
	heading: string
	/** Name shown in the preview row. */
	name: string
	isFolder: boolean
	/** Icon shown in the preview when the style sets none. */
	fallbackIcon: IconValue | null
	initial: ItemStyle
	/** Show the icon rows (off for the "all folders / all files" defaults, whose icons live in the settings). */
	withIcon?: boolean
	/** Show "Pass colors to contents". */
	withInherit?: boolean
	onChange: (style: ItemStyle) => void
}

type ColorField = 'iconColor' | 'textColor' | 'background'

export class StyleModal extends Modal {
	private style: ItemStyle
	private previewEl!: HTMLElement
	private previewIconEl!: HTMLElement
	private readonly syncers: (() => void)[] = []

	constructor(app: App, private readonly plugin: FoldersUltimate, private readonly target: StyleTarget) {
		super(app)
		this.style = { ...target.initial }
	}

	onOpen(): void {
		const { contentEl, modalEl } = this
		modalEl.addClass('fu-modal', 'fu-style-modal')
		this.setTitle(this.target.heading)

		this.previewEl = contentEl.createDiv({ cls: 'fu-preview' })
		this.previewIconEl = this.previewEl.createSpan({ cls: 'fu-preview-icon' })
		this.previewEl.createSpan({ cls: 'fu-preview-name', text: this.target.name })

		if (this.target.withIcon !== false) {
			this.iconSetting(this.target.isFolder ? 'Icon (closed folder)' : 'Icon', 'icon')
			if (this.target.isFolder) this.iconSetting('Icon (open folder)', 'iconOpen')
		}

		this.colorSetting('Icon color', 'iconColor')
		this.colorSetting('Name color', 'textColor')
		this.colorSetting('Background', 'background')

		new Setting(contentEl).setName('Bold').addToggle(toggle => {
			toggle.onChange(value => this.update({ bold: value }))
			this.syncers.push(() => void toggle.setValue(Boolean(this.style.bold)))
		})
		new Setting(contentEl).setName('Italic').addToggle(toggle => {
			toggle.onChange(value => this.update({ italic: value }))
			this.syncers.push(() => void toggle.setValue(Boolean(this.style.italic)))
		})
		new Setting(contentEl).setName('Text size').addDropdown(dropdown => {
			dropdown
				.addOptions({ small: 'Small', normal: 'Normal', large: 'Large' })
				.onChange(value => this.update({ size: value === 'normal' ? undefined : value as TextSize }))
			this.syncers.push(() => void dropdown.setValue(this.style.size ?? 'normal'))
		})
		if (this.target.withInherit) {
			new Setting(contentEl)
				.setName('Pass colors to contents')
				.setDesc('Subfolders and notes inside take over the icon and name color, ' +
					'fading with every level (see "Fade per level" in the settings).')
				.addToggle(toggle => {
					toggle.onChange(value => this.update({ inherit: value }))
					this.syncers.push(() => void toggle.setValue(Boolean(this.style.inherit)))
				})
		}

		new Setting(contentEl)
			.addButton(button => button.setButtonText('Reset').onClick(() => {
				this.style = {}
				this.emit()
				this.sync()
			}))
			.addButton(button => button.setButtonText('Done').setCta().onClick(() => this.close()))

		this.sync()
	}

	onClose(): void {
		this.contentEl.empty()
	}

	private update(patch: Partial<ItemStyle>): void {
		this.style = { ...this.style, ...patch }
		this.emit()
		this.updatePreview()
	}

	private emit(): void {
		this.target.onChange(cleanStyle(this.style))
	}

	private sync(): void {
		for (const sync of this.syncers) sync()
		this.updatePreview()
	}

	private updatePreview(): void {
		const { style } = this
		const strength = this.plugin.settings.appearance.backgroundStrength
		this.previewEl.setCssProps({
			'--fu-preview-icon': style.iconColor ? colorToCss(style.iconColor) : '',
			'--fu-preview-text': style.textColor ? colorToCss(style.textColor) : '',
			'--fu-preview-bg': style.background ? mix(colorToCss(style.background), strength) : '',
		})
		this.previewEl.toggleClass('is-bold', Boolean(style.bold))
		this.previewEl.toggleClass('is-italic', Boolean(style.italic))
		this.previewEl.toggleClass('is-small', style.size === 'small')
		this.previewEl.toggleClass('is-large', style.size === 'large')

		const icon = style.icon ?? this.target.fallbackIcon
		if (icon && icon !== NO_ICON) drawIcon(this.previewIconEl, icon, this.plugin.customIcons)
		else this.previewIconEl.empty()
	}

	private iconSetting(name: string, field: 'icon' | 'iconOpen'): void {
		const setting = new Setting(this.contentEl).setName(name)
		const previewEl = setting.controlEl.createSpan({ cls: 'fu-setting-icon' })
		setting
			.addButton(button => button.setButtonText('Choose…').onClick(() => {
				new IconPickerModal(this.app, this.plugin, {
					title: name,
					current: this.style[field],
					resetLabel: field === 'icon' ? 'Default icon' : 'Same as closed',
					allowNone: field === 'icon',
					onChoose: icon => {
						this.update({ [field]: icon })
						sync()
					},
				}).open()
			}))
		const sync = () => {
			const value = this.style[field]
			setting.setDesc(value ? describeIcon(value) : field === 'icon' ? 'Default' : 'Same as closed')
			if (value && value !== NO_ICON) drawIcon(previewEl, value, this.plugin.customIcons)
			else previewEl.empty()
		}
		this.syncers.push(sync)
	}

	private colorSetting(name: string, field: ColorField): void {
		const setting = new Setting(this.contentEl).setName(name)
		setting.settingEl.addClass('fu-color-setting')
		const row = createSwatchRow(setting.settingEl, this.style[field], value => this.update({ [field]: value }), {
			describe: text => {
				setting.setDesc(text)
			},
		})
		this.syncers.push(() => row.setValue(this.style[field]))
	}
}

export function describeIcon(value: IconValue): string {
	if (value === NO_ICON) return 'No icon'
	if (value.startsWith('emoji:')) return `Emoji ${value.slice(6)}`
	if (value.startsWith('custom:')) return `Image: ${value.slice(7)}`
	return value
}

void `css
.fu-preview {
	display: flex;
	align-items: center;
	gap: var(--size-4-2);
	padding: var(--size-4-2) var(--size-4-3);
	border-radius: var(--radius-s);
	border: 1px solid var(--background-modifier-border);
	background-color: var(--fu-preview-bg, transparent);
	font-size: var(--nav-item-size, var(--font-ui-small));

	&.is-bold .fu-preview-name { font-weight: var(--font-semibold, 600); }
	&.is-italic .fu-preview-name { font-style: italic; }
	&.is-small { font-size: calc(var(--nav-item-size, var(--font-ui-small)) * 0.9); }
	&.is-large { font-size: calc(var(--nav-item-size, var(--font-ui-small)) * 1.15); }
}

.fu-preview-icon {
	display: inline-flex;
	color: var(--fu-preview-icon, var(--icon-color));
	--icon-size: 16px;

	img { width: 16px; height: 16px; object-fit: contain; }
}

.fu-preview-name {
	color: var(--fu-preview-text, var(--nav-item-color));
}

.fu-setting-icon {
	display: inline-flex;
	align-items: center;
	--icon-size: 18px;

	img { width: 18px; height: 18px; object-fit: contain; }
	&.is-emoji { font-size: 18px; }
}

.setting-item.fu-color-setting {
	flex-wrap: wrap;

	.fu-swatches {
		width: 100%;
	}
}
`