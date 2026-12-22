import { Menu, TAbstractFile, TFolder } from 'obsidian'

import { PRESET_COLORS } from '@/style/colors'
import { cleanStyle, isEmptyStyle } from '@/style/style-data'
import { IconPickerModal } from '@/ui/icon-picker'
import { ConfirmModal } from '@/ui/modal'
import { StyleModal } from '@/ui/style-modal'
import type FoldersUltimate from '@/plugin'
import type { FolderSortOrder, ItemStyle, SortOrder } from '@/types'

const SORT_OPTIONS: [string, SortOrder][] = [
	['Custom', 'custom'],
	['Name: A ↘ Z', 'byNameAsc'],
	['Name: Z ↘ A', 'byNameDesc'],
	['Created: new ↘ old', 'byCreatedTimeDesc'],
	['Created: old ↘ new', 'byCreatedTimeAsc'],
	['Modified: new ↘ old', 'byModifiedTimeDesc'],
	['Modified: old ↘ new', 'byModifiedTimeAsc'],
]

export function populateFileMenu(menu: Menu, file: TAbstractFile, plugin: FoldersUltimate): void {
	const fileSettings = plugin.orderManager.getItemSettings(file.path)

	if (file instanceof TFolder) {
		menu.addItem(item => {
			item.setTitle('Sort order').setIcon('sort-asc')
			const submenu = item.setSubmenu().setNoIcon()
			populateSortMenu(submenu, plugin, file.path)
		})
	}

	menu.addItem(item => item
		.setTitle(fileSettings.isPinned ? 'Unpin' : 'Pin')
		.setIcon(fileSettings.isPinned ? 'pin-off' : 'pin')
		.onClick(() => {
			const nextPinned = !fileSettings.isPinned
			plugin.orderManager.updateItemSettings(file.path, settings => {
				settings.isPinned = nextPinned
			})
			plugin.log(`Toggled pinned state for '${file.path}' to ${nextPinned}`)
			if (nextPinned) plugin.orderManager.move(file.path, file.path)
			void plugin.saveSettings()
			plugin.sortExplorer()
			plugin.explorerManager.syncIndicators()
		}),
	).addItem(item => item
		.setTitle(fileSettings.isHidden ? 'Unhide' : 'Hide')
		.setIcon(fileSettings.isHidden ? 'eye' : 'eye-off')
		.onClick(() => {
			const nextHidden = !fileSettings.isHidden
			plugin.orderManager.updateItemSettings(file.path, settings => {
				settings.isHidden = nextHidden
			})
			plugin.log(`Toggled hidden state for '${file.path}' to ${nextHidden}`)
			void plugin.saveSettings()
			plugin.explorerManager.syncIndicators()
			plugin.styleManager.scheduleRefresh()
		}),
	)
}

