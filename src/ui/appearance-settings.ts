/**
 * Settings pages for icons, colors and rules.
 */
import { Notice, setIcon } from 'obsidian'
import type { Setting, SettingDefinition, SettingDefinitionItem } from 'obsidian'

import { colorName, colorToCss, gradientAt, PALETTE_PRESETS, toHex } from '@/style/colors'
import { chooseFiles, iconLabel } from '@/style/custom-icons'
import { CUSTOM_PREFIX, drawIcon, NO_ICON } from '@/style/icons'
import { DEFAULT_APPEARANCE, newRuleId } from '@/style/style-data'
import { createSwatchRow } from '@/ui/color-swatches'
import { IconPickerModal, uploadIcons } from '@/ui/icon-picker'
import { ConfirmModal } from '@/ui/modal'
import { describeIcon, StyleModal } from '@/ui/style-modal'
import type { AppearanceSettings, IconValue, ItemStyle, StyleRule } from '@/types'
import type { SettingsTab } from '@/ui/settings'

type IconKey = 'folderIcon' | 'folderOpenIcon' | 'fileIcon'
type ColorKey = 'folderIconColor' | 'fileIconColor'

export function appearanceDefinitions(tab: SettingsTab): SettingDefinitionItem[] {
	const appearance = () => tab.plugin.settings.appearance
	const save = () => void tab.plugin.saveAndRestyle()
	const colorsOn = () => appearance().colorMode !== 'off'

	return [
		{
			type: 'group',
			heading: 'Appearance',
			items: [
				{
					type: 'page',
					name: 'Icons',
					desc: 'Icons for all folders and notes, per file type, and your own images',
					displayValue: () => appearance().showIcons ? 'On' : 'Off',
					items: [
						{
							type: 'group',
							heading: 'Icons for everything',
							items: [
								{
									name: 'Show icons',
									desc: 'Show an icon in front of every folder and file',
									control: { type: 'toggle', key: 'appearance.showIcons' },
								},
								iconDefinition(tab, 'Folder icon', 'Icon of every collapsed folder', 'folderIcon'),
								iconDefinition(
									tab, 'Open folder icon', 'Icon of every expanded folder', 'folderOpenIcon'),
								iconDefinition(tab, 'Note icon', 'Icon of every Markdown note', 'fileIcon'),
								colorDefinition(tab, 'Folder icon color', 'folderIconColor'),
								colorDefinition(tab, 'File icon color', 'fileIconColor'),
								{
									name: 'Icons per file type',
									desc: 'Give PDFs, images, canvases, code… their own icon',
									control: { type: 'toggle', key: 'appearance.fileTypeIcons' },
								},
								{
									name: 'Colors per file type',
									desc: 'Color the file type icons (PDF red, images purple…)',
									control: { type: 'toggle', key: 'appearance.fileTypeColors' },
								},
								{
									name: 'Icon size',
									control: {
										type: 'slider',
										key: 'appearance.iconSize',
										min: 10,
										max: 28,
										step: 1,
										displayFormat: value => `${value}px`,
									},
								},
								{
									name: 'Hide file extension labels',
									desc: 'Hide the small PDF, PNG… label next to file names',
									control: { type: 'toggle', key: 'appearance.hideFileExtensionBadge' },
								},
							],
						},
						{
							type: 'group',
							heading: 'Your images',
							items: [
								{
									name: 'Upload images',
									desc: 'SVG, PNG, JPG, WebP, GIF or AVIF, up to 512 KB each. ' +
										'Stored in the plugin folder, not among your notes.',
									render: setting => void setting.addButton(button => button
										.setButtonText('Upload…')
										.onClick(async () => {
											const added = await uploadIcons(tab.plugin, await chooseFiles())
											if (added.length) {
												new Notice(`Uploaded ${added.length} image(s).`)
												tab.update()
											}
										})),
								},
								...tab.plugin.customIcons.list().map(name => customIconDefinition(tab, name)),
							],
						},
					],
				},
				{
					type: 'page',
					name: 'Colors',
					desc: 'One color for everything, palettes and gradients, and fading per level',
					displayValue: () => ({
						off: 'Off',
						single: 'Single color',
						palette: 'Palette',
						gradient: 'Gradient',
					})[appearance().colorMode],
					items: [
						{
							type: 'group',
							heading: 'Style for all folders and files',
							items: [
								defaultsDefinition(tab, 'folder'),
								defaultsDefinition(tab, 'file'),
							],
						},
						{
							type: 'group',
							heading: 'Automatic folder colors',
							items: [
								{
									name: 'Mode',
									desc: createFragment(frag => {
										frag.createEl('ul', undefined, list => {
											list.createEl('li', { text: 'Single color — one color for every folder' })
											list.createEl('li', { text: 'Palette — one color after another' })
											list.createEl('li', { text: 'Gradient — smooth blend of the colors' })
										})
										frag.append('Colors follow the order shown in the explorer, including custom ' +
											'order and pins. A color set on a single folder always wins.')
									}),
									render: setting => void setting.addDropdown(dropdown => dropdown
										.addOptions({
											off: 'Off', single: 'Single color',
											palette: 'Palette', gradient: 'Gradient',
										})
										.setValue(appearance().colorMode)
										.onChange(value => {
											appearance().colorMode = value as AppearanceSettings['colorMode']
											tab.refreshDomState()
											save()
										})),
								},
								{
									name: 'Palette',
									desc: 'Click a color to remove it, click + to add one. ' +
										'"Single color" uses the first color.',
									visible: colorsOn,
									render: setting => renderPaletteEditor(tab, setting),
								},
								{
									name: 'Palette presets',
									visible: colorsOn,
									render: setting => void setting.addDropdown(dropdown => {
										dropdown.addOption('', 'Choose a preset…')
										PALETTE_PRESETS.forEach((preset, index) => {
											dropdown.addOption(String(index), preset.name)
										})
										dropdown.onChange(value => {
											if (value === '') return
											appearance().palette = [...PALETTE_PRESETS[Number(value)].colors]
											save()
											tab.update()
										})
									}),
								},
								{
									name: 'Color',
									visible: colorsOn,
									control: {
										type: 'dropdown',
										key: 'appearance.colorScope',
										options: {
											root: 'Top-level folders (contents fade by level)',
											siblings: 'Every level (subfolders get their own colors)',
										},
									},
								},
								{
									name: 'Pass colors to contents',
									desc: 'Subfolders and notes take over the color of their folder',
									visible: colorsOn,
									control: { type: 'toggle', key: 'appearance.inheritColors' },
								},
								{
									name: 'Fade per level',
									desc: 'How much a passed-down color fades toward the normal color with every level',
									visible: colorsOn,
									control: {
										type: 'slider',
										key: 'appearance.depthFade',
										min: 0,
										max: 40,
										step: 1,
										displayFormat: value => `${value}%`,
									},
								},
								{
									name: 'Color folder names',
									visible: colorsOn,
									control: { type: 'toggle', key: 'appearance.colorText' },
								},
								{
									name: 'Color icons',
									visible: colorsOn,
									control: { type: 'toggle', key: 'appearance.colorIcons' },
								},
								{
									name: 'Color folder backgrounds',
									visible: colorsOn,
									control: { type: 'toggle', key: 'appearance.colorBackground' },
								},
								{
									name: 'Color indentation guides',
									visible: colorsOn,
									control: { type: 'toggle', key: 'appearance.colorGuides' },
								},
								{
									name: 'Background strength',
									desc: 'Strength of all background colors',
									control: {
										type: 'slider',
										key: 'appearance.backgroundStrength',
										min: 5,
										max: 60,
										step: 1,
										displayFormat: value => `${value}%`,
									},
								},
								{
									name: 'Colored sidebar look',
									desc: 'A colorful gradient with bold folders and tinted backgrounds, ' +
										'inspired by the "Colored Sidebar Items" snippet',
									render: setting => void setting.addButton(button => button
										.setButtonText('Apply')
										.onClick(() => {
											Object.assign(appearance(), {
												colorMode: 'gradient',
												palette: [...PALETTE_PRESETS[1].colors],
												colorScope: 'root',
												inheritColors: true,
												depthFade: 20,
												colorText: true,
												colorIcons: true,
												colorBackground: true,
												colorGuides: true,
												backgroundStrength: 15,
											} satisfies Partial<AppearanceSettings>)
											appearance().folderDefaults = { ...appearance().folderDefaults, bold: true }
											save()
											tab.update()
										})),
								},
							],
						},
					],
				},
				{
					type: 'page',
					name: 'Rules',
					desc: 'Give every item that matches a pattern an icon and colors',
					displayValue: () => {
						const count = appearance().rules.length
						return count === 1 ? '1 rule' : `${count} rules`
					},
					items: [rulesList(tab)],
				},
			],
		},
	]
}

