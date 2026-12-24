# The rest law, as the planner applies it

Eleven Hours is named after the daily rest that Brazilian law gives a truck driver. This page lists each rule in the
planner, where it comes from, and what was left out. It is a reading of the law made for a demonstration. It is not
legal advice.

The numbers are in [`web/src/planner/rules.ts`](../web/src/planner/rules.ts), the driver's day is played forward in
[`clock.ts`](../web/src/planner/clock.ts), and [`audit.ts`](../web/src/planner/audit.ts) checks finished plans without
using the planner's code.

| Rule                                                         | Source                          |
| ------------------------------------------------------------ | ------------------------------- |
| At most 5.5 hours at the wheel without a rest                | Traffic Code (CTB), art. 67-C   |
| 30 minutes of rest before driving again                      | Traffic Code (CTB), art. 67-C   |
| One hour for a meal, which may also be the rest from driving | Labour Code (CLT), art. 235-C   |
| 8 hours of work a day and up to 2 of overtime                | Labour Code (CLT), art. 235-C   |
| 11 hours of rest within each 24 hours, in one piece          | CLT, art. 235-C, after ADI 5322 |
| Time spent waiting to load or unload is work                 | CLT, art. 235-C, after ADI 5322 |

Both articles were written by [Law 13.103 of 2015](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13103.htm).
In case ADI 5322 the Supreme Court struck down parts of it. Drivers can no longer split the 11 hours, and waiting time
can no longer be left out of the working day. The Court later decided that the ruling does not reach back to the time
before it was published
([decision of October 2024, in Portuguese](https://portal.trt3.jus.br/internet/jurisprudencia/repercussao-geral-e-controle-concentrado-adi-adc-e-adpf-stf/downloads/acordao-ed-adi-5322.pdf)).

## Choices made where the law leaves room

- **Unloading does not count as a rest from driving.** The driver is working, so the 5.5 hours keep running.
- **The meal starts before 6 hours of work.**
- **Overtime stops at 2 hours.** The law allows up to 4 with a collective agreement, and the planner does not assume one.
- **Fuelling counts as work.**

## Left out

- **The 35 hours of weekly rest.** Every trip here fits in one week, and the rest would fall after it.
- **Two drivers in one truck**, which has its own rules.
- **Night work, pay and holidays.** They change what a trip costs, not whether it is allowed.
