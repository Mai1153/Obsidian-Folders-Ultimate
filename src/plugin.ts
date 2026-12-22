import { normalizePath, Plugin, TAbstractFile } from 'obsidian'
import type { FileExplorerView } from 'obsidian-typings'

import { DndEngine } from '@/core/dnd-engine'
import { ExplorerManager } from '@/core/explorer-manager'
import { HideManager } from '@/core/hide-manager'
import { OrderManager } from '@/core/order-manager'
import { Patcher } from '@/core/patcher'
import { CustomIcons } from '@/style/custom-icons'
import { moveStyles, removeStyles, sanitizeAppearance, sanitizeStyles, DEFAULT_APPEARANCE } from '@/style/style-data'
import { StyleManager } from '@/style/style-manager'
import { openIconPickerFor, openStyleModalFor, populateFileMenu, populateStyleMenu } from '@/ui/menu'
import { SettingsTab } from '@/ui/settings'
import { initLog, logger, sortKeysDeep } from '@/utils'
import type { Settings, SortOrder } from '@/types'

const DEFAULT_SETTINGS: Settings = {
	items: {},
	showHidden: false,
	hidePatterns: [],
	newItemPlacement: 'top',
	copyPlacement: 'above',
	persistOrderOnCreateDelete: true,
	trackFileTimestamps: true,
	showFolderSortIndicators: true,
	defaultSortOrder: 'custom',
	debugMode: !!process.env.DEV,
	styles: {},
	appearance: DEFAULT_APPEARANCE,
}

export default class FoldersUltimate extends Plugin {
	readonly log = initLog('PLUGIN', '#00ccff')
	declare settings: Settings

	readonly dndEngine = new DndEngine(this)
	readonly orderManager = new OrderManager(this)
	readonly hideManager = new HideManager(this)
	readonly explorerManager = new ExplorerManager(this)
	readonly patcher = new Patcher(this)
	readonly styleManager = new StyleManager(this)
	declare customIcons: CustomIcons

