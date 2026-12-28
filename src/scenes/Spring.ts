// Something that gives way, swings past and settles.
export class Spring {
  at = 0; v = 0;
  private pull: number; private loss: number;
  constructor(pull: number, loss: number) { this.pull = pull; this.loss = loss; }
  step(to: number, dt: number): void { this.v += ((to - this.at) * this.pull - this.v * this.loss) * dt; this.at += this.v * dt; }
  // a whole frame, in steps small enough for a stiff one
  run(to: number, secs: number): number { for (let left = Math.min(secs, 0.1); left > 0; left -= 0.008) this.step(to, Math.min(0.008, left)); return this.at; }
  rest(): void { this.at = this.v = 0; }
}
