import {
  NoahPageHeadingComponent,
  NoahButtonComponent,
  NoahFloatingActionsComponent,
  NoahIconButtonComponent,
  NoahInputComponent,
  NoahSelectComponent,
  NoahStatusLineComponent,
  NoahTableComponent,
  NoahTableHeaderComponent,
} from '@dandy1103/ui';
import type { NoahTableHeader } from '@dandy1103/ui';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  Injector,
  signal,
  ViewChild,
} from '@angular/core';
import { ToastService } from '@dandy1103/common';
import type { DraftGroup, DraftLink, DraftSection } from './navigation.model';
import { NavigationStore } from './navigation.store';

type InlineEdit =
  | { field: DraftSection; title: string }
  | { field: DraftLink; label: string; path: string };

type PointerTarget =
  | { kind: 'group'; index: number }
  | { kind: 'section'; group: DraftGroup; index: number }
  | { kind: 'link'; section: DraftSection; index: number };

type PointerDrag = PointerTarget & { id: number; startX: number; startY: number; moved: boolean };

@Component({
  selector: 'app-navigation',
  standalone: true,
  host: { '[class.noah-has-floating-actions]': 'isReady()' },
  imports: [
    NoahPageHeadingComponent,
    NoahButtonComponent,
    NoahFloatingActionsComponent,
    NoahIconButtonComponent,
    NoahInputComponent,
    NoahSelectComponent,
    NoahStatusLineComponent,
    NoahTableComponent,
    NoahTableHeaderComponent,
  ],
  providers: [NavigationStore],
  templateUrl: './navigation.component.html',
})
export class NavigationComponent {
  private readonly navigation = inject(NavigationStore);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly activeEdit = signal<InlineEdit | null>(null);
  private pointer: PointerDrag | null = null;
  private readonly motions = new Map<string, Animation>();
  @ViewChild('activeField', { read: ElementRef }) private activeField?: ElementRef<HTMLElement>;

  readonly status = this.navigation.status;
  readonly isSaving = this.navigation.isSaving;
  readonly isReady = this.navigation.isReady;
  readonly isEditing = this.navigation.isEditing;
  readonly selectedKey = this.navigation.selectedKey;
  readonly availableSystemOptions = this.navigation.availableSystemOptions;
  readonly activeFieldKey = computed(() => this.activeEdit()?.field.key ?? null);
  readonly groupToAdd = signal('');

  get portalHome(): string {
    return '/portal';
  }

  get groups(): DraftGroup[] {
    return this.navigation.groups;
  }

  constructor() {
    void this.navigation.loadNavigation();
  }

  selected(): DraftGroup | null {
    return this.navigation.selectedNavigationGroup();
  }

  linkHeaders(): NoahTableHeader[] {
    if (!this.isEditing()) return ['連結名稱', '路徑'];
    return [
      { label: '排序', srOnly: true },
      '連結名稱',
      '路徑',
      { label: '操作', srOnly: true },
    ];
  }

  handleNavigationPrimaryAction(): void {
    if (this.isEditing()) {
      void this.saveNavigation();
      return;
    }
    this.startNavigationEdit();
  }

  startNavigationEdit(): void {
    this.navigation.startNavigationEdit();
  }

  cancelNavigationEdit(): void {
    if (!this.isEditing() || this.isSaving()) return;
    this.resetNavigationEditorUi();
    this.navigation.cancelNavigationEdit();
  }

  async saveNavigation(): Promise<void> {
    const result = await this.navigation.saveNavigation();
    if (!result.success) {
      if (result.message === '已取消。' || result.message === '目前無法儲存。') return;
      this.toast.showError('儲存失敗', result.message);
      return;
    }

    this.resetNavigationEditorUi();
    this.toast.showSuccess('導覽已儲存');
  }

  selectNavigationGroup(key: number): void {
    if (!this.navigation.selectNavigationGroup(key)) return;
    this.activeEdit.set(null);
  }

  activateField(field: DraftSection | DraftLink): void {
    const key = field.key;
    if (!this.isEditing() || this.isSaving() || this.activeFieldKey() === key) return;
    this.activeEdit.set('title' in field
      ? { field, title: field.title }
      : { field, label: field.label, path: field.path });
    afterNextRender(() => {
      if (this.activeFieldKey() === key && !this.isSaving()) {
        this.activeField?.nativeElement.querySelector('input')?.focus();
      }
    }, { injector: this.injector });
  }

