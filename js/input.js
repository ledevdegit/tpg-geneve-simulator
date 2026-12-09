export class InputManager {
  constructor() {
    this.actions = {
      throttle: false, brake: false, steerLeft: false, steerRight: false,
    };
    this.onPress = {};
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.handleKey(e, true);
    });
    window.addEventListener('keyup', (e) => this.handleKey(e, false));
  }

  handleKey(e, down) {
    const c = e.code;
    let handled = true;
    switch (c) {
      case 'KeyW': case 'ArrowUp': this.actions.throttle = down; break;
      case 'KeyS': case 'ArrowDown': this.actions.brake = down; break;
      case 'KeyA': case 'ArrowLeft': this.actions.steerLeft = down; break;
      case 'KeyD': case 'ArrowRight': this.actions.steerRight = down; break;
      default: handled = false;
    }
    if (!down && !handled) return;
    if (down && this.onPress[c]) {
      this.onPress[c]();
      handled = true;
    }
    if (handled) e.preventDefault();
  }

  onPressKey(code, fn) {
    this.onPress[code] = fn;
  }
}