export function populateSortMenu(
	menu: Menu,
	plugin: FoldersUltimate,
	folderPath: string,
	onSelection?: () => void,
): Menu {
	const folderSettings = plugin.orderManager.getFolderSettings(folderPath)
	const currentSortOrder = folderSettings.sortOrder
	const defaultSortOrder = plugin.settings.defaultSortOrder
	const defaultSortTitle = getSortOrderTitle(defaultSortOrder)
	const options: [string, FolderSortOrder][] = [
		[`Default (${defaultSortTitle})`, 'default'],
		...SORT_OPTIONS,
	]
	options.forEach(([title, sortOrder]) => {
		menu.addItem(item => item
			.setTitle(title)
			.setChecked(currentSortOrder === sortOrder)
			.onClick(() => {
				onSelection?.()
				plugin.orderManager.updateFolderSettings(folderPath, settings => {
					settings.sortOrder = sortOrder
				})
				void plugin.saveSettings()
				plugin.sortExplorer()
				plugin.explorerManager.syncIndicators()
			}),
		)
	})

	const populatedMenu = menu
		.setNoIcon()
		.addSeparator()
		.addItem(item => item.setTitle('Save as custom')
			.setDisabled(plugin.orderManager.resolveSortOrder(folderSettings) === 'custom')
			.onClick(() => {
				new ConfirmModal(
					plugin.app,
					'Save as custom',
					isConfirmed => {
						if (plugin.orderManager.resolveSortOrder(folderSettings) === 'custom' || !isConfirmed)
							return

						const folder = plugin.app.vault.getFolderByPath(folderPath)!
						const items = plugin.getExplorerView().getSortedFolderItems(folder)
						const sortedItems = plugin.orderManager.getSortedItems(folderSettings, items)

						plugin.orderManager.updateFolderSettings(folderPath, settings => {
							settings.customOrder = sortedItems.map(item => item.file.name)
							settings.sortOrder = 'custom'
						})
						void plugin.saveSettings()
						plugin.sortExplorer()
						plugin.explorerManager.syncIndicators()
					},
					'Save the current sort order as custom?',
				).open()
			}),
		)
	populatedMenu.addItem(item => item
		.setTitle('Folders first')
		.setChecked(folderSettings.foldersFirst !== false)
		.setDisabled(plugin.orderManager.resolveSortOrder(folderSettings) === 'custom')
		.onClick(() => {
			onSelection?.()
			plugin.orderManager.updateFolderSettings(folderPath, settings => {
				settings.foldersFirst = folderSettings.foldersFirst === false
			})
			void plugin.saveSettings()
			plugin.sortExplorer()
		}),
	)

	if (folderPath === '/') {
		populatedMenu.addSeparator().addItem(item => {
			item.setTitle('Set default order')
			const submenu = item.setSubmenu().setNoIcon()
			populateDefaultSortMenu(submenu, plugin, onSelection)
		}).addItem(item => item
			.setTitle('Apply to all folders')
			.onClick(() => {
				const sortOrderOptions: [string, FolderSortOrder][] = [
					[`Default (${getSortOrderTitle(plugin.settings.defaultSortOrder)})`, 'default'],
					...SORT_OPTIONS,
				]
				const foldersFirstOptions: [string, string][] = [
					['Off', 'off'],
					['On', 'on'],
				]
				new ConfirmModal(
					plugin.app,
					'Apply to all folders',
					(
						isConfirmed,
						[applySortOrder, applyFoldersFirst],
						selectedSortOrderValue,
						selectedFoldersFirstValue,
					) => {
						const selectedSortOrder = sortOrderOptions
							.find(([, value]) => value === selectedSortOrderValue)?.[1]
						if (
							!isConfirmed
							|| (!applySortOrder && !applyFoldersFirst)
							|| (applySortOrder && selectedSortOrder === undefined)
							|| (applyFoldersFirst
								&& !foldersFirstOptions.some(([, value]) => value === selectedFoldersFirstValue))
						) return

						for (const folder of plugin.app.vault.getAllLoadedFiles()) {
							if (!(folder instanceof TFolder)) continue
							plugin.orderManager.updateFolderSettings(folder.path, settings => {
								if (applySortOrder && selectedSortOrder !== undefined)
									settings.sortOrder = selectedSortOrder
								if (applyFoldersFirst)
									settings.foldersFirst = selectedFoldersFirstValue === 'on'
							})
						}

						void plugin.saveSettings()
						plugin.sortExplorer()
						plugin.explorerManager.syncIndicators()
					},
					'Select the settings to apply to all folders:',
					[],
					{
						label: 'Sort order:',
						defaultValue: 'default',
						options: sortOrderOptions,
						checkbox: { defaultChecked: false },
						applyCheckbox: { defaultChecked: false },
						rightDropdown: {
							options: foldersFirstOptions,
							defaultValue: 'on',
						},
					},
				).open()
			}),
		)
	}

	return populatedMenu
}

export function populateDefaultSortMenu(
	menu: Menu,
	plugin: FoldersUltimate,
	onSelection?: () => void,
): Menu {
	SORT_OPTIONS.forEach(([title, sortOrder]) => {
		menu.addItem(item => item
			.setTitle(title)
			.setChecked(plugin.settings.defaultSortOrder === sortOrder)
			.onClick(() => {
				onSelection?.()
				plugin.settings.defaultSortOrder = sortOrder
				void plugin.saveSettings()
				plugin.sortExplorer()
				plugin.explorerManager.syncIndicators()
			}),
		)
	})

	return menu.setNoIcon()
}

