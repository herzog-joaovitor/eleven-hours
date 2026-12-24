package com.elevenhours.planner;

import static com.elevenhours.planner.Rules.*;

/** One driver's day, played forward under the rest law. See docs/rest-law.md. */
final class Clock {
  private static final double EPSILON = 1e-6;

  double time;
  double km;
  /** Hours at the wheel since the last rest. */
  private double driving;
  /** Hours of work since the last sleep. */
  private double work;
  private boolean eaten;
  /** Km since the last fuel stop. */
  private double tank;

  Clock(double start) {
    time = start;
  }

  Clock(Clock other) {
    time = other.time;
    km = other.km;
    driving = other.driving;
    work = other.work;
    eaten = other.eaten;
    tank = other.tank;
  }

  boolean hasWorked() {
    return work >= 1;
  }

  /** Whether this driver is no later and no more tired than another one at the same stop. */
  boolean isAsGoodAs(Clock other) {
    return time <= other.time + 1e-9
        && work <= other.work + 1e-9
        && driving <= other.driving + 1e-9
        && (eaten || !other.eaten);
  }

  void sleep() {
    sleep(DAILY_REST);
  }

  private void sleep(double hours) {
    time += hours;
    driving = work = 0;
    eaten = false;
    refuel();
  }

  /** The first rest of the day is the meal break, later ones are short. */
  private void rest() {
    time += eaten ? SHORT_REST : MEAL_BREAK;
    eaten = true;
    driving = 0;
    refuel();
  }

  /** Fuel is bought right after a rest, when the truck is parked anyway. */
  private void refuel() {
    if (tank > KM_PER_TANK && work + REFUELLING <= MAX_WORK) {
      work(REFUELLING);
      tank = 0;
    }
  }

  private void work(double hours) {
    time += hours;
    work += hours;
  }

  void drive(double hours, double distance) {
    double speed = hours > 0 ? distance / hours : 0;
    double left = hours;
    while (left > 1e-9) {
      double untilSleep = MAX_WORK - work;
      double untilRest =
          Math.min(MAX_DRIVING - driving, eaten ? Double.POSITIVE_INFINITY : MAX_WORK_BEFORE_MEAL - work);
      if (untilSleep < EPSILON) sleep();
      else if (untilRest < EPSILON) rest();
      else {
        double now = Math.min(left, Math.min(untilSleep, untilRest));
        work(now);
        driving += now;
        km += now * speed;
        tank += now * speed;
        left -= now;
      }
    }
  }

  /** Waits for the gate if needed, then unloads. */
  void unload(double closes) {
    while (true) {
      double midnight = Math.floor((time + EPSILON) / 24) * 24;
      boolean inTime = time - midnight + UNLOADING <= closes + EPSILON;
      double wait = midnight + (inTime ? 0 : 24) + GATE_OPENS - time;
      if (wait >= DAILY_REST) {
        sleep(wait);
      } else if (wait > EPSILON) {
        double meal = !eaten && wait >= MEAL_BREAK ? MEAL_BREAK : 0;
        if (work + wait - meal + UNLOADING > MAX_WORK + EPSILON) sleep();
        else if (meal > 0) rest();
        else if (!eaten && work + wait > MAX_WORK_BEFORE_MEAL) rest();
        else work(wait);
      } else if (work + UNLOADING > MAX_WORK + EPSILON) {
        sleep();
      } else if (!eaten && work + UNLOADING > MAX_WORK_BEFORE_MEAL + EPSILON) {
        rest();
      } else {
        work(UNLOADING);
        return;
      }
    }
  }
}
