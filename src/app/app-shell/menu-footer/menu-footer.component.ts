import { Component } from '@angular/core';
import { FastSvgComponent } from '@push-based/ngx-fast-svg';

/**
 * The foot of the side menu: a link to this app's source, the TMDB
 * attribution its data requires, and the "made by" credit.
 */
@Component({
  imports: [FastSvgComponent],
  selector: 'app-menu-footer',
  templateUrl: './menu-footer.component.html',
  styleUrl: './menu-footer.component.scss',
})
export class MenuFooterComponent {}