function getSortOrderTitle(sortOrder: SortOrder): string {
	return SORT_OPTIONS.find(([, option]) => option === sortOrder)?.[0] ?? 'Custom'
}
// ---------------------------------------------------------------- icons and styles

const SECTION = 'folders-ultimate'

const describe = (files: TAbstractFile[]) => files.length === 1 ? files[0].name : `${files.length} items`

/** Merges `patch` into the style of every path; `undefined` fields are removed. */
export function updateStyles(plugin: FoldersUltimate, paths: string[], patch: Partial<ItemStyle>): void {
	for (const path of paths) {
		const style = cleanStyle({ ...plugin.settings.styles[path], ...patch })
		if (isEmptyStyle(style)) delete plugin.settings.styles[path]
		else plugin.settings.styles[path] = style
	}
	void plugin.saveAndRestyle()
}

export function populateStyleMenu(menu: Menu, files: TAbstractFile[], plugin: FoldersUltimate): void {
	const paths = files.map(file => file.path)

	menu.addItem(item => item
		.setTitle('Change icon…')
		.setIcon('smile-plus')
		.setSection(SECTION)
		.onClick(() => openIconPickerFor(plugin, files)),
	)
	menu.addItem(item => item
		.setTitle('Edit style…')
		.setIcon('palette')
		.setSection(SECTION)
		.onClick(() => openStyleModalFor(plugin, files)),
	)
	menu.addItem(item => {
		item.setTitle('Color').setIcon('paintbrush').setSection(SECTION)
		const submenu = item.setSubmenu()
		for (const color of PRESET_COLORS) {
			submenu.addItem(sub => {
				sub.setTitle(color.name).onClick(() => updateStyles(plugin, paths, {
					textColor: color.id,
					iconColor: color.id,
				}))
				const dot = sub.dom.createSpan({ cls: 'fu-menu-dot' })
				dot.setCssProps({ '--fu-swatch': color.css })
				sub.dom.prepend(dot)
			})
		}
		submenu.addSeparator().addItem(sub => sub
			.setTitle('No color')
			.setIcon('ban')
			.onClick(() => updateStyles(plugin, paths, { textColor: undefined, iconColor: undefined })),
		)
	})
	if (paths.some(path => path in plugin.settings.styles)) {
		menu.addItem(item => item
			.setTitle('Reset icon and style')
			.setIcon('rotate-ccw')
			.setSection(SECTION)
			.onClick(() => {
				for (const path of paths) delete plugin.settings.styles[path]
				void plugin.saveAndRestyle()
			}),
		)
	}
}

export function openIconPickerFor(plugin: FoldersUltimate, files: TAbstractFile[]): void {
	const paths = files.map(file => file.path)
	const current = plugin.settings.styles[paths[0]] as ItemStyle | undefined
	new IconPickerModal(plugin.app, plugin, {
		title: `Icon: ${describe(files)}`,
		current: current?.icon,
		color: current?.iconColor,
		withColor: true,
		resetLabel: 'Default icon',
		onChoose: (icon, iconColor) => updateStyles(plugin, paths, { icon, iconOpen: undefined, iconColor }),
	}).open()
}

export function openStyleModalFor(plugin: FoldersUltimate, files: TAbstractFile[]): void {
	const first = files[0]
	const isFolder = first instanceof TFolder
	const paths = files.map(file => file.path)
	const resolved = plugin.styleManager.resolve(first.path, isFolder)
	const initial = plugin.settings.styles[first.path] ?? {}
	new StyleModal(plugin.app, plugin, {
		heading: `Style: ${describe(files)}`,
		name: first.name,
		isFolder,
		fallbackIcon: resolved.icon,
		initial,
		withInherit: files.every(file => file instanceof TFolder),
		onChange: style => {
			for (const path of paths) {
				const next = cleanStyle(style)
				if (isEmptyStyle(next)) delete plugin.settings.styles[path]
				else plugin.settings.styles[path] = next
			}
			void plugin.saveAndRestyle()
		},
	}).open()
}

void `css
.fu-menu-dot {
	display: inline-block;
	flex: 0 0 auto;
	width: 12px;
	height: 12px;
	margin-inline-end: var(--size-4-2);
	border-radius: 50%;
	background-color: var(--fu-swatch);
}
`