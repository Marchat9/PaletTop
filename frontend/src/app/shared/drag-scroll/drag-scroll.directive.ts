import { Directive, ElementRef, inject, signal } from '@angular/core';

/**
 * Lets a mouse drag scroll the host horizontally, like a finger does. The host gets the `dragging`
 * class while the button is held (for a `grabbing` cursor); touch keeps the native pan.
 *
 * ```html
 * <div class="scroller" appDragScroll>…</div>
 * ```
 */
@Directive({
  selector: '[appDragScroll]',
  host: {
    '[class.dragging]': 'dragging()',
    '(mousedown)': 'onMouseDown($event)',
    '(mousemove)': 'onMouseMove($event)',
    '(mouseup)': 'stopDrag()',
    '(mouseleave)': 'stopDrag()',
  },
})
export class DragScrollDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly dragging = signal(false);
  private dragStartX = 0;
  private dragStartScroll = 0;

  protected onMouseDown(event: MouseEvent): void {
    this.dragging.set(true);
    this.dragStartX = event.clientX;
    this.dragStartScroll = this.elementRef.nativeElement.scrollLeft;
  }

  protected onMouseMove(event: MouseEvent): void {
    if (!this.dragging()) return;
    event.preventDefault();
    this.elementRef.nativeElement.scrollLeft =
      this.dragStartScroll + (this.dragStartX - event.clientX);
  }

  protected stopDrag(): void {
    this.dragging.set(false);
  }
}