export function resetAllDefinition(tab: SettingsTab): SettingDefinition {
	return {
		name: 'Reset icons and styles',
		desc: 'Remove the icons and styles set on single items, or reset all appearance settings',
		render: setting => void setting
			.addButton(button => button.setButtonText('Clear item styles').onClick(() => {
				new ConfirmModal(tab.app, 'Clear item styles', confirmed => {
					if (!confirmed) return
					tab.plugin.settings.styles = {}
					void tab.plugin.saveAndRestyle()
				}, 'Remove the icon and style of every single folder and file?').open()
			}))
			.addButton(button => button.setButtonText('Reset appearance').setDestructive().onClick(() => {
				new ConfirmModal(tab.app, 'Reset appearance', confirmed => {
					if (!confirmed) return
					tab.plugin.settings.appearance = structuredClone(DEFAULT_APPEARANCE)
					void tab.plugin.saveAndRestyle()
					tab.update()
				}, 'Reset icons, colors and rules to the defaults? Item styles are kept.').open()
			})),
	}
}

// ---------------------------------------------------------------- pieces

function iconDefinition(tab: SettingsTab, name: string, desc: string, key: IconKey): SettingDefinition {
	return {
		name,
		desc,
		visible: () => tab.plugin.settings.appearance.showIcons,
		render: setting => {
			setting.controlEl.querySelectorAll('.fu-setting-icon').forEach(el => el.remove())
			const preview = setting.controlEl.createSpan({ cls: 'fu-setting-icon' })
			const sync = () => {
				const value = tab.plugin.settings.appearance[key]
				setting.setDesc(`${desc} — ${value ? describeIcon(value) : 'none'}`)
				if (value && value !== NO_ICON) drawIcon(preview, value, tab.plugin.customIcons)
				else preview.empty()
			}
			setting.addButton(button => button.setButtonText('Choose…').onClick(() => {
				new IconPickerModal(tab.app, tab.plugin, {
					title: name,
					current: tab.plugin.settings.appearance[key],
					resetLabel: 'Default',
					onChoose: (icon: IconValue | undefined) => {
						tab.plugin.settings.appearance[key] = icon ?? DEFAULT_APPEARANCE[key]
						sync()
						void tab.plugin.saveAndRestyle()
					},
				}).open()
			}))
			sync()
		},
	}
}

