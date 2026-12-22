import { App, PluginSettingTab } from 'obsidian'
import type { SettingDefinition, SettingDefinitionItem, SettingGroupItem } from 'obsidian'

import { appearanceDefinitions, resetAllDefinition } from '@/ui/appearance-settings'
import { logger } from '@/utils'
import type FoldersUltimate from '@/plugin'

export class SettingsTab extends PluginSettingTab {
	constructor(readonly app: App, readonly plugin: FoldersUltimate) {
		super(app, plugin)
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const [placement, copy, indicators, hidePatterns, advanced] = this.sortingDefinitions()
		const advancedGroup = advanced as { items?: SettingGroupItem[] }
		advancedGroup.items = [...advancedGroup.items ?? [], resetAllDefinition(this)]
		return [
			{
				type: 'group',
				heading: 'Sorting, pinning and hiding',
				items: [placement, copy, indicators, hidePatterns] as SettingDefinition[],
			},
			...appearanceDefinitions(this),
			advanced,
		]
	}

	/** Reads `a.b.c` paths, so appearance controls can use keys like `appearance.showIcons`. */
	getControlValue(key: string): unknown {
		let value: unknown = this.plugin.settings
		for (const part of key.split('.')) value = (value as Record<string, unknown> | undefined)?.[part]
		return value
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const parts = key.split('.')
		let target = this.plugin.settings as unknown as Record<string, unknown>
		for (const part of parts.slice(0, -1)) target = target[part] as Record<string, unknown>
		target[parts[parts.length - 1]] = value
		this.refreshDomState()
		await this.plugin.saveAndRestyle()
	}

	private sortingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'New item placement',
				desc: 'Placement of new items inside a folder',
				control: {
					type: 'dropdown',
					key: 'newItemPlacement',
					defaultValue: 'top',
					options: { top: 'Top', bottom: 'Bottom' },
				},
			},
			{
				name: 'Copy placement',
				desc: 'Placement of copied items relative to their originals',
				control: {
					type: 'dropdown',
					key: 'copyPlacement',
					defaultValue: 'above',
					options: { above: 'Above', below: 'Below' },
				},
			},
			{
				name: 'Show folder sort indicators',
				desc: 'Show a clickable sort indicator next to folder names on hover',
				render: setting => void setting.addToggle(toggle => toggle
					.setValue(this.plugin.settings.showFolderSortIndicators)
					.onChange(show => {
						this.plugin.settings.showFolderSortIndicators = show
						void this.plugin.saveSettings()
						this.plugin.explorerManager.syncIndicators()
					}),
				),
			},
			{
				name: 'Hide patterns',
				desc: createFragment(frag => {
					frag.append('Patterns matching items to hide, one per line.')
					frag.createEl('ul', undefined, list => {
						list.createEl('li', undefined, li => {
							li.createEl('code', { text: '*' })
							li.append(' — zero or more characters, except ')
							li.createEl('code', { text: '/' })
						})
						list.createEl('li', undefined, li => {
							li.createEl('code', { text: '**' })
							li.append(' — zero or more characters, including ')
							li.createEl('code', { text: '/' })
						})
						list.createEl('li', undefined, li => {
							li.createEl('code', { text: '?' })
							li.append(' — a single character, except ')
							li.createEl('code', { text: '/' })
						})
						list.createEl('li', undefined, li => {
							li.createEl('code', { text: '/pattern' })
							li.append(' — match from the root folder only')
						})
					})
					frag.append('Both pattern- and manually-hidden items can be revealed via "Show hidden" ' +
						`in the root sort menu.`)
				}),
				// `render` instead of `control`: a multi-line textarea needs custom wiring
				render: setting => void setting.addTextArea(ta => {
					ta.inputEl.rows = 7
					ta.inputEl.cols = 30
					return ta
						.setPlaceholder('any-1?3-*.md\n' +
							'/only-root.md\n' +
							'*/nested.*\n' +
							'deep/**/nested.png')
						.setValue(this.plugin.settings.hidePatterns.join('\n'))
						.onChange(value => {
							this.plugin.settings.hidePatterns = value.split('\n')
							this.plugin.hideManager.syncRegexes()
							void this.plugin.saveSettings()
							this.plugin.explorerManager.syncIndicators()
						})
				}),
			},
			{
				type: 'group',
				heading: 'Advanced',
				items: [
					{
						name: 'Persist order on create/delete',
						desc: createFragment(frag => {
							frag.append('Save the custom order to data.json immediately after files are ' +
								'created or deleted. ' +
								'Disable this if you sync your vault in real time ' +
								'(e.g. via Obsidian Sync, Google Drive, or iCloud) ' +
								'while Obsidian is running on multiple devices. ' +
								'Changes will then be saved later, after a drag-and-drop operation ' +
								'or an Obsidian restart.')
							frag.createEl('br')
							frag.createEl('a', {
								text: '(Issue #120)',
								href: 'https://github.com/kh4f/flexplorer/issues/120#issuecomment-3782479650',
							})
						}),
						control: { type: 'toggle', key: 'persistOrderOnCreateDelete' },
					},
					{
						name: 'Track file timestamps',
						desc: 'Store creation and modification timestamps in plugin settings for ' +
							'consistent ' +
							'date-based sorting across devices. When disabled, use Obsidian\'s file timestamps, ' +
							'which differ across devices.',
						render: setting => void setting.addToggle(toggle => toggle
							.setValue(this.plugin.settings.trackFileTimestamps)
							.onChange(enabled => {
								this.plugin.orderManager.setTrackFileTimestamps(enabled)
								void this.plugin.saveSettings()
								this.plugin.sortExplorer()
							}),
						),
					},
					{
						name: 'Debug mode',
						desc: 'Show debug logs in the DevTools console',
						// `render` instead of `control`: this toggle has a side effect (logger level)
						render: setting => void setting.addToggle(toggle => toggle
							.setValue(this.plugin.settings.debugMode)
							.onChange(enableDebugMode => {
								this.plugin.settings.debugMode = enableDebugMode
								logger.level = enableDebugMode ? 'debug' : 'silent'
								void this.plugin.saveSettings()
							}),
						),
					},
				],
			},
		]
	}
}