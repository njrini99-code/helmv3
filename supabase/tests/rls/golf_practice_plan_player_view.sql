-- Practice audit 2026-12-01, finding 2 (20261201090000, 20261201090100): a player reads a published plan only
-- through golf_practice_plan_player_view / _player_live, which return their own group, the stations and cells
-- their group is at and the pairings that include them; never another group's players, never the body directly.
-- Coaches read versions as before. Section 8: the Calendar's window on _player_live (20261203090000, replayed
-- after 20261201090000, so every check here reads the windowed signatures).
BEGIN;
\ir _helpers.sql
SELECT plan(50);

-- Fixture ----------------------------------------------------------------------------------------
-- Team X: coach H; players P1, P2 (group A), P3 (group B), P4 (group C). Team Y: player Q. N: signed in, on no team.
DO $$
DECLARE
  u_h uuid := '00000000-0000-0000-0000-0000000f2101';
  u_p1 uuid := '00000000-0000-0000-0000-0000000f2102'; u_p2 uuid := '00000000-0000-0000-0000-0000000f2103';
  u_p3 uuid := '00000000-0000-0000-0000-0000000f2104'; u_p4 uuid := '00000000-0000-0000-0000-0000000f2105';
  u_q uuid := '00000000-0000-0000-0000-0000000f2106'; u_n uuid := '00000000-0000-0000-0000-0000000f2107';
  c_h uuid := '00000000-0000-0000-0000-0000000f2201';
  p_1 uuid := '00000000-0000-0000-0000-0000000f2301'; p_2 uuid := '00000000-0000-0000-0000-0000000f2302';
  p_3 uuid := '00000000-0000-0000-0000-0000000f2303'; p_4 uuid := '00000000-0000-0000-0000-0000000f2304';
  p_q uuid := '00000000-0000-0000-0000-0000000f2305';
  o_1 uuid := '00000000-0000-0000-0000-0000000f2401';
  t_x uuid := '00000000-0000-0000-0000-0000000f2411'; t_y uuid := '00000000-0000-0000-0000-0000000f2412';
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    (u_h, 'ppv-h@helm.test', 'authenticated'), (u_p1, 'ppv-p1@helm.test', 'authenticated'),
    (u_p2, 'ppv-p2@helm.test', 'authenticated'), (u_p3, 'ppv-p3@helm.test', 'authenticated'),
    (u_p4, 'ppv-p4@helm.test', 'authenticated'), (u_q, 'ppv-q@helm.test', 'authenticated'),
    (u_n, 'ppv-n@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    (u_h, 'ppv-h@helm.test', 'coach'), (u_p1, 'ppv-p1@helm.test', 'player'), (u_p2, 'ppv-p2@helm.test', 'player'),
    (u_p3, 'ppv-p3@helm.test', 'player'), (u_p4, 'ppv-p4@helm.test', 'player'), (u_q, 'ppv-q@helm.test', 'player'),
    (u_n, 'ppv-n@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES (o_1, 'pgtap-ppv-org', 'college') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES (c_h, u_h, o_1) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id) VALUES
    (p_1, u_p1), (p_2, u_p2), (p_3, u_p3), (p_4, u_p4), (p_q, u_q) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id, gender) VALUES
    (t_x, 'pgtap-ppv-X', 'PGPVX1', o_1, 'mens'), (t_y, 'pgtap-ppv-Y', 'PGPVY1', o_1, 'womens')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES (t_x, c_h, 'head_coach', true)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    (t_x, p_1, 'active'), (t_x, p_2, 'active'), (t_x, p_3, 'active'), (t_x, p_4, 'active'), (t_y, p_q, 'active')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_events (id, team_id, created_by, title, event_type, location, start_time, end_time, all_day) VALUES
    ('00000000-0000-0000-0000-0000000f2501', t_x, c_h, 'Tuesday practice', 'practice', 'Range',
      now() + interval '2 days', now() + interval '2 days 3 hours', false);
END;
$$;

-- A published (flat) body, as golf_practice_plan_publish writes it, plus keys that must never reach a player.
CREATE TEMP TABLE fx (k text PRIMARY KEY, j jsonb NOT NULL);
GRANT SELECT ON fx TO authenticated, anon;
INSERT INTO fx (k, j) VALUES ('live', '{"v":2,"focus":"Wedges","notes":"Bring water","place":"Range","arrivalBufferMin":15,
  "bring":[],"variant":"main","title":"Tuesday practice","drills":{},"why":{"b1":{"aim":"coach reasoning"}},
  "players":["00000000-0000-0000-0000-0000000f2301","00000000-0000-0000-0000-0000000f2302",
             "00000000-0000-0000-0000-0000000f2303","00000000-0000-0000-0000-0000000f2304"],
  "groups":[
    {"id":"gA","name":"Group A","players":["00000000-0000-0000-0000-0000000f2301","00000000-0000-0000-0000-0000000f2302"],"savedGroupId":null},
    {"id":"gB","name":"Group B","players":["00000000-0000-0000-0000-0000000f2303"],"savedGroupId":null},
    {"id":"gC","name":"Group C","players":["00000000-0000-0000-0000-0000000f2304"],"savedGroupId":null}],
  "blocks":[
    {"id":"b1","kind":"team","title":"Warm up","len":15,"coach":null,"note":"","place":"Range","drill":null,"why":"coach reasoning"},
    {"id":"b2","kind":"stations","title":"Auto rotation","len":25,"coach":null,"note":"",
     "stations":[{"id":"s0","place":"Green","coach":null,"drill":null,"note":""},{"id":"s1","place":"Bunker","coach":null,"drill":null,"note":""},
                 {"id":"s2","place":"Chip","coach":null,"drill":null,"note":"Ava only"},{"id":"s3","place":"Pitch","coach":null,"drill":null,"note":""}],
     "groupIds":["gA","gB"],"turnMin":10,"moveMin":5,"turns":2},
    {"id":"b3","kind":"stations","title":"Set rotation","len":25,"coach":null,"note":"",
     "stations":[{"id":"x0","place":"Tee","coach":null,"drill":null,"note":""},{"id":"x1","place":"Fairway","coach":null,"drill":null,"note":""}],
     "groupIds":["gB","gC"],"turnMin":10,"moveMin":5,"turns":2,"grid":[["gB","gC"],["gC","gB"]]},
    {"id":"b4","kind":"course","title":"Nine holes","len":90,"coach":null,"note":"","holeFrom":1,"holeTo":9,"format":"stroke",
     "pairings":[{"teeMin":0,"players":["00000000-0000-0000-0000-0000000f2301","00000000-0000-0000-0000-0000000f2302"]},
                 {"teeMin":10,"players":["00000000-0000-0000-0000-0000000f2303","00000000-0000-0000-0000-0000000f2304"]}],"qualifierId":null},
    {"id":"b5","kind":"own","title":"Own work","len":20,"coach":null,"note":"","place":"Range",
     "lines":{"00000000-0000-0000-0000-0000000f2303":"Secret line for P3"}}]}'),
('makeup', '{"v":2,"focus":"Missed Tuesday","notes":"","place":"","arrivalBufferMin":0,"bring":[],"variant":"main",
  "players":["00000000-0000-0000-0000-0000000f2302"],"groups":[],
  "blocks":[{"id":"m1","kind":"team","title":"Putting","len":30,"coach":null,"note":"","place":"Green","drill":null}]}');

INSERT INTO public.golf_practice_plans (id, team_id, kind, event_id, title, status, body, published_version, published_at,
    first_published_at, created_by)
VALUES ('00000000-0000-0000-0000-0000000f2701', '00000000-0000-0000-0000-0000000f2411', 'event',
    '00000000-0000-0000-0000-0000000f2501', 'Tuesday practice', 'published', '{}', 1, now(), now(),
    '00000000-0000-0000-0000-0000000f2101');
INSERT INTO public.golf_practice_plans (id, team_id, kind, for_player_id, due_on, title, status, body, published_version,
    published_at, first_published_at, created_by)
VALUES ('00000000-0000-0000-0000-0000000f2702', '00000000-0000-0000-0000-0000000f2411', 'makeup',
    '00000000-0000-0000-0000-0000000f2302', current_date + 3, 'Make-up', 'published', '{}', 1, now(), now(),
    '00000000-0000-0000-0000-0000000f2101');
INSERT INTO public.golf_practice_plan_versions (plan_id, team_id, kind, event_id, for_player_id, version, title, body,
    is_live, published_by)
VALUES
  ('00000000-0000-0000-0000-0000000f2701', '00000000-0000-0000-0000-0000000f2411', 'event',
    '00000000-0000-0000-0000-0000000f2501', NULL, 1, 'Tuesday practice', (SELECT j FROM fx WHERE k = 'live'), true,
    '00000000-0000-0000-0000-0000000f2101'),
  ('00000000-0000-0000-0000-0000000f2702', '00000000-0000-0000-0000-0000000f2411', 'makeup', NULL,
    '00000000-0000-0000-0000-0000000f2302', 1, 'Make-up', (SELECT j FROM fx WHERE k = 'makeup'), true,
    '00000000-0000-0000-0000-0000000f2101');
INSERT INTO public.golf_practice_plan_lines (plan_id, version, team_id, player_id, block_id, line) VALUES
  ('00000000-0000-0000-0000-0000000f2701', 1, '00000000-0000-0000-0000-0000000f2411',
    '00000000-0000-0000-0000-0000000f2301', 'b5', 'Wedges 50 to 90'),
  ('00000000-0000-0000-0000-0000000f2701', 1, '00000000-0000-0000-0000-0000000f2411',
    '00000000-0000-0000-0000-0000000f2303', 'b5', 'Secret line for P3');

-- 1. Grants and the policy ------------------------------------------------------------------------
SELECT ok(has_function_privilege('authenticated', 'public.golf_practice_plan_player_view(uuid)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.golf_practice_plan_player_live(uuid, timestamptz, timestamptz)', 'EXECUTE'),
  'signed-in users may call the two player reads');
SELECT ok(NOT has_function_privilege('anon', 'public.golf_practice_plan_player_view(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.golf_practice_plan_player_live(uuid, timestamptz, timestamptz)', 'EXECUTE'),
  'anon may not call the player reads');
SELECT ok(NOT has_function_privilege('authenticated', 'public.golf_practice_plan_player_body(jsonb, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.golf_practice_plan_player_rows(uuid, uuid, timestamptz, timestamptz)', 'EXECUTE'),
  'the projection and row helpers are not callable by signed-in users');
SELECT ok((SELECT qual NOT LIKE '%is_golf_team_player%' FROM pg_catalog.pg_policies WHERE schemaname = 'public'
  AND tablename = 'golf_practice_plan_versions' AND policyname = 'golf_practice_plan_versions_select'),
  'the versions SELECT policy has no player branch');
SELECT ok((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_catalog.pg_proc
  WHERE oid = 'public.golf_practice_plan_player_view(uuid)'::regprocedure), 'the view is SECURITY DEFINER with search_path pinned');
-- 20261203090000 drops the unwindowed signatures: with both present, a call naming only p_team_id (the app before the
--   window, and Practice home today) would be ambiguous.
SELECT ok(to_regprocedure('public.golf_practice_plan_player_live(uuid)') IS NULL
  AND to_regprocedure('public.golf_practice_plan_player_rows(uuid, uuid)') IS NULL
  AND (SELECT count(*) FROM pg_catalog.pg_proc WHERE pronamespace = 'public'::regnamespace
    AND proname IN ('golf_practice_plan_player_live', 'golf_practice_plan_player_rows')) = 2,
  'one signature each of _player_live and _player_rows: the windowed ones');

-- 2. P1 (group A) ---------------------------------------------------------------------------------
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_versions), 0, 'a player selects no version row directly');
SELECT is((SELECT count(body)::int FROM public.golf_practice_plan_versions
  WHERE plan_id = '00000000-0000-0000-0000-0000000f2701'), 0, 'a player cannot select the body directly');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701')), 1,
  'a player reads the live version through the view');