  finishInlineEdit(event: Event): void {
    if (!(event instanceof KeyboardEvent)) return;
    const edit = this.activeEdit();
    if (!edit || event.isComposing || event.keyCode === 229 || this.isSaving()) return;

    event.preventDefault();
    if (event.key === 'Escape') {
      if ('title' in edit) {
        edit.field.title = edit.title;
      } else {
        edit.field.label = edit.label;
        edit.field.path = edit.path;
      }
    }
    const key = edit.field.key;
    this.activeEdit.set(null);
    afterNextRender(() => {
      if (!this.isEditing() || this.activeFieldKey() !== null || this.isSaving()) return;
      this.host.nativeElement.querySelector<HTMLButtonElement>(
        `[data-inline-editor="${key}"] button`,
      )?.focus();
    }, { injector: this.injector });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const active = this.activeFieldKey();
    if (active === null || this.isSaving()) return;

    const staysOpen = event.composedPath().some((target) =>
      target instanceof Element && (
        target.getAttribute('data-inline-editor') === String(active) ||
        target.hasAttribute('data-opens-inline-editor')
      ),
    );
    if (!staysOpen) this.activeEdit.set(null);
  }

  addNavigationGroupFromSelect(app: string): void {
    this.groupToAdd.set('');
    if (!app) return;
    const section = this.navigation.addNavigationGroup(app);
    if (section) this.activateField(section);
  }

  addNavigationSection(group: DraftGroup): void {
    const section = this.navigation.addNavigationSection(group);
    if (section) this.activateField(section);
  }

  removeNavigationSection(group: DraftGroup, index: number): void {
    const section = group.sections[index];
    const active = this.activeFieldKey();
    if (section && (section.key === active || section.links.some((link) => link.key === active))) {
      this.activeEdit.set(null);
    }
    this.navigation.removeNavigationSection(group, index);
  }

  addNavigationLink(section: DraftSection): void {
    const link = this.navigation.addNavigationLink(section);
    if (link) this.activateField(link);
  }

  removeNavigationLink(section: DraftSection, index: number): void {
    if (section.links[index]?.key === this.activeFieldKey()) this.activeEdit.set(null);
    this.navigation.removeNavigationLink(section, index);
  }

  removeNavigationLinkFromRow(event: Event, section: DraftSection, index: number): void {
    event.stopPropagation();
    this.removeNavigationLink(section, index);
  }

  navigationGroupName(group: DraftGroup): string {
    return this.navigation.navigationGroupName(group);
  }

  hasHoldingItem(): boolean {
    return !!this.pointer?.moved;
  }

  holdingGroup(index: number): boolean {
    const pointer = this.pointer;
    return !!pointer?.moved && pointer.kind === 'group' && pointer.index === index;
  }

  holdingSection(index: number): boolean {
    const pointer = this.pointer;
    return !!pointer?.moved && pointer.kind === 'section' && pointer.index === index;
  }

  holdingLink(sectionKey: number, index: number): boolean {
    const pointer = this.pointer;
    return !!pointer?.moved && pointer.kind === 'link' && pointer.section.key === sectionKey && pointer.index === index;
  }

  startGroupPointer(index: number, event: PointerEvent): void {
    this.startPointer(event, { kind: 'group', index });
  }

  stopLinkPointerPropagation(event: Event): void {
    event.stopPropagation();
  }

  private moveGroupPointer(pointer: PointerDrag, event: PointerEvent): void {
    const to = this.stepToward(event, '[data-outline-nav] [data-flip-key]', 'data-order-index', pointer.index);
    if (to === null) return;
    this.slide(this.groups, pointer, to, '[data-outline-nav] [data-flip-key]', 'data-order-index');
  }

  startSectionPointer(group: DraftGroup, index: number, event: PointerEvent): void {
    this.startPointer(event, { kind: 'section', group, index });
  }

  private moveSectionPointer(pointer: Extract<PointerDrag, { kind: 'section' }>, event: PointerEvent): void {
    const to = this.stepToward(event, '[data-outline-panel] > [data-outline-section]', 'data-section-index', pointer.index);
    if (to === null) return;
    this.slide(pointer.group.sections, pointer, to, '[data-outline-panel] > [data-outline-section]', 'data-section-index');
  }

  startLinkPointer(section: DraftSection, index: number, event: PointerEvent): void {
    this.startPointer(event, { kind: 'link', section, index });
  }

  private moveLinkPointer(pointer: Extract<PointerDrag, { kind: 'link' }>, event: PointerEvent): void {
    const to = this.stepToward(
      event,
      `[data-outline-links] [data-section-key="${pointer.section.key}"]`,
      'data-link-index',
      pointer.index,
    );
    if (to === null) return;
    this.slide(
      pointer.section.links,
      pointer,
      to,
      `[data-outline-links] [data-section-key="${pointer.section.key}"]`,
      'data-link-index',
    );
  }

  @HostListener('document:pointermove', ['$event'])
  movePointer(event: PointerEvent): void {
    const pointer = this.pointer;
    if (!pointer || event.pointerId !== pointer.id || this.isSaving()) return;
    if (event.buttons === 0) {
      this.stopPointer();
      return;
    }
    if (!this.markDragging(pointer, event)) return;

    switch (pointer.kind) {
      case 'group': this.moveGroupPointer(pointer, event); break;
      case 'section': this.moveSectionPointer(pointer, event); break;
      case 'link': this.moveLinkPointer(pointer, event); break;
    }
  }

