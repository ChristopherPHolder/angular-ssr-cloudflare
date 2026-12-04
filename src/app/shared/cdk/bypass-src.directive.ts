import { Directive, effect, ElementRef, inject, input } from '@angular/core';

@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'iframe[bypassSrc]',
})
export class BypassSrcDirective {
  private readonly element = inject<ElementRef<HTMLIFrameElement>>(ElementRef);

  readonly bypassSrc = input.required<string | false>();

  constructor() {
    // Writes the src directly to the element to intentionally bypass Angular's sanitization.
    effect(() => {
      const src = this.bypassSrc();
      if (typeof src === 'string') {
        this.element.nativeElement.src = src;
      }
    });
  }
}