CREATE TEMP TABLE p1 ON COMMIT DROP AS
  SELECT body FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701');
SELECT is((SELECT body -> 'groups' FROM p1),
  '[{"id":"gA","name":"Group A","players":["00000000-0000-0000-0000-0000000f2301","00000000-0000-0000-0000-0000000f2302"],"savedGroupId":null},
    {"id":"_2","name":"","players":[],"savedGroupId":null},{"id":"_3","name":"","players":[],"savedGroupId":null}]'::jsonb,
  'the player gets their own group whole, and the other groups as empty stubs in place (letters hold)');
SELECT ok((SELECT body::text NOT LIKE '%0000000f2303%' AND body::text NOT LIKE '%0000000f2304%' FROM p1),
  'no id of a player outside the caller''s group appears anywhere in the result');
SELECT ok((SELECT body::text NOT LIKE '%Secret line%' AND body::text NOT LIKE '%coach reasoning%'
  AND body::text NOT LIKE '%Group B%' AND body::text NOT LIKE '%gB%' AND body::text NOT LIKE '%gC%' FROM p1),
  'no other player''s line, no Why, no other group''s name or id');
SELECT is((SELECT body -> 'players' FROM p1), '["00000000-0000-0000-0000-0000000f2301"]'::jsonb,
  'the plan''s player list is the caller alone');
