create table planned_week (
  -- What the plan depends on: the rules, the road file and how long the search ran.
  planner       text             not null,
  seed          integer          not null,
  stops         jsonb            not null,
  standard_cost double precision not null check (standard_cost > 0),
  planned_cost  double precision not null check (planned_cost > 0),
  saving        double precision not null generated always as (1 - planned_cost / standard_cost) stored,
  planning_ms   integer          not null,
  created_at    timestamptz      not null default now(),
  primary key (planner, seed)
);
