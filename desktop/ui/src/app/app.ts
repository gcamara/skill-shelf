import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Workbench } from './workbench/workbench';

@Component({
  selector: 'app-root',
  imports: [Workbench],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-workbench />`,
})
export class App {}