SELECT is((SELECT jsonb_agg(b -> 'len' ORDER BY o) FROM p1, jsonb_array_elements(body -> 'blocks') WITH ORDINALITY AS x(b, o)),
  '[15,25,25,90,20]'::jsonb, 'every block stays, in order, with its length (the player''s clock does not move)');
SELECT is((SELECT body -> 'blocks' -> 1 -> 'grid' FROM p1), '[["gA",""],["","gA"]]'::jsonb,
  'an automatic rotation is worked out and cut to the group''s stations and cells');
SELECT is((SELECT jsonb_path_query_array(body -> 'blocks' -> 1, '$.stations[*].id') FROM p1), '["s0","s1"]'::jsonb,
  'only the stations the group is at');
SELECT is((SELECT body -> 'blocks' -> 1 -> 'groupIds' FROM p1), '["gA"]'::jsonb, 'the rotation names only the caller''s group');
SELECT is((SELECT jsonb_build_array(body -> 'blocks' -> 2 -> 'stations', body -> 'blocks' -> 2 -> 'grid') FROM p1), '[[],[[],[]]]'::jsonb,
  'a rotation the group sits out has no stations and empty turns');
SELECT is((SELECT body -> 'blocks' -> 3 -> 'pairings' FROM p1),
  '[{"teeMin":0,"players":["00000000-0000-0000-0000-0000000f2301","00000000-0000-0000-0000-0000000f2302"]},{"teeMin":10,"players":[]}]'::jsonb,
  'the caller''s pairing whole; other pairings with no players');
