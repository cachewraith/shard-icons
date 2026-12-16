// @vitest-environment jsdom
import type { App } from 'obsidian';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DecorationContext } from '../src/explorer/decorate';
import { NOTESHELF_PANE, PaneIcons } from '../src/explorer/PaneIcons';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { installObsidianDom } from './support/obsidianDom';

beforeAll(installObsidianDom);

/** Obsidian's `setIcon` output: an `<svg class="svg-icon">` in the box. */
function glyph(parent: Element): void {
	const svg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('class', 'svg-icon');
	parent.appendChild(svg);
}

function explorerApp(container: HTMLElement): App {
	return { workspace: { getLeavesOfType: () => [{ view: { containerEl: container } }] } } as unknown as App;
}

function context(): DecorationContext {
	return { settings: { ...DEFAULT_SETTINGS, fileIcons: true }, icons: {}, light: false };
}

/** Lets the MutationObserver deliver, then runs the frame it scheduled. */
async function nextFrame(): Promise<void> {
	await Promise.resolve();
	vi.runAllTimers();
}

describe('PaneIcons (file explorer)', () => {
	let container: HTMLElement;
	let explorer: PaneIcons;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
			window.setTimeout(() => cb(0), 0),
		);
		vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
		document.body.innerHTML = '';
		container = document.body.createDiv();
		explorer = new PaneIcons(explorerApp(container), context);
		explorer.refresh();
	});

	afterEach(() => {
		explorer.stop();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('draws a row added after the first pass', async () => {
		const row = container.createDiv({ cls: 'nav-file-title', attr: { 'data-path': 'notes/a.md' } });
		row.createDiv({ cls: 'nav-file-title-content', text: 'a' });
		await nextFrame();
		expect(row.querySelector('.shard-icon')).not.toBeNull();
	});

	it('draws a row that gets its path only after it is attached', async () => {
		const row = container.createDiv({ cls: 'nav-file-title' });
		row.createDiv({ cls: 'nav-file-title-content', text: 'a' });
		await nextFrame();
		expect(row.querySelector('.shard-icon')).toBeNull();

		row.setAttribute('data-path', 'notes/a.md');
		await nextFrame();
		expect(row.querySelector('.shard-icon')).not.toBeNull();
	});
});

/** The DOM NoteShelf builds for one collection card: an icon box holding its own folder glyph. */
function noteShelfCard(parent: HTMLElement, path: string): HTMLElement {
	const card = parent.createDiv({ cls: 'noteshelf-card', attr: { 'data-path': path } });
	const box = card.createDiv({ cls: 'noteshelf-card-icon' });
	glyph(box);
	card.createDiv({ cls: 'noteshelf-card-name', text: path });
	return card;
}

describe('PaneIcons (NoteShelf)', () => {
	let container: HTMLElement;
	let viewTypes: string[];
	let noteShelf: PaneIcons;

	function app(): App {
		return {
			workspace: {
				getLeavesOfType: (type: string) => {
					viewTypes.push(type);
					return type === 'noteshelf-sidebar' ? [{ view: { containerEl: container } }] : [];
				},
			},
		} as unknown as App;
	}

	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
			window.setTimeout(() => cb(0), 0),
		);
		vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
		document.body.innerHTML = '';
		viewTypes = [];
		container = document.body.createDiv();
		noteShelf = new PaneIcons(app(), context, NOTESHELF_PANE);
	});

	afterEach(() => {
		noteShelf.stop();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('watches only the NoteShelf sidebar', () => {
		noteShelf.refresh();
		expect(new Set(viewTypes)).toEqual(new Set(['noteshelf-sidebar']));
	});

	it('draws cards already open and cards added later, inside the icon box', async () => {
		const first = noteShelfCard(container, 'docs');
		noteShelf.refresh();
		expect(first.querySelector('.noteshelf-card-icon > .shard-icon svg')).not.toBeNull();

		const later = noteShelfCard(container, 'src');
		await nextFrame();
		const box = later.querySelector('.noteshelf-card-icon');
		expect(box?.querySelector(':scope > .shard-icon.shard-noteshelf-icon')).not.toBeNull();
		expect(box?.classList.contains('shard-has-icon')).toBe(true);
		// NoteShelf's own glyph stays in place, for when the icon goes away.
		expect(box?.querySelector(':scope > .svg-icon')).not.toBeNull();
	});

	it('leaves explorer rows in the same document alone', () => {
		const row = container.createDiv({ cls: 'nav-folder-title', attr: { 'data-path': 'src' } });
		row.createDiv({ cls: 'nav-folder-title-content', text: 'src' });
		noteShelf.refresh();
		expect(row.querySelector('.shard-icon')).toBeNull();
	});

	it('gives NoteShelf its own icon back when stopped', () => {
		const card = noteShelfCard(container, 'docs');
		noteShelf.refresh();
		noteShelf.stop();
		const box = card.querySelector('.noteshelf-card-icon');
		expect(box?.querySelector('.shard-icon')).toBeNull();
		expect(box?.classList.contains('shard-has-icon')).toBe(false);
		expect(box?.querySelector(':scope > .svg-icon')).not.toBeNull();
	});
});
