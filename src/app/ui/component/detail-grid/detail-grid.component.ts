import { Component } from '@angular/core';

@Component({
  selector: 'ui-detail-grid',
  template: `
    <div class="grid--item gradient">
      <ng-content select="[detailGridMedia]" />
    </div>
    <div class="grid--item media">
      <ng-content select="[detailGridDescription]" />
    </div>
  `,
  styleUrl: './detail-grid.component.scss',
})
export class DetailGridComponent {}
