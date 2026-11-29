#!/bin/sh
# Moves one test user's clock: every timestamp in their rows goes back by N days (default 1), as if it all happened
# earlier. Only rows with user_id = <id> (and their own user row). usage: shift.sh prod|staging <userId> [days]
ENVN=$1; U=$2; D=${3:-1}
case "$U" in *"'"*) echo bad id; exit 1;; esac
/tmp/claude-1000/tal19/psql.sh $ENVN "
DO \$\$
DECLARE r record; n bigint; total bigint := 0;
BEGIN
  FOR r IN
    SELECT c.table_name, c.column_name FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.data_type IN ('timestamp with time zone','timestamp without time zone')
      AND EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema='public' AND k.table_name=c.table_name AND k.column_name='user_id')
      AND c.table_name NOT IN ('rate_limits','auth_session','auth_account','billing_plan','billing_customers','payments','account_usage')
      AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema='public' AND t.table_name=c.table_name AND t.table_type='BASE TABLE')
  LOOP
    EXECUTE format('UPDATE %I SET %I = %I - make_interval(days => %s) WHERE user_id = %L AND %I IS NOT NULL', r.table_name, r.column_name, r.column_name, $D, '$U', r.column_name);
    GET DIAGNOSTICS n = ROW_COUNT; total := total + n;
  END LOOP;
  UPDATE \"user\" SET created_at = created_at - make_interval(days => $D), updated_at = updated_at - make_interval(days => $D) WHERE id = '$U';
  UPDATE reminders SET last_sent_day = to_char(last_sent_day::date - $D, 'YYYY-MM-DD') WHERE user_id = '$U' AND last_sent_day ~ '^\d{4}-\d{2}-\d{2}\$';
  UPDATE reminders SET last_note_day = to_char(last_note_day::date - $D, 'YYYY-MM-DD') WHERE user_id = '$U' AND last_note_day ~ '^\d{4}-\d{2}-\d{2}\$';
  RAISE NOTICE 'shifted % values', total;
END \$\$;"