SELECT ok((SELECT body -> 'blocks' -> 4 -> 'lines' = '{}'::jsonb AND NOT body ? 'why'
  AND NOT jsonb_path_exists(body, 'lax $.blocks[*].why') FROM p1), 'no lines and no Why in the body');
SELECT is((SELECT line FROM public.golf_practice_plan_lines WHERE plan_id = '00000000-0000-0000-0000-0000000f2701'),
  'Wedges 50 to 90', 'a player still reads their own own-work line (live check through the helper)');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411')), 1,
  'a team''s live plans: the event plan, not a teammate''s make-up');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2702')), 0,
  'a player cannot read a teammate''s make-up');

-- 3. P3 (group B) ---------------------------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2104","role":"authenticated"}';
CREATE TEMP TABLE p3 ON COMMIT DROP AS
  SELECT body FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701');
SELECT is((SELECT jsonb_path_query_array(body, '$.groups[*].id') FROM p3), '["_1","gB","_3"]'::jsonb,
  'group B stays second, so its letter stays B');
SELECT is((SELECT body -> 'blocks' -> 1 -> 'grid' FROM p3), '[["gB",""],["","gB"]]'::jsonb,
  'group B''s cells of the automatic rotation');
SELECT is((SELECT jsonb_path_query_array(body -> 'blocks' -> 1, '$.stations[*].id') FROM p3), '["s1","s2"]'::jsonb,
  'group B''s stations of the automatic rotation');