  @HostListener('document:pointerup', ['$event'])
  @HostListener('document:pointercancel', ['$event'])
  releasePointer(event: PointerEvent): void {
    if (event.pointerId === this.pointer?.id) this.stopPointer();
  }

  @HostListener('lostpointercapture', ['$event'])
  losePointerCapture(event: PointerEvent): void {
    if (event.target === this.host.nativeElement) this.releasePointer(event);
  }

  @HostListener('window:blur')
  stopPointer(): void {
    this.pointer = null;
  }

  updateSectionTitle(section: DraftSection, event: Event): void {
    section.title = this.readInputValue(event);
  }

  updateLinkLabel(link: DraftLink, event: Event): void {
    link.label = this.readInputValue(event);
  }

  updateLinkPath(link: DraftLink, event: Event): void {
    link.path = this.readInputValue(event);
  }

  private readInputValue(event: Event): string {
    const target = event.target;
    if (target instanceof HTMLInputElement) return target.value;
    return '';
  }

  private resetNavigationEditorUi(): void {
    const pointer = this.pointer;
    this.pointer = null;
    const host = this.host.nativeElement;
    if (pointer && host.hasPointerCapture(pointer.id)) host.releasePointerCapture(pointer.id);
    for (const motion of this.motions.values()) motion.cancel();
    this.motions.clear();
    this.activeEdit.set(null);
    this.groupToAdd.set('');
  }

  private startPointer(event: PointerEvent, target: PointerTarget): void {
    if (!this.isEditing() || this.isSaving() || this.pointer || event.button !== 0) return;
    this.pointer = { ...target, id: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
  }

  private markDragging(pointer: PointerDrag, event: PointerEvent): boolean {
    if (pointer.moved) return true;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (dx * dx + dy * dy < 9) return false;
    pointer.moved = true;
    try {
      this.host.nativeElement.setPointerCapture(pointer.id);
    } catch {
    }
    return true;
  }

  private stepToward(event: PointerEvent, selector: string, indexAttr: string, from: number): number | null {
    const elements = Array.from(document.querySelectorAll<HTMLElement>(selector))
      .sort((left, right) => Number(left.getAttribute(indexAttr)) - Number(right.getAttribute(indexAttr)));
    const current = elements[from];
    if (!current) return null;
    const origin = this.layoutBox(current);
    for (const step of [1, -1]) {
      const neighbor = elements[from + step];
      if (!neighbor) continue;
      if (this.crossed(event.clientX, event.clientY, origin, this.layoutBox(neighbor))) return from + step;
    }
    return null;
  }

  private layoutBox(element: HTMLElement): { x: number; y: number; w: number; h: number } {
    const rect = element.getBoundingClientRect();
    const matrix = new DOMMatrix(getComputedStyle(element).transform);
    return {
      x: rect.left - matrix.m41,
      y: rect.top - matrix.m42,
      w: element.offsetWidth,
      h: element.offsetHeight,
    };
  }

  private crossed(
    x: number,
    y: number,
    origin: { x: number; y: number },
    neighbor: { x: number; y: number; w: number; h: number },
  ): boolean {
    const dx = neighbor.x - origin.x;
    const dy = neighbor.y - origin.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const center = neighbor.x + neighbor.w / 2;
      return dx > 0 ? x > center : x < center;
    }
    const center = neighbor.y + neighbor.h / 2;
    return dy > 0 ? y > center : y < center;
  }

  private slide<T>(list: T[], pointer: PointerDrag, to: number, selector: string, indexAttr: string): void {
    if (Math.abs(pointer.index - to) !== 1) return;
    const held = Array.from(document.querySelectorAll<HTMLElement>(selector))
      .find((element) => Number(element.getAttribute(indexAttr)) === pointer.index)
      ?.getAttribute('data-flip-key') ?? '';
    this.animateMove(selector, held, () => {
      this.place(list, pointer.index, to);
      pointer.index = to;
    });
  }

  private animateMove(selector: string, heldKey: string, mutate: () => void): void {
    for (const motion of this.motions.values()) motion.finish();
    this.motions.clear();
    const before = new Map<string, DOMRect>();
    for (const element of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const key = element.getAttribute('data-flip-key');
      if (key && key !== heldKey) before.set(key, element.getBoundingClientRect());
    }
    mutate();
    requestAnimationFrame(() => {
      if (!this.isEditing()) return;
      for (const element of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
        const key = element.getAttribute('data-flip-key');
        const previous = key ? before.get(key) : undefined;
        if (!key || !previous || key === heldKey) continue;
        const next = element.getBoundingClientRect();
        const dx = previous.left - next.left;
        const dy = previous.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        this.motions.set(key, element.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 200, easing: 'ease-out' },
        ));
      }
    });
  }

  private place<T>(list: T[], from: number, to: number): void {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
  }
}
