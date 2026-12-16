// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { DecorationContext } from '../src/explorer/decorate';
import {
	decorateNoteShelfCard,
	decorateNoteShelfTree,
	decorateTitle,
	decorateTree,
	undecorateTree,
} from '../src/explorer/decorate';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { installObsidianDom } from './support/obsidianDom';

beforeAll(installObsidianDom);

/** Obsidian's `setIcon` output: an `<svg class="svg-icon">` in the box. */
function glyph(parent: Element): void {
	const svg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('class', 'svg-icon');
	parent.appendChild(svg);
}

function folderRow(path: string): HTMLElement {
	document.body.innerHTML = '';
	const row = document.createElement('div');
	row.className = 'nav-folder-title';
	row.setAttribute('data-path', path);
	const indicator = document.createElement('div');
	indicator.className = 'nav-folder-collapse-indicator';
	const content = document.createElement('div');
	content.className = 'nav-folder-title-content';
	content.textContent = path;
	row.append(indicator, content);
	document.body.appendChild(row);
	return row;
}

function context(patch: Partial<DecorationContext> = {}): DecorationContext {
	return { settings: DEFAULT_SETTINGS, icons: {}, light: false, ...patch };
}

describe('decorateTitle', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
	});

	it('inserts one icon before the title content', () => {
		const row = folderRow('src');
		decorateTitle(row, context());
		const icon = row.querySelector('.shard-icon');
		expect(icon).not.toBeNull();
		expect(icon?.nextElementSibling?.className).toBe('nav-folder-title-content');
		expect(icon?.querySelector('svg')).not.toBeNull();
	});

	it('is idempotent: repeated passes neither duplicate nor re-render', () => {
		const row = folderRow('src');
		decorateTitle(row, context());
		const first = row.querySelector('.shard-icon');
		const svg = first?.querySelector('svg');
		for (let i = 0; i < 5; i++) decorateTitle(row, context());
		expect(row.querySelectorAll('.shard-icon')).toHaveLength(1);
		expect(row.querySelector('.shard-icon')).toBe(first);
		// Same key, so the SVG node itself is left alone.
		expect(row.querySelector('.shard-icon svg')).toBe(svg);
	});

	it('swaps the icon in place when the assignment changes', () => {
		const row = folderRow('src');
		decorateTitle(row, context());
		const host = row.querySelector('.shard-icon');
		decorateTitle(row, context({ icons: { src: 'logo-rust' } }));
		expect(row.querySelectorAll('.shard-icon')).toHaveLength(1);
		expect(row.querySelector('.shard-icon')).toBe(host);
		expect(host?.getAttribute('data-shard-icon')).toBe('icon:logo-rust');
	});

	it('removes the icon when nothing should be shown any more', () => {
		const row = folderRow('src');
		decorateTitle(row, context());
		expect(row.querySelector('.shard-icon')).not.toBeNull();
		decorateTitle(row, context({ settings: { ...DEFAULT_SETTINGS, autoFolderIcons: false } }));
		expect(row.querySelector('.shard-icon')).toBeNull();
	});

	it('marks the row, so the stylesheet can hide the icon it replaces', () => {
		const row = folderRow('src');
		decorateTitle(row, context());
		expect(row.classList.contains('shard-has-icon')).toBe(true);
		decorateTitle(row, context({ settings: { ...DEFAULT_SETTINGS, autoFolderIcons: false } }));
		expect(row.classList.contains('shard-has-icon')).toBe(false);
	});

	it('leaves an undecorated row unmarked', () => {
		const row = folderRow('Notify');
		decorateTitle(row, context());
		expect(row.querySelector('.shard-icon')).toBeNull();
		expect(row.classList.contains('shard-has-icon')).toBe(false);
	});

	it('shows a plain folder for a symbol icon from an earlier version', () => {
		const row = folderRow('Games');
		decorateTitle(row, context({ icons: { Games: 'symbol-game' } }));
		expect(row.querySelector('.shard-icon')?.getAttribute('data-shard-icon')).toBe('icon:folder');
	});

	it('never puts markup from the store into the DOM', () => {
		const row = folderRow('Evil');
		decorateTitle(row, context({ icons: { Evil: '<img src=x onerror=alert(1)>' } }));
		// An unknown id falls back to the plain folder; nothing from data.json is parsed.
		expect(row.querySelector('img')).toBeNull();
		expect(row.querySelector('.shard-icon')?.getAttribute('data-shard-icon')).toBe('icon:folder');
	});
});

