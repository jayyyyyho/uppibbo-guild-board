-- 한 대만 전용 프로젝트. 원본 명단, 홈페이지 계정, 기존 길드 성적은 넣지 않는다.
create schema hit_private;
revoke all on schema hit_private from public, anon, authenticated;

create table hit_private.gateway (
    singleton boolean primary key default true check (singleton),
    fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$')
);
create table hit_private.plays (
    round_id text primary key check (round_id ~ '^[0-9a-f]{32}$'),
    nickname text not null check (length(nickname) between 1 and 40),
    guild text not null check (guild in ('우화','삐약단','보라')),
    goal integer not null check (goal between 3000 and 5990 and goal % 10 = 0),
    elapsed integer not null check (elapsed between 0 and 10000),
    meters numeric(7,2) not null check (meters between 0 and 10000),
    played_at timestamptz not null default now()
);
create index hit_personal on hit_private.plays(nickname, played_at desc);
alter table hit_private.gateway enable row level security;
alter table hit_private.plays enable row level security;
create policy block_direct_gateway on hit_private.gateway as restrictive for all to anon, authenticated using(false) with check(false);
create policy block_direct_scores on hit_private.plays as restrictive for all to anon, authenticated using(false) with check(false);
revoke all on all tables in schema hit_private from public, anon, authenticated;

-- 운영 게임에서만 사용하는 일회용 도전 번호. 시작할 때 만료된 번호를 정리한다.
create table hit_private.rounds (
    round_id text primary key default replace(gen_random_uuid()::text,'-',''),
    nickname text not null check (length(nickname) between 1 and 40),
    guild text not null check (guild in ('우화','삐약단','보라')),
    goal integer not null check (goal between 3000 and 5990 and goal % 10 = 0),
    browser_hash bytea not null,
    started_at timestamptz not null
);
alter table hit_private.rounds enable row level security;
create policy block_direct_rounds on hit_private.rounds as restrictive for all to anon, authenticated using(false) with check(false);
revoke all on hit_private.rounds from public, anon, authenticated;

-- 주간 등록은 게임 기록과 분리한다. 브라우저의 무작위 식별자는 요약값만 보관한다.
create table hit_private.weekly_players (
    week_start timestamptz not null,
    browser_hash bytea not null,
    nickname text not null check (length(nickname) between 1 and 40),
    primary key (week_start, browser_hash)
);
alter table hit_private.weekly_players enable row level security;
create policy block_direct_weekly_players on hit_private.weekly_players as restrictive for all to anon, authenticated using(false) with check(false);
revoke all on hit_private.weekly_players from public, anon, authenticated;