SELECT is((SELECT body -> 'blocks' -> 2 -> 'grid' FROM p3), '[["gB",""],["","gB"]]'::jsonb,
  'group B''s cells of a set rotation');
SELECT ok((SELECT body::text NOT LIKE '%0000000f2301%' AND body::text NOT LIKE '%0000000f2302%' FROM p3),
  'P3 sees no group A player');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_lines), 1, 'P3 reads only their own line');

-- 4. P2: own make-up ------------------------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2103","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL)), 2, 'a player reads their own make-up and the team plan');

-- 5. Outsiders ------------------------------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2106","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL)), 0, 'a player on another team gets nothing');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2107","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL))
  + (SELECT count(*)::int FROM public.golf_practice_plan_versions), 0, 'a signed-in user on no team gets nothing');
RESET role;
SET LOCAL role TO anon;
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701')$$,
  '42501', NULL, 'anon cannot call the view');

-- 6. Coaches unchanged ----------------------------------------------------------------------------
RESET role;
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2101","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_versions), 2, 'a coach reads every version of the team');
SELECT is((SELECT body FROM public.golf_practice_plan_versions WHERE plan_id = '00000000-0000-0000-0000-0000000f2701'),
  (SELECT j FROM fx WHERE k = 'live'), 'a coach reads the full body, every group included');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_lines), 2, 'a coach reads every own-work line');

-- 6b. An inactive player, and a player in no group (migration review 2 Dec) ---------------------------
RESET role;
UPDATE public.golf_team_members SET status = 'inactive'
 WHERE team_id = '00000000-0000-0000-0000-0000000f2411' AND player_id = '00000000-0000-0000-0000-0000000f2304';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2105","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411')), 0,
  'a player made inactive on the team reads no plan, by id, unscoped or by team');
RESET role;
UPDATE public.golf_team_members SET status = 'active'
 WHERE team_id = '00000000-0000-0000-0000-0000000f2411' AND player_id = '00000000-0000-0000-0000-0000000f2304';
INSERT INTO auth.users (id, email, role) VALUES ('00000000-0000-0000-0000-0000000f2108', 'ppv-p5@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
INSERT INTO public.users (id, email, role) VALUES ('00000000-0000-0000-0000-0000000f2108', 'ppv-p5@helm.test', 'player')
  ON CONFLICT DO NOTHING;
INSERT INTO public.golf_players (id, user_id) VALUES ('00000000-0000-0000-0000-0000000f2306', '00000000-0000-0000-0000-0000000f2108')
  ON CONFLICT DO NOTHING;
INSERT INTO public.golf_team_members (team_id, player_id, status)
  VALUES ('00000000-0000-0000-0000-0000000f2411', '00000000-0000-0000-0000-0000000f2306', 'active') ON CONFLICT DO NOTHING;
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2108","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701')), 1,
  'a team player in no group still reads the team plan');
SELECT ok((SELECT bool_and(pg_catalog.jsonb_array_length(g -> 'players') = 0 AND g ->> 'name' = '')
             FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701') v,
                  pg_catalog.jsonb_array_elements(v.body -> 'groups') g),
  'a player in no group sees every group as an empty stub: no name, no player');
RESET role;

-- 7. R20: a cancelled practice, then a plan taken down ---------------------------------------------
RESET role;
UPDATE public.golf_events SET status = 'cancelled' WHERE id = '00000000-0000-0000-0000-0000000f2501';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL)), 0,
  'a practice with status cancelled: the player reads no plan for it');
RESET role;
UPDATE public.golf_events SET status = DEFAULT, cancelled_at = now() WHERE id = '00000000-0000-0000-0000-0000000f2501';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL)), 0,
  'a practice with cancelled_at set: the player reads no plan for it');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2103","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_live(NULL)), 1,
  'a make-up has no practice to cancel: still readable while the team plan is not');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2101","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_versions WHERE plan_id = '00000000-0000-0000-0000-0000000f2701'), 1,
  'the coach still reads the cancelled practice''s version');