describe('file rows', () => {
	function fileRow(path: string): HTMLElement {
		document.body.innerHTML = '';
		const row = document.createElement('div');
		row.className = 'nav-file-title';
		row.setAttribute('data-path', path);
		const content = document.createElement('div');
		content.className = 'nav-file-title-content';
		row.appendChild(content);
		document.body.appendChild(row);
		return row;
	}

	it('draws a chosen file icon with automatic file icons off', () => {
		const row = fileRow('Notes/todo.md');
		decorateTitle(row, context());
		expect(row.querySelector('.shard-icon')).toBeNull();
		decorateTitle(row, context({ icons: { 'Notes/todo.md': 'docker' } }));
		expect(row.querySelector('.shard-icon')?.getAttribute('data-shard-icon')).toBe('icon:docker');
		expect(row.classList.contains('shard-has-icon')).toBe(true);
	});

	it('draws a topic folder for a folder named Education', () => {
		const row = folderRow('Education');
		decorateTitle(row, context());
		expect(row.querySelector('.shard-icon')?.getAttribute('data-shard-icon')).toBe('icon:topic-school');
		expect(row.querySelector('.shard-icon svg path')).not.toBeNull();
	});

	it('draws a logo chosen for a file', () => {
		const row = fileRow('Notes/servers.md');
		decorateTitle(row, context({ icons: { 'Notes/servers.md': 'logo-pterodactyl' } }));
		expect(row.querySelector('.shard-icon')?.getAttribute('data-shard-icon')).toBe(
			'icon:logo-pterodactyl',
		);
		expect(row.querySelector('.shard-icon svg')).not.toBeNull();
	});
});

describe('decorateTree / undecorateTree', () => {
	it('decorates every row under a node and takes them all back', () => {
		document.body.innerHTML = '';
		for (const path of ['src', 'docs', 'images']) document.body.appendChild(folderRowIn(path));
		decorateTree(document.body, context());
		expect(document.querySelectorAll('.shard-icon')).toHaveLength(3);
		undecorateTree(document);
		expect(document.querySelectorAll('.shard-icon')).toHaveLength(0);
		expect(document.querySelectorAll('.shard-has-icon')).toHaveLength(0);
	});
});

function folderRowIn(path: string): HTMLElement {
	const row = document.createElement('div');
	row.className = 'nav-folder-title';
	row.setAttribute('data-path', path);
	const content = document.createElement('div');
	content.className = 'nav-folder-title-content';
	row.appendChild(content);
	return row;
}

describe('decorateNoteShelfCard', () => {
	function card(path: string | null): HTMLElement {
		document.body.innerHTML = '';
		const el = document.body.createDiv({ cls: 'noteshelf-card' });
		if (path !== null) el.setAttribute('data-path', path);
		glyph(el.createDiv({ cls: 'noteshelf-card-icon' }));
		return el;
	}

	it('draws the chosen icon before NoteShelf’s glyph', () => {
		const el = card('Projects/api');
		decorateNoteShelfCard(el, context({ icons: { 'Projects/api': 'logo-rust' } }));
		const host = el.querySelector('.noteshelf-card-icon > .shard-icon');
		expect(host?.getAttribute('data-shard-icon')).toBe('icon:logo-rust');
		expect(host?.nextElementSibling?.classList.contains('svg-icon')).toBe(true);
	});

	it('follows the automatic folder setting like the explorer does', () => {
		const el = card('src');
		decorateNoteShelfCard(el, context({ settings: { ...DEFAULT_SETTINGS, autoFolderIcons: false } }));
		expect(el.querySelector('.shard-icon')).toBeNull();

		decorateNoteShelfCard(el, context());
		expect(el.querySelector('.shard-icon')).not.toBeNull();

		decorateNoteShelfCard(el, context({ settings: { ...DEFAULT_SETTINGS, autoFolderIcons: false } }));
		expect(el.querySelector('.shard-icon')).toBeNull();
		expect(el.querySelector('.noteshelf-card-icon')?.classList.contains('shard-has-icon')).toBe(false);
	});

	it('does nothing for a card without a path or an icon box', () => {
		const el = card(null);
		decorateNoteShelfCard(el, context({ icons: { src: 'logo-rust' } }));
		expect(el.querySelector('.shard-icon')).toBeNull();

		const bare = document.body.createDiv({ cls: 'noteshelf-card', attr: { 'data-path': 'src' } });
		decorateNoteShelfCard(bare, context());
		expect(bare.querySelector('.shard-icon')).toBeNull();
	});

	it('is reached through decorateNoteShelfTree but not through the explorer pass', () => {
		const el = card('src');
		decorateTree(document.body, context());
		expect(el.querySelector('.shard-icon')).toBeNull();
		decorateNoteShelfTree(document.body, context());
		expect(el.querySelector('.shard-icon')).not.toBeNull();
	});
});