function colorDefinition(tab: SettingsTab, name: string, key: ColorKey): SettingDefinition {
	return {
		name,
		visible: () => tab.plugin.settings.appearance.showIcons,
		render: setting => {
			setting.settingEl.addClass('fu-color-setting')
			setting.settingEl.querySelectorAll(':scope > .fu-swatches').forEach(el => el.remove())
			const row = createSwatchRow(setting.settingEl, tab.plugin.settings.appearance[key] || undefined, value => {
				tab.plugin.settings.appearance[key] = value ?? ''
				void tab.plugin.saveAndRestyle()
			}, {
				describe: text => {
					setting.setDesc(text === 'None' ? 'Theme color' : text)
				},
			})
			return () => row.el.remove()
		},
	}
}

function customIconDefinition(tab: SettingsTab, name: string): SettingDefinition {
	return {
		name: iconLabel(name),
		desc: name,
		render: setting => {
			setting.controlEl.querySelectorAll('.fu-setting-icon').forEach(el => el.remove())
			const preview = setting.controlEl.createSpan({ cls: 'fu-setting-icon' })
			drawIcon(preview, `${CUSTOM_PREFIX}${name}`, tab.plugin.customIcons)
			setting.addExtraButton(button => button.setIcon('trash-2').setTooltip('Delete').onClick(async () => {
				await tab.plugin.customIcons.remove(name)
				const value = `${CUSTOM_PREFIX}${name}`
				for (const style of Object.values(tab.plugin.settings.styles)) {
					if (style.icon === value) delete style.icon
					if (style.iconOpen === value) delete style.iconOpen
				}
				void tab.plugin.saveAndRestyle()
				tab.update()
			}))
		},
	}
}

