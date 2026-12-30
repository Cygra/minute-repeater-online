import { channels, graduation, positions, racks, readContacts, snails, type Channel, type Positions, type Tone } from './snails';
import { clamp, going, mod, SLIDE_LENGTH, TAU, winding } from './train';

export type Phase = 'idle' | 'wind' | 'return' | 'drop' | 'read' | Channel | 'lock';
export type Impact = { tone: Tone; rack: Channel; time: number };
const FALL = .038;
const fullWind = SLIDE_LENGTH / winding.radius;
// Reduction between the barrel arbor and each gathering arm. The two quarter
// pallets share one tooth pitch. Dead travel at the detent does not strike.
export const classicWorks = {
  cams: snails, readContacts, racks, graduation,
  period: { hour: .39, quarter: .49, minute: .32 }, speed: .31, fullWind,
  delays: () => ({ hour: .13, quarter: .13, minute: .13 }),
};

export interface StrikeWorks {
  cams: typeof snails;
  readContacts: typeof readContacts;
  graduation: typeof graduation;
  racks: Record<Channel, {
    clearance: number;
    pitch: number;
    trips: { tone: Tone; travel: number }[];
  }>;
  period: Positions;
  speed: number;
  fullWind: number;
  delays: (stops: Positions) => Positions;
  readHourOnWind?: boolean;
}

class Hammer {
  lift = .18;
  pallet = 0;
  flight = 0;
  sinceHit = 1;
  releasedBy: Channel | null = null;

  advance(dt: number, tension: number, releasedBy: Channel | null) {
    this.sinceHit += dt;
    this.pallet = tension;
    if (releasedBy) {
      this.flight = FALL;
      this.releasedBy = releasedBy;
    }
    if (this.flight > 0) {
      this.flight -= dt;
      this.lift = 1 - (1 - Math.max(this.flight, 0) / FALL) ** 2;
      if (this.flight <= 0) {
        this.sinceHit = 0;
        return this.releasedBy;
      }
    } else {
      const rebound = Math.min(1, this.sinceHit / .026);
      this.lift = rebound * (.18 + .21 * Math.exp(-35 * this.sinceHit) * Math.sin(110 * this.sinceHit)) + .82 * tension;
    }
    return null;
  }
}

/** One-way winding clutch, drop springs, governor, three gathering arms and two hammers. */
export class Repeater {
  phase: Phase = 'idle';
  slide = 0;
  auto = false;
  paused = false;
  private pauseOnRead = false;
  elapsed = 0;
  phaseTime = 0;
  wind = 0;
  governorAngle = 0;
  speed = 0;
  rotations: Positions | null = null;
  travel = positions();
  stops = positions();
  // A loose strike rack stays where the previous run left it.
  previousStops = positions();
  hits = positions();
  hammers = { low: new Hammer(), high: new Hammer() };
  private limit = 0;
  private delays = positions();
  private overrun = 0;

  constructor(readonly works: StrikeWorks = classicWorks) {}

  get busy() { return this.phase !== 'idle'; }
  get locked() { return this.busy && this.phase !== 'wind'; }
  touching(id: Channel) {
    return this.rotations !== null && this.travel[id] === this.stops[id];
  }
  get energy() { return (this.wind / this.works.fullWind) ** 2; }

  private enter(next: Phase) {
    this.phase = next;
    this.phaseTime = 0;
  }

  private requiredWind(stops: Positions, delays: Positions) {
    let total = 0;
    for (const id of channels) {
      const { clearance, pitch } = this.works.racks[id];
      total += this.works.speed * (delays[id] + (stops[id]-clearance)*this.works.period[id]/pitch);
    }
    return total;
  }

  private moveSlide(progress: number, driver: number) {
    this.slide = clamp(progress);
    this.wind = this.slide * this.works.fullWind;
    if (this.works.readHourOnWind) {
      // The winding lever itself carries the hour pin in this construction.
      // Both pallets remain blocked until the slide completes its stroke.
      const preview = this.works.readContacts(this.works.cams(driver));
      this.travel.hour = this.slide * preview.hour;
      this.wind = this.slide * this.requiredWind(preview,this.works.delays(preview));
    }
  }

