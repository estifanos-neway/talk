#!/bin/bash
# Simulated week for the two test learners on staging. Each "day": one session each (two on day 7), the main pages
# checked, the reminder row read, then every timestamp of both learners moved back one day.
cd /tmp/claude-1000/tal19
D=zbzyVNJH7QCNXCjjk898McODg3gWF2UK; P=XGuAuymu601tMsCqRhTxe79V5ev6ckyj
for day in 1 2 3 4 5 6 7; do
  echo "===== DAY $day $(date -u +%T)"
  runs=1; [ $day = 7 ] && runs=2
  for r in $(seq $runs); do
    node lesson.mjs state-d.json desktop w$day-d$r 60 > logs/w$day-d$r.log 2>&1 &
    node lesson.mjs state-p.json phone w$day-p$r 60 > logs/w$day-p$r.log 2>&1 &
    wait
    for f in logs/w$day-d$r.log logs/w$day-p$r.log; do echo "--- $f"; grep -E "session over|STUCK|NO ACTION|NO CONTINUE|steps |ERRORS|TODAY:" $f; done
  done
  node pages.mjs state-d.json desktop w$day-pg-d > logs/w$day-pages-d.log 2>&1
  node pages.mjs state-p.json phone w$day-pg-p > logs/w$day-pages-p.log 2>&1
  for f in logs/w$day-pages-d.log logs/w$day-pages-p.log; do echo "--- $f"; grep -E '"head"|ERRORS' $f | cut -c1-200; done
  ./psql.sh staging "select 'reminder', enabled, last_sent_day, sent from reminders where user_id='$D'"
  ./psql.sh staging "select 'practice', user_id, to_char(at,'MM-DD'), round(sum(minutes)::numeric,1) from practice_log where user_id in ('$D','$P') group by 2,3 order by 2,3"
  [ $day -lt 7 ] && { ./shift.sh staging $D 1; ./shift.sh staging $P 1; }
done
echo "===== WEEK DONE $(date -u +%T)"