function defaultsDefinition(tab: SettingsTab, type: 'folder' | 'file'): SettingDefinition {
	const isFolder = type === 'folder'
	const key = isFolder ? 'folderDefaults' : 'fileDefaults'
	const name = isFolder ? 'All folders' : 'All files'
	return {
		name,
		desc: 'Name color, background, bold, italic and size for every ' + (isFolder ? 'folder' : 'file'),
		render: setting => {
			const summary = () => {
				const style = tab.plugin.settings.appearance[key]
				const parts: string[] = []
				if (style.textColor) parts.push(`name ${colorName(style.textColor)}`)
				if (style.iconColor) parts.push(`icon ${colorName(style.iconColor)}`)
				if (style.background) parts.push(`background ${colorName(style.background)}`)
				if (style.bold) parts.push('bold')
				if (style.italic) parts.push('italic')
				if (style.size) parts.push(style.size)
				setting.setDesc(parts.length ? parts.join(', ') : 'Theme defaults')
			}
			setting.addButton(button => button.setButtonText('Edit…').onClick(() => {
				new StyleModal(tab.app, tab.plugin, {
					heading: isFolder ? 'Style for all folders' : 'Style for all files',
					name: isFolder ? 'Folder' : 'Note',
					isFolder,
					fallbackIcon: tab.plugin.settings.appearance[isFolder ? 'folderIcon' : 'fileIcon'],
					initial: tab.plugin.settings.appearance[key],
					withIcon: false,
					onChange: (style: ItemStyle) => {
						tab.plugin.settings.appearance[key] = style
						summary()
						void tab.plugin.saveAndRestyle()
					},
				}).open()
			}))
			summary()
		},
	}
}

function renderPaletteEditor(tab: SettingsTab, setting: Setting): () => void {
	setting.settingEl.addClass('fu-palette-setting')
	setting.settingEl.querySelectorAll(':scope > .fu-palette').forEach(el => el.remove())
	const wrap = setting.settingEl.createDiv({ cls: 'fu-palette' })
	const chips = wrap.createDiv({ cls: ['fu-palette-chips', 'fu-swatches'] })
	const strip = wrap.createDiv({ cls: 'fu-palette-strip' })

	const render = () => {
		const { palette, colorMode } = tab.plugin.settings.appearance
		chips.empty()
		palette.forEach((color, index) => {
			const chip = chips.createEl('button', {
				cls: 'fu-swatch',
				attr: { 'aria-label': `${colorName(color)} — click to remove` },
			})
			chip.setCssProps({ '--fu-swatch': colorToCss(color) })
			chip.addEventListener('click', () => {
				palette.splice(index, 1)
				commit()
			})
		})
		const add = chips.createEl('label', { cls: 'fu-swatch is-custom', attr: { 'aria-label': 'Add color' } })
		const input = add.createEl('input', { attr: { type: 'color' } })
		input.value = toHex(palette[palette.length - 1])
		input.addEventListener('change', () => {
			palette.push(input.value)
			commit()
		})
		setIcon(add.createSpan({ cls: 'fu-swatch-plus' }), 'plus')

		// preview of the colors ten top-level folders would get
		strip.empty()
		const count = 10
		for (let i = 0; i < count; i++) {
			const color = colorMode === 'single' || !palette.length
				? colorToCss(palette[0] ?? 'accent')
				: colorMode === 'palette'
					? colorToCss(palette[i % palette.length])
					: gradientAt(palette, i / (count - 1))
			strip.createDiv({ cls: 'fu-palette-cell' }).setCssProps({ '--fu-swatch': color })
		}
	}
	const commit = () => {
		render()
		void tab.plugin.saveAndRestyle()
	}
	render()
	return () => wrap.remove()
}

