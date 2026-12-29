export type ControlList = [keys: string, action: string][];

/** All of the HTML interface: start and pause panel, street name and credits. */
export class Ui {
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly street: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly hint: HTMLElement;
  private streetName = '';
  private lastSpeed: number | null = null;
  private lastHint = '';

  constructor(root: HTMLElement, controls: ControlList, onStart: () => void) {
    this.root = root;
    root.innerHTML = `
      <div class="hud">
        <div class="speed" hidden><strong>0</strong> km/h</div>
        <div class="street" hidden></div>
      </div>
      <div class="hint" role="status" hidden></div>
      <section class="panel" aria-labelledby="title">
        <h1 id="title">Terra Rasgada</h1>
        <p class="status" role="status">Carregando o Centro de Sorocaba…</p>
        <button type="button" disabled>Explorar</button>
        <h2>Controles</h2>
        <dl>${controls.map(([k, a]) => `<div><dt>${k}</dt><dd>${a}</dd></div>`).join('')}</dl>
        <p class="sources">Prédios: <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>, com Google Open Buildings e Microsoft. Alturas: <a href="https://human-settlement.emergency.copernicus.eu" target="_blank" rel="noopener">GHSL</a>, Comissão Europeia. Relevo: SRTM, NASA.</p>
      </section>
      <a class="credits" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© colaboradores do OpenStreetMap</a>`;
    this.panel = root.querySelector('.panel')!;
    this.status = root.querySelector('.status')!;
    this.button = root.querySelector('button')!;
    this.street = root.querySelector('.street')!;
    this.speed = root.querySelector('.speed')!;
    this.speedValue = this.speed.querySelector('strong')!;
    this.hint = root.querySelector('.hint')!;
    this.button.addEventListener('click', onStart);
  }

  ready(): void {
    this.status.textContent = 'Centro de Sorocaba, fim de tarde.';
    this.button.disabled = false;
    this.button.focus();
  }

  showLockRefused(): void {
    this.status.textContent = 'O navegador não liberou o mouse. Espere um segundo e clique de novo.';
  }

  fail(message: string): void {
    this.status.textContent = message;
    this.status.classList.add('error');
  }

  setPlaying(playing: boolean): void {
    this.panel.hidden = playing;
    this.root.classList.toggle('playing', playing);
    if (playing) {
      this.status.textContent = 'Pausado';
      this.button.textContent = 'Continuar';
    } else {
      this.button.focus();
    }
  }

  setStreet(name: string): void {
    if (name === this.streetName) return;
    this.streetName = name;
    this.street.textContent = name;
    this.street.hidden = !name;
  }

  /** Speed in km/h, or null on foot. */
  setSpeed(speed: number | null): void {
    if (speed === this.lastSpeed) return;
    this.lastSpeed = speed;
    this.speed.hidden = speed === null;
    if (speed !== null) this.speedValue.textContent = String(speed);
  }

  setHint(text: string): void {
    if (text === this.lastHint) return;
    this.lastHint = text;
    this.hint.textContent = text;
    this.hint.hidden = !text;
  }
}
