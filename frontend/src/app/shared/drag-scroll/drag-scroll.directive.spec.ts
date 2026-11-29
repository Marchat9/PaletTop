import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DragScrollDirective } from './drag-scroll.directive';

@Component({
  imports: [DragScrollDirective],
  template: `
    <div class="scroller" appDragScroll style="width: 100px; overflow-x: auto">
      <div style="width: 1000px; height: 10px"></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {}

describe('DragScrollDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let scroller: HTMLElement;

  function mouse(type: string, clientX = 0): void {
    scroller.dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    scroller = fixture.nativeElement.querySelector('.scroller');
    scroller.scrollLeft = 0;
  });

  it('a mouse drag of 100 px to the left scrolls 100 px to the right', () => {
    mouse('mousedown', 300);
    expect(scroller.classList.contains('dragging')).toBe(true);
    mouse('mousemove', 200);
    expect(scroller.scrollLeft).toBe(100);

    mouse('mouseup');
    expect(scroller.classList.contains('dragging')).toBe(false);
    mouse('mousemove', 100);
    expect(scroller.scrollLeft).toBe(100);
  });

  it('mouseleave stops the drag', () => {
    mouse('mousedown', 300);
    mouse('mouseleave');
    expect(scroller.classList.contains('dragging')).toBe(false);
    mouse('mousemove', 200);
    expect(scroller.scrollLeft).toBe(0);
  });

  it('does not scroll on a mouse move without a press', () => {
    mouse('mousemove', 200);
    expect(scroller.scrollLeft).toBe(0);
  });
});
