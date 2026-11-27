class Clock {
  constructor() {
    this.timeElement = document.getElementById('time');
    this.timerId = null;
    this.lastText = '';
    this.timeFormatter = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });
    if (this.timeElement) this.startClock();
  }

  updateTime() {
    const text = this.timeFormatter.format(Date.now());
    if (text === this.lastText) return;
    this.lastText = text;
    this.timeElement.textContent = text;
  }

  startClock() {
    if (this.timerId != null) return;
    const tick = () => {
      this.updateTime();
      const next = 1000 - (Date.now() % 1000);
      this.timerId = setTimeout(tick, next);
    };
    tick();
  }

  stopClock() {
    if (this.timerId != null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}