function rulesList(tab: SettingsTab): SettingDefinitionItem {
	const rules = () => tab.plugin.settings.appearance.rules
	const save = () => void tab.plugin.saveAndRestyle()

	return {
		type: 'list',
		heading: 'Rules',
		emptyState: createFragment(frag => {
			frag.append('No rules yet. A rule gives every item that matches its pattern an icon and colors, ' +
				'e.g. ')
			frag.createEl('code', { text: 'Archive/**' })
			frag.append(', ')
			frag.createEl('code', { text: '*.pdf' })
			frag.append(' or ')
			frag.createEl('code', { text: '/Projects/*' })
			frag.append('. Patterns use the same syntax as the hide patterns. Rules higher up win.')
		}),
		addItem: {
			name: 'Add rule',
			action: () => {
				rules().push({ id: newRuleId(), enabled: true, name: '', pattern: '', target: 'all', style: {} })
				save()
				tab.update()
			},
		},
		onReorder: (from, to) => {
			const [moved] = rules().splice(from, 1)
			rules().splice(to, 0, moved)
			save()
			tab.update()
		},
		onDelete: index => {
			rules().splice(index, 1)
			save()
			tab.update()
		},
		items: rules().map((rule, index) => ruleDefinition(tab, rule, index)),
	}
}

function ruleDefinition(tab: SettingsTab, rule: StyleRule, index: number): SettingDefinition {
	const save = () => void tab.plugin.saveAndRestyle()
	return {
		id: rule.id,
		name: `Rule ${index + 1}`,
		aliases: [rule.pattern],
		render: setting => {
			setting.settingEl.addClass('fu-rule')
			const preview = setting.nameEl.createSpan({ cls: 'fu-setting-icon fu-rule-icon' })
			const sync = () => {
				setting.setName(`Rule ${index + 1}`)
				setting.nameEl.prepend(preview)
				const icon = rule.style.icon
				if (icon && icon !== NO_ICON) drawIcon(preview, icon, tab.plugin.customIcons)
				else preview.empty()
				preview.setCssProps({ color: rule.style.iconColor ? colorToCss(rule.style.iconColor) : '' })
			}
			setting
				.addText(text => text
					.setPlaceholder('Pattern, e.g. Archive/**')
					.setValue(rule.pattern)
					.onChange(value => {
						rule.pattern = value
						sync()
						save()
					}))
				.addDropdown(dropdown => dropdown
					.addOptions({ all: 'Files and folders', files: 'Files', folders: 'Folders' })
					.setValue(rule.target)
					.onChange(value => {
						rule.target = value as StyleRule['target']
						save()
					}))
				.addExtraButton(button => button.setIcon('palette').setTooltip('Icon and style').onClick(() => {
					new StyleModal(tab.app, tab.plugin, {
						heading: `Rule: ${rule.pattern || 'new rule'}`,
						name: rule.pattern || 'Example',
						isFolder: rule.target === 'folders',
						fallbackIcon: null,
						initial: rule.style,
						onChange: style => {
							rule.style = style
							sync()
							save()
						},
					}).open()
				}))
				.addToggle(toggle => toggle
					.setTooltip('Enabled')
					.setValue(rule.enabled)
					.onChange(value => {
						rule.enabled = value
						save()
					}))
			sync()
		},
	}
}

void `css
.setting-item.fu-palette-setting {
	flex-wrap: wrap;
}

.fu-palette {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: var(--size-4-2);
	padding-top: var(--size-4-2);

	.fu-palette-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.fu-palette-strip {
		display: flex;
		height: 18px;
		border-radius: var(--radius-s);
		overflow: hidden;
		border: 1px solid var(--background-modifier-border);
	}

	.fu-palette-cell {
		flex: 1;
		background-color: var(--fu-swatch);
	}
}

.fu-rule .fu-rule-icon {
	margin-inline-end: var(--size-4-2);
	vertical-align: middle;
}
`