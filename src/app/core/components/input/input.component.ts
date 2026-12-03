import { NgClass } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Subscription, debounceTime } from 'rxjs';

@Component({
  selector: 'app-input',
  templateUrl: './input.component.html',
  styleUrls: ['./input.component.scss'],
  standalone: true,
  imports:[ReactiveFormsModule,NgClass]
})
export class InputComponent {
  @Input() label: string = ''
  @Input() placeholder: string = ''
  @Input() disabled: string = ''
  @Input() readonly: boolean = false
  @Input() form_control: any
  /** 'email': teclado de correo, sin mayúscula automática ni autocorrector (celular). */
  @Input() type: 'text' | 'email' | 'number' | 'time' | 'date' | 'textarea' = 'text'
  @Input() maxlength?: number
  @Input() has_error: boolean = false
  @Input() uppercase: boolean = false
  @Input() debounce: number = 0
  @Output() change = new EventEmitter()
  subscription: Subscription
  
  // Generate unique ID for aria-describedby
  private static idCounter = 0
  inputId: string
  errorId: string


  ngOnChanges(changes) {
    if (changes.disabled) {
      changes.disabled.currentValue ? this.form_control.disable() : this.form_control.enable();
    }
  }

  ngOnInit(): void {
    // Generate unique IDs for accessibility
    InputComponent.idCounter++
    this.inputId = `input-${InputComponent.idCounter}`
    this.errorId = `error-${InputComponent.idCounter}`
    
    if (this.form_control) {
      this.subscription = this.form_control.valueChanges.pipe(debounceTime(this.debounce)).subscribe((value) => {
        this.change.emit(value)
      });
    }
  }

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  onInputChange(event) {
    const value = (event.target as HTMLTextAreaElement).value;
    this.change.emit(value)
  }

  onNativeInput(event: Event): void {
    const input = event.target as HTMLInputElement | HTMLTextAreaElement;
    if (this.uppercase) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const upper = input.value.toUpperCase();
      if (input.value !== upper) {
        input.value = upper;
        if (this.form_control) {
          this.form_control.setValue(upper, { emitModelToViewChange: false });
        }
        if ((input as HTMLInputElement).type !== 'number' && start != null && end != null) {
          input.setSelectionRange(start, end);
        }
      }
    }

    if (!this.form_control) {
      this.onInputChange(event);
    }
  }

  get showError(): boolean {
    return this.has_error || (!!this.form_control && this.form_control.invalid && this.form_control.touched);
  }
  
  get errorMessage(): string {
    if (!this.showError || !this.form_control?.errors) {
      return ''
    }
    
    const errors = this.form_control.errors
    if (errors['required']) {
      return 'Este campo es obligatorio'
    }
    if (errors['min']) {
      return `El valor mínimo es ${errors['min'].min}`
    }
    if (errors['max']) {
      return `El valor máximo es ${errors['max'].max}`
    }
    if (errors['email']) {
      return 'Ingresa un email válido'
    }
    if (errors['pattern']) {
      return 'El formato no es válido'
    }
    if (errors['maxlength']) {
      return `Máximo ${errors['maxlength'].requiredLength} caracteres`
    }
    return 'Este campo tiene un error'
  }

}
