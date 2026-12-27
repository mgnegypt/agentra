import './styles/main.css';

const EMPTY_MESSAGE = 'مفيش مهام. افتح Issue جديد';

export function bootstrapOffice(): void {
  const messageEl = document.getElementById('empty-message');
  if (messageEl !== null) {
    messageEl.textContent = EMPTY_MESSAGE;
  }
}

bootstrapOffice();
