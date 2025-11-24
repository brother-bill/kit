import { DayNightToggleComponent } from './day-night-toggle.component';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

describe('UiComponent', () => {
    let component: DayNightToggleComponent;
    let fixture: ComponentFixture<DayNightToggleComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DayNightToggleComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(DayNightToggleComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