	async onload() {
		await this.loadSettings()
		const pluginDir = this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`
		this.customIcons = new CustomIcons(this.app, normalizePath(`${pluginDir}/icons`))
		await this.customIcons.load()
		this.log('Loaded')
		this.app.workspace.onLayoutReady(() => this.init())
	}

	private init(): void {
		this.addSettingTab(new SettingsTab(this.app, this))
		this.registerVaultEventHandlers()
		this.patcher.patchVaultCopy()
		this.patcher.patchExplorerSortMenu()
		// runs before the explorer mounts, so opening it on mobile isn't blocked by a full vault sync
		this.orderManager.syncItems()

		this.explorerManager.observeViewMount((_view, el, first) => {
			if (first) {
				this.patcher.patchExplorerSorting()
				this.sortExplorer()
			}
			this.dndEngine.attach(el)
			this.explorerManager.syncIndicators()
			this.styleManager.attach(el)
		})
		this.registerCommands()

		this.log('Initialized')
	}

	onunload(): void {
		this.explorerManager.disconnectObservers()
		this.dndEngine.detach()
		this.styleManager.detach()
		this.patcher.unpatch()
		this.sortExplorer()
		this.styleManager.scheduleRefresh.cancel()
		document.body.removeClass('fp-show-hidden')
		this.log('Unloaded')
	}

	private registerVaultEventHandlers(): void {
		this.registerEvent(this.app.vault.on('create', item => {
			this.log(`Item created: '${item.path}'`)
			this.orderManager.add(item)
			this.explorerManager.syncIndicators()
			this.styleManager.scheduleRefresh()
		}))
		this.registerEvent(this.app.vault.on('rename', (item, oldPath) => {
			this.log(`Item renamed: '${oldPath}' -> '${item.path}'`)
			this.orderManager.rename(oldPath, item.path)
			this.explorerManager.syncIndicators()
			if (moveStyles(this.settings.styles, oldPath, item.path)) void this.saveSettings()
			this.styleManager.scheduleRefresh()
		}))
		this.registerEvent(this.app.vault.on('delete', item => {
			this.log(`Item deleted: '${item.path}'`)
			this.orderManager.remove(item.path)
			if (removeStyles(this.settings.styles, item.path)) void this.saveSettings()
			this.styleManager.scheduleRefresh()
		}))
		this.registerEvent(this.app.vault.on('modify', item => {
			if (this.settings.trackFileTimestamps) {
				this.orderManager.updateItemSettings(item.path, itemSettings => {
					itemSettings.mtime = Date.now()
				})
			}

			const parentPath = item.parent!.path
			const folderSettings = this.orderManager.getFolderSettings(parentPath)
			if (this.orderManager.resolveSortOrder(folderSettings).startsWith('byModifiedTime')) {
				this.log(`File modified in '${item.path}' with modified-time-based sorting, ` +
					`sorting the explorer`)
				this.sortExplorer()
			}
		}))
		this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
			this.log(`File menu opened for '${file.path}'`)
			if (file.path === '/') return this.log('Root folder menu, skipping')

			populateFileMenu(menu, file, this)
			populateStyleMenu(menu, [file], this)
		}))
		this.registerEvent(this.app.workspace.on('files-menu', (menu, files) => {
			const targets = files.filter(file => file.path !== '/')
			if (targets.length) populateStyleMenu(menu, targets, this)
		}))
	}

	private async loadSettings(): Promise<void> {
		const data = (await this.loadData() ?? {}) as Partial<Settings>
		this.settings = { ...DEFAULT_SETTINGS, ...data }
		this.settings.styles = sanitizeStyles(data.styles)
		this.settings.appearance = sanitizeAppearance(data.appearance)
		this.migrateSettingsV4ToV5()
		this.orderManager.pruneAllItems()
		this.log('Settings loaded:', this.settings)

		this.syncRuntimeSettings()
	}

	private migrateSettingsV4ToV5(): void {
		const sortOrderMap: Record<string, SortOrder> = {
			byName: 'byNameAsc',
			byNameReverse: 'byNameDesc',
			byCreatedTime: 'byCreatedTimeAsc',
			byCreatedTimeReverse: 'byCreatedTimeDesc',
			byModifiedTime: 'byModifiedTimeAsc',
			byModifiedTimeReverse: 'byModifiedTimeDesc',
			custom: 'custom',
		}

		delete (this.settings as { pinnedFiles?: unknown }).pinnedFiles

		for (const itemSettings of Object.values(this.settings.items)) {
			if (!('sortOrder' in itemSettings)) continue
			const folderSettings = itemSettings
			if (folderSettings.sortOrder && folderSettings.sortOrder in sortOrderMap) {
				folderSettings.sortOrder = sortOrderMap[folderSettings.sortOrder]
			}
		}

		this.log('Migrated settings from v4 to v5')
	}

	private syncRuntimeSettings(): void {
		logger.level = this.settings.debugMode ? 'debug' : 'silent'
		document.body.toggleClass('fp-show-hidden', this.settings.showHidden)
		this.hideManager.syncRegexes()
	}

	async saveSettings(): Promise<void> {
		this.orderManager.pruneAllItems()
		await this.saveData(sortKeysDeep(this.settings))
		this.log('Settings updated:', this.settings)
	}

	async onExternalSettingsChange(): Promise<void> {
		this.log('Settings changed externally, reloading')
		await this.loadSettings()
		this.sortExplorer()
		this.explorerManager.syncIndicators()
		this.styleManager.refresh()
	}

	/** Saves the settings and redraws icons and colors. */
	async saveAndRestyle(): Promise<void> {
		this.styleManager.refresh()
		await this.saveSettings()
	}

	private registerCommands(): void {
		const withActiveFile = (run: (file: TAbstractFile) => void) => (checking: boolean) => {
			const file = this.app.workspace.getActiveFile()
			if (!file) return false
			if (!checking) run(file)
			return true
		}
		this.addCommand({
			id: 'change-icon-active-file',
			name: 'Change icon of the current note',
			checkCallback: withActiveFile(file => openIconPickerFor(this, [file])),
		})
		this.addCommand({
			id: 'edit-style-active-file',
			name: 'Edit style of the current note',
			checkCallback: withActiveFile(file => openStyleModalFor(this, [file])),
		})
		this.addCommand({
			id: 'edit-style-active-folder',
			name: 'Edit style of the current note\'s folder',
			checkCallback: withActiveFile(file => {
				if (file.parent && file.parent.path !== '/') openStyleModalFor(this, [file.parent])
			}),
		})
		this.addCommand({
			id: 'toggle-show-hidden',
			name: 'Toggle hidden items',
			callback: () => {
				this.settings.showHidden = !this.settings.showHidden
				document.body.toggleClass('fp-show-hidden', this.settings.showHidden)
				void this.saveAndRestyle()
			},
		})
	}

	getExplorerView(): FileExplorerView {
		return this.app.workspace.getLeavesOfType('file-explorer')[0].view as FileExplorerView
	}

	sortExplorer(): void {
		this.getExplorerView().sort()
		// automatic folder colors follow the displayed order
		this.styleManager.scheduleRefresh()
	}
}