  setSlide(progress: number, driver = 0) {
    if (this.locked) return;
    if (!this.busy) {
      this.hits = positions();
      this.elapsed = 0;
      this.enter('wind');
    }
    this.moveSlide(progress,driver);
  }

  start(pauseOnRead = false) {
    if (this.busy) return;
    this.setSlide(0);
    this.auto = true;
    this.pauseOnRead = pauseOnRead;
  }

  release(driver: number) {
    if (this.phase !== 'wind') return;
    this.auto = false;
    if (this.slide < 1) {
      this.enter('return');
      return;
    }
    // The all-or-nothing detent releases the feelers together. A holding
    // pawl preserves their reading if the hands advance during the strike.
    this.rotations = this.works.cams(driver);
    this.stops = this.works.readContacts(this.rotations);
    this.delays = this.works.delays(this.stops);
    this.limit = this.requiredWind(this.stops,this.delays);
    if (this.works.readHourOnWind) {
      this.travel.hour = this.stops.hour;
      this.wind = this.limit;
    }
    // Slipping bridle: only the working part of the wind couples to the train.
    this.overrun = Math.max(0, this.wind - this.limit);
    this.enter('drop');
  }

  reset() {
    const angle = this.governorAngle;
    Object.assign(this, new Repeater(this.works));
    this.governorAngle = angle;
  }

  advance(seconds: number, driver: number, onHit: (event: Impact) => void) {
    // Bound displacement per substep well below the finest tooth pitch even
    // on a dropped frame. Integrate only while the repeater is active.
    if (this.phase === 'wind' && !this.auto) return;
    while (!this.paused && seconds > 1e-10 && this.phase !== 'idle') {
      const dt = Math.min(1 / 360, seconds);
      seconds -= dt;
      this.elapsed += dt;
      this.phaseTime += dt;
      const tension = { low: 0, high: 0 };
      const released: Record<Tone, Channel | null> = { low: null, high: null };
      const phase = this.phase;
      if (phase === 'wind') {
        if (this.auto) {
          this.setSlide(this.slide + dt / .49, driver + seconds * TAU / 3600);
          if (this.slide === 1) this.release(driver + seconds * TAU / 3600);
        }
      } else if (phase === 'return') {
        this.moveSlide(this.slide - dt * 4,driver + seconds * TAU / 3600);
        if (!this.slide) this.enter('idle');
      } else if (phase === 'drop') {
        this.slide = Math.max(0, this.slide - dt * 4);
        this.wind = this.limit + this.overrun * (1 - clamp(this.phaseTime / .26));
        for (const id of channels) {
          if (id === 'hour' && this.works.readHourOnWind) continue;
          const u = clamp(this.phaseTime / .23);
          this.travel[id] = this.stops[id] * u ** 2;
        }
        if (this.phaseTime >= .26) {
          this.enter('read');
          this.paused = this.pauseOnRead;
          this.pauseOnRead = false;
        }
      } else if (phase === 'read') {
        // All three feelers remain seated before the first gathering arm engages.
        if (this.phaseTime >= .15) this.enter('hour');
      } else if (phase === 'lock') {
        this.speed *= Math.exp(-35 * dt);
        this.governorAngle -= this.speed * dt;
        if (this.phaseTime >= .21) {
          this.speed = this.wind = 0;
          this.previousStops = { ...this.stops };
          this.rotations = null;
          this.enter('idle');
        }
      } else {
        // A preloaded spring drives a fly governor with quadratic drag.
        const torque = .94 + this.wind / this.works.fullWind * .12;
        this.speed += 7 * (torque - (this.speed / this.works.speed) ** 2) * dt;
        const turn = this.speed * dt;
        this.governorAngle -= turn;
        this.wind = Math.max(0, this.wind - turn);
        const { pitch, clearance, trips } = this.works.racks[phase];
        const before = this.travel[phase];
        const displacement = turn / this.works.speed;
        const loaded = Math.min(displacement, Math.max(0, (before - clearance) * this.works.period[phase] / pitch));
        const after = Math.max(0, before - loaded * pitch / this.works.period[phase] -
          (displacement - loaded) * clearance / this.delays[phase]);
        this.travel[phase] = after;
        // Only a tooth crossing its pallet on the return stroke releases a hammer.
        for (const tooth of trips) {
          const distance = (after - tooth.travel) / pitch;
          if (distance >= 0 && distance < .26) tension[tooth.tone] = 1 - distance / .26;
          if (before >= tooth.travel && after < tooth.travel) released[tooth.tone] = phase;
        }
        if (after === 0) this.enter(channels[channels.indexOf(phase) + 1] ?? 'lock');
      }
      for (const tone of ['low', 'high'] as const) {
        const rack = this.hammers[tone].advance(dt, tension[tone], released[tone]);
        if (rack) {
          this.hits[rack]++;
          onHit({ rack, tone, time: this.elapsed });
        }
      }
    }
  }
}

