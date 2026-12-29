-- 한 대만 전용 DB의 등록·도전 검증. 마지막에 테스트 변경 전체를 되돌린다.
begin;
set local role service_role;
do $test$
declare
    at_ms bigint := floor(extract(epoch from now())*1000)::bigint;
    player text := 'verify-'||substr(gen_random_uuid()::text,1,8);
    monday bigint := (extract(epoch from date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')*1000)::bigint;
    browser text := replace(gen_random_uuid()::text,'-','');
    request jsonb := jsonb_build_object('n',player,'browser',browser,'monday',monday,'g','보라','goal',4320,'at',at_ms-4260);
    other_name jsonb := request||jsonb_build_object('n',player||'b');
    other_browser jsonb := request||jsonb_build_object('browser',replace(gen_random_uuid()::text,'-',''));
    ticket jsonb;
    played jsonb;
    result jsonb;
begin
    if public.uppibbo_hit('register',request-'browser')->>'error' is distinct from 'browser' then raise exception 'missing browser'; end if;
    if public.uppibbo_hit('register',request||jsonb_build_object('monday',monday-604800000))->>'error' is distinct from 'week' then
        raise exception 'expired week';
    end if;
    if public.uppibbo_hit('start',request)->>'error' is distinct from 'unregistered' then raise exception 'unregistered'; end if;
    result := public.uppibbo_hit('register',request);
    if result->>'n' is distinct from player or (result->>'monday')::bigint is distinct from monday then raise exception 'register'; end if;
    if public.uppibbo_hit('register',request) is distinct from result then raise exception 'repeat'; end if;
    if public.uppibbo_hit('register',other_name)->>'error' is distinct from 'locked' then raise exception 'second registration'; end if;
    if public.uppibbo_hit('start',other_name)->>'error' is distinct from 'locked' then raise exception 'second start'; end if;
    if public.uppibbo_hit('register',other_browser) is distinct from result then raise exception 'separate browser'; end if;
    ticket := public.uppibbo_hit('start',request);
    if ticket->>'run' is null then raise exception 'start'; end if;
    played := ticket||jsonb_build_object('n',player,'browser',browser,'ms',4260,'at',at_ms,'meters',0);
    if public.uppibbo_hit('finish',played||jsonb_build_object('n',player||'b'))->>'error' is distinct from 'locked' then
        raise exception 'second finish';
    end if;
    if public.uppibbo_hit('finish',played||jsonb_build_object('browser',other_browser->>'browser'))->>'error' is distinct from 'round' then
        raise exception 'browser mismatch';
    end if;
    result := public.uppibbo_hit('finish',played);
    if (result->>'week')::numeric is distinct from 4600 then raise exception 'finish'; end if;
    if public.uppibbo_hit('finish',played)->>'error' is distinct from 'round' then raise exception 'replay'; end if;
    result := public.uppibbo_hit('ranking',request);
    if jsonb_array_length(result->'recent')<>1 or (result->'recent'->0->>'meters')::numeric<>4600 then raise exception 'ranking'; end if;
end;
$test$;
set local role anon;
do $test$
begin
    perform public.uppibbo_hit('ranking','{}'::jsonb);
    raise exception 'unexpected access';
exception when insufficient_privilege then null;
end;
$test$;
rollback;