-- 운영 함수와 검증된 로컬 서버만 호출한다. PostgREST에는 invoker 함수 하나만 노출한다.
create or replace function hit_private.dispatch(op text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    web boolean := coalesce(current_setting('role', true) = 'service_role', false);
    ticket hit_private.rounds%rowtype;
    stamp timestamptz;
    elapsed_ms integer;
    gap integer;
    distance numeric;
    gate text := nullif(current_setting('request.headers',true),'')::jsonb->>'x-hit-gate';
    player text := payload->>'n';
    week_start_kr timestamptz := date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
    browser_key bytea;
    registered text;
    monday_ms bigint := (extract(epoch from week_start_kr)*1000)::bigint;
    output jsonb;
begin
    if not web and (gate is null or not exists (
        select 1 from hit_private.gateway
        where fingerprint = encode(sha256(convert_to(gate,'UTF8')),'hex')
    )) then
        raise insufficient_privilege using message = 'access denied';
    end if;

    if op in ('register', 'check', 'start', 'finish') then
        if coalesce(payload->>'browser','') !~ '^[a-f0-9]{32}$' or player is null then
            return '{"error":"browser"}'::jsonb;
        end if;
        browser_key := sha256(convert_to((payload->>'browser') || ':' || monday_ms::text, 'UTF8'));
        if op = 'register' then
            -- 경계 시각을 넘어 열린 확인창에서 다음 주 캐릭터가 자동 확정되지 않게 한다.
            if payload->>'monday' is distinct from monday_ms::text then
                return '{"error":"week"}'::jsonb;
            end if;
            delete from hit_private.weekly_players wp where wp.week_start < week_start_kr;
            -- 다른 탭이 먼저 등록했다면 기존 닉네임을 덮어쓰지 않는다.
            insert into hit_private.weekly_players(week_start,browser_hash,nickname)
            values(week_start_kr,browser_key,player) on conflict do nothing;
        end if;
        select wp.nickname into registered from hit_private.weekly_players wp
            where wp.week_start=week_start_kr and wp.browser_hash=browser_key;
        if registered is null then return '{"error":"unregistered"}'::jsonb; end if;
        if registered <> player then
            return jsonb_build_object('error','locked','n',registered,'monday',monday_ms);
        end if;
        if op in ('register','check') then
            return jsonb_build_object('n',registered,'monday',monday_ms);
        end if;
    end if;

    if web and op in ('start', 'finish') then
        -- 도착 시간은 길드원 명단 조회 전 운영 함수가 찍은 시각이다.
        stamp := to_timestamp((payload->>'at')::bigint / 1000.0);
        if stamp is null or abs(extract(epoch from now()-stamp)) > 15 then
            return '{"error":"round"}'::jsonb;
        end if;
        if op = 'start' then
            perform pg_advisory_xact_lock(hashtextextended(player, 0));
            delete from hit_private.rounds where started_at < now()-interval '30 seconds';
            if (select count(*) from hit_private.rounds where nickname=player) >= 6 then
                return '{"error":"busy"}'::jsonb;
            end if;
            insert into hit_private.rounds(nickname,guild,goal,started_at,browser_hash)
            values(player,payload->>'g',(payload->>'goal')::int,stamp,browser_key) returning * into ticket;
            return jsonb_build_object('run',ticket.round_id);
        end if;
        delete from hit_private.rounds where round_id=payload->>'run' and nickname=player
            and browser_hash=browser_key and started_at>=week_start_kr returning * into ticket;
        if not found or stamp < ticket.started_at or stamp-ticket.started_at >= interval '30 seconds' then
            return '{"error":"round"}'::jsonb;
        end if;
        elapsed_ms := (payload->>'ms')::int;
        if elapsed_ms is null or elapsed_ms not between 0 and 10000 or
           abs(elapsed_ms - least(10000,extract(epoch from stamp-ticket.started_at)*1000)) > 1500 then
            return '{"error":"elapsed"}'::jsonb;
        end if;
        -- 브라우저가 보낸 거리는 쓰지 않는다. 시작 때 등록한 목표로 hit-rules.js와 동일하게 계산한다.
        gap := abs(ticket.goal-elapsed_ms);
        distance := case
            when gap <= 10 then 10000 - gap*150
            when gap <= 30 then 8500 - (gap-10)*100
            when gap <= 50 then 6500 - (gap-30)*75
            when gap <= 100 then 5000 - (gap-50)*40
            when gap <= 300 then 3000 - (gap-100)*11
            when gap <= 500 then 800 - (gap-300)*3
            else 200 - (gap-500)*0.026
        end;
        payload := jsonb_build_object('run',ticket.round_id,'g',ticket.guild,'goal',ticket.goal,
                                      'ms',elapsed_ms,'meters',round(distance,2));
    end if;

    if op = 'finish' then
        perform pg_advisory_xact_lock(hashtextextended(player, 0));
        insert into hit_private.plays(round_id,nickname,guild,goal,elapsed,meters)
        values(payload->>'run',player,payload->>'g',(payload->>'goal')::int,
               (payload->>'ms')::int,(payload->>'meters')::numeric)
        on conflict do nothing;
        if not found then return '{"error":"round"}'::jsonb; end if;

        -- 공동 순위 판정용 상위 3판씩과 내 최근 10판만 유지한다.
        with ordered as (
            select round_id,
              row_number() over(partition by guild order by meters desc, played_at, round_id) overall,
              row_number() over(partition by guild, (played_at>=week_start_kr) order by meters desc, played_at, round_id) weekly,
              row_number() over(order by played_at desc,round_id) recent, played_at
            from hit_private.plays where nickname=player
        )
        delete from hit_private.plays where round_id in
            (select round_id from ordered where overall>3 and (played_at<week_start_kr or weekly>3) and recent>10);
        return (select jsonb_build_object('best',max(meters),'week',max(meters) filter(where played_at>=week_start_kr))
                from hit_private.plays where nickname=player and guild=payload->>'g');
    elsif op = 'ranking' then
        with ordered as (
            select played_at,nickname,
              jsonb_build_object('n',nickname,'g',guild,'meters',meters,
                'at',floor(extract(epoch from played_at)*1000)::bigint) summary,
              row_number() over(partition by nickname, guild order by meters desc,played_at,round_id) overall,
              row_number() over(partition by nickname, guild, (played_at>=week_start_kr) order by meters desc,played_at,round_id) weekly,
              row_number() over(partition by nickname order by played_at desc,round_id) recent
            from hit_private.plays
        )
        select jsonb_build_object(
            'best', coalesce(jsonb_agg(summary) filter(where overall<=3),'[]'::jsonb),
            'weekly', coalesce(jsonb_agg(summary) filter(where played_at>=week_start_kr and weekly<=3),'[]'::jsonb),
            'recent', coalesce(jsonb_agg(summary order by played_at desc) filter(where nickname=player and recent<=10),'[]'::jsonb)
        ) into output from ordered;
        return output;
    end if;
    return '{"error":"operation"}'::jsonb;
end;
$$;
revoke all on function hit_private.dispatch(text,jsonb) from public, anon, authenticated;
grant usage on schema hit_private to anon, service_role;
grant execute on function hit_private.dispatch(text,jsonb) to anon, service_role;

create function public.uppibbo_hit(op text, payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
    select hit_private.dispatch(op,payload);
$$;
revoke all on function public.uppibbo_hit(text,jsonb) from public, anon, authenticated;
grant execute on function public.uppibbo_hit(text,jsonb) to anon, service_role;
notify pgrst, 'reload schema';