export function localSeconds(date = new Date()) {
  return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000;
}

// An ideal regulated movement. One half-tooth of the 20-tooth escape
// wheel is unlocked on each half-swing. The ratio back to the barrel
// determines the amount of mainspring paid out, including on large dt.
const beats = 4;
const escapeStep = TAU / 40;
const barrelStep = going.barrel.ratio / going.escapePinion.ratio * escapeStep;
const capacity = 8 * TAU; // eight barrel revolutions between simulated windings

export class GoingTrain {
  position = 0;
  reserve = capacity;
  private unlocked = 0;

  constructor(seconds: number) {
    this.position = seconds;
    this.unlocked = Math.floor(seconds * beats);
    this.reserve -= mod(this.unlocked * barrelStep, capacity);
  }

  get driver() { return this.unlocked * escapeStep / going.escapePinion.ratio; }

  advance(dt: number) {
    const previous = this.position;
    this.position += dt;
    const ticks = Math.floor(this.position * beats) - Math.floor(previous * beats);
    const needed = ticks * barrelStep;
    // An ideal automatic winder maintains preload, without resetting phase.
    if (this.reserve <= needed) this.reserve += capacity * (1 + Math.floor((needed - this.reserve) / capacity));
    this.reserve -= needed;
    this.unlocked += ticks;
  }
}

export class Movement {
  repeater: Repeater;
  constructor(works: StrikeWorks = classicWorks) { this.repeater = new Repeater(works); }
  going = new GoingTrain(localSeconds());
  private handOffset = 0;
  manual = false;
  slow = false;
  get paused() { return this.repeater.paused; }
  set paused(value: boolean) { this.repeater.paused = value; }
  crown = 0;
  explosion = 0;
  selected: string | null = null;
  teaching = false;
  transparent = false;
  dialVisible = false;

  get layerSpacing() { return 1 + this.explosion * 3.9; }
  get seconds() { return this.going.position + this.handOffset; }
  get driver() { return this.trainAngle - TAU * this.handOffset / 3600; }
  get cams() { return this.repeater.rotations ?? this.repeater.works.cams(this.driver); }
  get trainAngle() { return this.going.driver; }
  get running() { return this.going.position; }

  adjust(delta: number) {
    if (this.repeater.busy) return;
    this.manual = true;
    this.handOffset += delta;
    this.crown += TAU * delta / 2400;
  }

  setTime(seconds: number) {
    if (this.repeater.busy) return;
    this.adjust(seconds - this.seconds);
    this.going = new GoingTrain(seconds);
    this.handOffset = 0;
  }

  sync() {
    if (this.repeater.busy) return;
    this.manual = false;
    this.going = new GoingTrain(localSeconds());
    this.handOffset = 0;
  }

  advance(realDt: number, onHit: (event: Impact) => void) {
    if (this.paused) return;
    const dt = realDt * (this.slow ? .1 : 1);
    // The automatic slide may release or pause partway through a frame.
    // Locate release in continuous time, but only pay out completed beats.
    const before = this.repeater.elapsed;
    const end = this.driver - (mod(this.running, .25) + dt) * TAU / 3600;
    this.repeater.advance(dt, end, onHit);
    this.going.advance(this.paused ? this.repeater.elapsed - before : dt);
  }
}

export function digital(seconds: number) {
  return [3600, 60, 1].map((unit, i) =>
    String(Math.floor(mod(seconds / unit, i === 0 ? 24 : 60))).padStart(2, '0'));
}