RESET role;
UPDATE public.golf_events SET cancelled_at = NULL WHERE id = '00000000-0000-0000-0000-0000000f2501';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701')), 1,
  'the practice back on: the player reads the plan again');
RESET role;
UPDATE public.golf_practice_plan_versions SET is_live = false WHERE plan_id = '00000000-0000-0000-0000-0000000f2701';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_view('00000000-0000-0000-0000-0000000f2701'))
  + (SELECT count(*)::int FROM public.golf_practice_plan_lines), 0, 'once taken down, a player reads neither the plan nor their line');

-- 8. The Calendar's window counts before the cap (Codex review of PR #2710, 20261203090000) ----------
-- 200 newer live plans on practices two months out: the team's newest 200 no longer include Tuesday's, so a read with
-- no window leaves it out, and the Calendar (which passes the window it shows) must still mark Tuesday. The read with
-- no window names only p_team_id, as the app did before the window: it reads what 20261201090000 returned.
RESET role;
UPDATE public.golf_practice_plan_versions SET is_live = true WHERE plan_id = '00000000-0000-0000-0000-0000000f2701';
DO $$
DECLARE
  e uuid;
  p uuid;
BEGIN
  FOR i IN 1..200 LOOP
    e := gen_random_uuid();
    p := gen_random_uuid();
    INSERT INTO public.golf_events (id, team_id, created_by, title, event_type, location, start_time, end_time, all_day)
    VALUES (e, '00000000-0000-0000-0000-0000000f2411', '00000000-0000-0000-0000-0000000f2201', 'Later practice ' || i,
      'practice', 'Range', now() + interval '60 days' + i * interval '1 day',
      now() + interval '60 days' + i * interval '1 day' + interval '2 hours', false);
    INSERT INTO public.golf_practice_plans (id, team_id, kind, event_id, title, status, body, published_version, published_at,
        first_published_at, created_by)
    VALUES (p, '00000000-0000-0000-0000-0000000f2411', 'event', e, 'Later ' || i, 'published', '{}', 1, now(), now(),
      '00000000-0000-0000-0000-0000000f2101');
    INSERT INTO public.golf_practice_plan_versions (plan_id, team_id, kind, event_id, version, title, body, is_live,
        published_by, published_at)
    VALUES (p, '00000000-0000-0000-0000-0000000f2411', 'event', e, 1, 'Later ' || i, '{"v":2,"blocks":[]}', true,
      '00000000-0000-0000-0000-0000000f2101', now() + interval '1 minute');
  END LOOP;
END;
$$;
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2102","role":"authenticated"}';
SELECT ok(NOT EXISTS (SELECT 1 FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411')
    WHERE plan_id = '00000000-0000-0000-0000-0000000f2701'),
  'with no window, 200 newer plans fill the cap and Tuesday''s is left out (why the Calendar passes its window)');
SELECT is((SELECT array_agg(plan_id) FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411',
    now(), now() + interval '14 days')), ARRAY['00000000-0000-0000-0000-0000000f2701'::uuid],
  'the Calendar''s window reads Tuesday''s plan; the newer plans outside it do not count toward the cap');
SELECT is((SELECT array_agg(plan_id) FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411',
    now() + interval '2 days 1 hour', now() + interval '14 days')), ARRAY['00000000-0000-0000-0000-0000000f2701'::uuid],
  'a practice already under way when the window opens overlaps it');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_player_live('00000000-0000-0000-0000-0000000f2411',
    NULL, now() + interval '1 day')), 0, 'a window that closes before the practice starts reads no plan');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000f2103","role":"authenticated"}';
SELECT is((SELECT array_agg(kind) FROM public.golf_practice_plan_player_live(NULL, now() - interval '1 day',
    now() + interval '14 days')), ARRAY['event'::text],
  'a windowed read is event plans only: P2 gets Tuesday''s, not their make-up');
RESET role;

SELECT * FROM finish();
ROLLBACK;
