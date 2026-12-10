-- REVIEW / APPROVAL REQUIRED. Do not run automatically on production.
-- Adds Japanese to the existing Hybrid Collections model. No user rows are backfilled.
-- Requires verified Phase 2, words.learning_details, and existing capture/duplicate guards.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$declare signature text; installed regprocedure;begin
 foreach signature in array array['public.noted_japanese_bank()','public.noted_japanese_discover(uuid,text,text)','public.noted_japanese_preferences(uuid,jsonb)'] loop
  installed:=to_regprocedure(signature);if installed is not null and obj_description(installed,'pg_proc') is distinct from 'noted-japanese-v1' then raise exception 'Unmarked Japanese function collision: %',signature;end if;
 end loop;
 if exists(select 1 from pg_class where oid in ('public.learning_languages'::regclass,'public.learning_collections'::regclass,'public.words'::regclass) and not relrowsecurity) then raise exception 'Owner RLS must be enabled';end if;
 if to_regprocedure('public.noted_collections_snapshot()') is null or to_regclass('public.words') is null then raise exception 'Verified Collections installation required';end if;
 if not exists(select 1 from pg_attribute where attrelid='public.words'::regclass and attname='learning_details' and not attisdropped) then raise exception 'Learning details column required';end if;
 if not exists(select 1 from pg_constraint where conrelid='public.learning_collections'::regclass and conname='learning_collections_proficiency_level_check' and pg_get_constraintdef(oid) like '%A1%') then raise exception 'Unexpected level constraint; review before migration';end if;
end $$;
insert into public.learning_languages(code,label,tts_locale,can_explain) values('ja-JP','Japanese','ja-JP',false) on conflict(code) do nothing;
do $$begin if not exists(select 1 from public.learning_languages where code='ja-JP' and tts_locale='ja-JP' and can_explain=false) then raise exception 'Unexpected Japanese catalog entry';end if;end $$;
alter table public.learning_collections drop constraint learning_collections_proficiency_level_check;
alter table public.learning_collections add constraint learning_collections_proficiency_level_check check(
 (target_language='ja-JP' and proficiency_level in ('unspecified','N5','N4','N3','N2','N1')) or
 (target_language<>'ja-JP' and proficiency_level in ('unspecified','beginner','intermediate','advanced','A1','A2','B1','B2','C1','C2'))
) not valid;
alter table public.learning_collections validate constraint learning_collections_proficiency_level_check;

-- Reviewed seed content, not AI or claimed official JLPT vocabulary.
create or replace function public.noted_japanese_bank() returns setof jsonb language sql immutable set search_path='' as $body$ select value from jsonb_array_elements($bank$[{"id":"ja-N5-01","word":"学校","reading":{"text":"学校","kana":"がっこう","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"学校","en":"school"},"example":"学校は駅の近くにあります。","exampleTranslation":{"zh-CN":"学校在车站附近。","en":"The school is near the station."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N5-02","word":"水","reading":{"text":"水","kana":"みず","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"水","en":"water"},"example":"水を一杯ください。","exampleTranslation":{"zh-CN":"请给我一杯水。","en":"A glass of water, please."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N5-03","word":"食べる","reading":{"text":"食べる","kana":"たべる","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"吃","en":"eat"},"example":"毎朝、家で朝ご飯を食べる。","exampleTranslation":{"zh-CN":"每天早上在家吃早饭。","en":"I eat breakfast at home every morning."},"partOfSpeech":"verb","item_type":"word"},{"id":"ja-N5-04","word":"電車","reading":{"text":"電車","kana":"でんしゃ","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"电车","en":"train"},"example":"電車で学校に行きます。","exampleTranslation":{"zh-CN":"我坐电车去学校。","en":"I go to school by train."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N5-05","word":"ありがとう","reading":{"text":"ありがとう","kana":"ありがとう","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"谢谢","en":"thank you"},"example":"手伝ってくれてありがとう。","exampleTranslation":{"zh-CN":"谢谢你帮忙。","en":"Thank you for helping me."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N5-06","word":"コーヒー","reading":{"text":"コーヒー","kana":"コーヒー","source":"noted-curated"},"level":"N5","meaning":{"zh-CN":"咖啡","en":"coffee"},"example":"コーヒーを一杯飲みます。","exampleTranslation":{"zh-CN":"我喝一杯咖啡。","en":"I will have a cup of coffee."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N4-01","word":"予定","reading":{"text":"予定","kana":"よてい","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"计划；安排","en":"plan; schedule"},"example":"週末の予定を教えてください。","exampleTranslation":{"zh-CN":"请告诉我周末的安排。","en":"Please tell me your plans for the weekend."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N4-02","word":"約束","reading":{"text":"約束","kana":"やくそく","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"约定","en":"promise; appointment"},"example":"友達との約束を忘れました。","exampleTranslation":{"zh-CN":"我忘了和朋友的约定。","en":"I forgot my appointment with a friend."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N4-03","word":"予約","reading":{"text":"予約","kana":"よやく","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"预约；预订","en":"reservation"},"example":"ホテルの予約を確認しました。","exampleTranslation":{"zh-CN":"我确认了酒店预订。","en":"I checked my hotel reservation."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N4-04","word":"間に合う","reading":{"text":"間に合う","kana":"まにあう","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"赶得上","en":"be in time"},"example":"今出れば、電車に間に合う。","exampleTranslation":{"zh-CN":"现在出发的话，就赶得上电车。","en":"If we leave now, we can catch the train."},"partOfSpeech":"verb","item_type":"word"},{"id":"ja-N4-05","word":"楽しみ","reading":{"text":"楽しみ","kana":"たのしみ","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"期待；盼头","en":"something to look forward to"},"example":"旅行が楽しみです。","exampleTranslation":{"zh-CN":"我很期待这次旅行。","en":"I am looking forward to the trip."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N4-06","word":"お世話になりました","reading":{"text":"お世話になりました","kana":"おせわになりました","source":"noted-curated"},"level":"N4","meaning":{"zh-CN":"承蒙照顾了","en":"thank you for all your help"},"example":"先月は大変お世話になりました。","exampleTranslation":{"zh-CN":"上个月承蒙您多方照顾。","en":"Thank you for all your help last month."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N3-01","word":"状況","reading":{"text":"状況","kana":"じょうきょう","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"情况；状况","en":"situation"},"example":"現在の状況を説明してください。","exampleTranslation":{"zh-CN":"请说明目前的情况。","en":"Please explain the current situation."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N3-02","word":"確認","reading":{"text":"確認","kana":"かくにん","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"确认","en":"confirmation; checking"},"example":"内容の確認をお願いします。","exampleTranslation":{"zh-CN":"请确认内容。","en":"Please check the contents."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N3-03","word":"提案","reading":{"text":"提案","kana":"ていあん","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"提议；建议","en":"proposal; suggestion"},"example":"会議で新しい提案をしました。","exampleTranslation":{"zh-CN":"我在会议上提出了新建议。","en":"I made a new suggestion at the meeting."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N3-04","word":"気になる","reading":{"text":"気になる","kana":"きになる","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"在意；挂心","en":"be on one’s mind"},"example":"その言葉が少し気になる。","exampleTranslation":{"zh-CN":"我有点在意那句话。","en":"That remark is bothering me a little."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N3-05","word":"納得","reading":{"text":"納得","kana":"なっとく","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"理解并接受","en":"acceptance after understanding"},"example":"説明を聞いて納得しました。","exampleTranslation":{"zh-CN":"听过说明后，我理解并接受了。","en":"After hearing the explanation, I was convinced."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N3-06","word":"念のため","reading":{"text":"念のため","kana":"ねんのため","source":"noted-curated"},"level":"N3","meaning":{"zh-CN":"以防万一","en":"just in case"},"example":"念のため、もう一度確認します。","exampleTranslation":{"zh-CN":"以防万一，我再确认一次。","en":"I will check once more, just in case."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N2-01","word":"妥協","reading":{"text":"妥協","kana":"だきょう","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"妥协","en":"compromise"},"example":"双方が妥協する必要があります。","exampleTranslation":{"zh-CN":"双方都有必要作出妥协。","en":"Both sides need to compromise."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N2-02","word":"矛盾","reading":{"text":"矛盾","kana":"むじゅん","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"矛盾","en":"contradiction"},"example":"その説明には矛盾があります。","exampleTranslation":{"zh-CN":"那个解释存在矛盾。","en":"There is a contradiction in that explanation."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N2-03","word":"見直す","reading":{"text":"見直す","kana":"みなおす","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"重新审视；修订","en":"review; reconsider"},"example":"計画を見直す必要があります。","exampleTranslation":{"zh-CN":"有必要重新审视计划。","en":"We need to review the plan."},"partOfSpeech":"verb","item_type":"word"},{"id":"ja-N2-04","word":"配慮","reading":{"text":"配慮","kana":"はいりょ","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"关照；体谅","en":"consideration for others"},"example":"周囲への配慮を忘れないでください。","exampleTranslation":{"zh-CN":"请别忘了顾及周围的人。","en":"Please remember to be considerate of others."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N2-05","word":"一方で","reading":{"text":"一方で","kana":"いっぽうで","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"另一方面","en":"on the other hand"},"example":"便利な一方で、費用もかかります。","exampleTranslation":{"zh-CN":"便利的另一方面，也会产生费用。","en":"It is convenient, but it also costs money."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N2-06","word":"差し支えない","reading":{"text":"差し支えない","kana":"さしつかえない","source":"noted-curated"},"level":"N2","meaning":{"zh-CN":"不妨；没有妨碍","en":"be acceptable; cause no problem"},"example":"ここで待っても差し支えない。","exampleTranslation":{"zh-CN":"在这里等也没有关系。","en":"It is fine to wait here."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N1-01","word":"曖昧","reading":{"text":"曖昧","kana":"あいまい","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"含糊；模棱两可","en":"ambiguous; vague"},"example":"曖昧な返事では判断できません。","exampleTranslation":{"zh-CN":"含糊的答复让人无法判断。","en":"I cannot decide based on a vague answer."},"partOfSpeech":"adjective","item_type":"word"},{"id":"ja-N1-02","word":"顕著","reading":{"text":"顕著","kana":"けんちょ","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"显著","en":"pronounced; marked"},"example":"今年は顕著な変化が見られます。","exampleTranslation":{"zh-CN":"今年出现了显著变化。","en":"There is a marked change this year."},"partOfSpeech":"adjective","item_type":"word"},{"id":"ja-N1-03","word":"示唆","reading":{"text":"示唆","kana":"しさ","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"暗示；启示","en":"suggestion; implication"},"example":"その結果は重要な示唆を含んでいます。","exampleTranslation":{"zh-CN":"那个结果包含重要启示。","en":"The result has important implications."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N1-04","word":"折衷","reading":{"text":"折衷","kana":"せっちゅう","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"折中","en":"a compromise between approaches"},"example":"二つの案を折衷しました。","exampleTranslation":{"zh-CN":"我们折中了两个方案。","en":"We combined elements of the two proposals."},"partOfSpeech":"noun","item_type":"word"},{"id":"ja-N1-05","word":"本末転倒","reading":{"text":"本末転倒","kana":"ほんまつてんとう","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"本末倒置","en":"putting the means before the end"},"example":"手段が目的になっては本末転倒です。","exampleTranslation":{"zh-CN":"把手段当成目的就是本末倒置。","en":"It defeats the purpose if the means become the end."},"partOfSpeech":"expression","item_type":"expression"},{"id":"ja-N1-06","word":"一概に","reading":{"text":"一概に","kana":"いちがいに","source":"noted-curated"},"level":"N1","meaning":{"zh-CN":"一概；笼统地","en":"across the board; without qualification"},"example":"一概に悪いとは言えません。","exampleTranslation":{"zh-CN":"不能一概说是坏事。","en":"We cannot say it is bad in every case."},"partOfSpeech":"adverb","item_type":"word"}]$bank$::jsonb); $body$;
comment on function public.noted_japanese_bank() is 'noted-japanese-v1';
revoke all on function public.noted_japanese_bank() from public,anon,authenticated;

-- A bounded Discover history lives in this Collection's existing preferences JSON.
-- A non-key row lock serialises retries while permitting concurrent word FK checks.
create or replace function public.noted_japanese_discover(p_collection uuid,p_action text default 'get',p_item text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); c public.learning_collections; s jsonb; candidate jsonb; lvl text; batch jsonb; saved uuid; payload jsonb;
begin
 if actor is null then raise exception 'Sign in first' using errcode='42501';end if;
 if p_action not in ('get','know','save','next') then raise exception 'Unsupported action';end if;
 select * into c from public.learning_collections where id=p_collection and user_id=actor and target_language='ja-JP' for no key update;
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;
 lvl:=case when c.proficiency_level in ('N5','N4','N3','N2','N1') then c.proficiency_level else 'N5' end;
 s:=c.preferences->'japanese_discover_v1';
 if s is null then s:=jsonb_build_object('version',1,'level',lvl,'batch','[]'::jsonb,'responses','{}'::jsonb);end if;
 if p_action in ('know','save') then
  if s->'responses' ? p_item then return s;end if;
  if not (s->'batch' ? p_item) then raise exception 'Stale Discover item';end if;
  -- Enforce the first outstanding item; a stale tap cannot rate a different entry.
  if p_item is distinct from (select value from jsonb_array_elements_text(s->'batch') where not (s->'responses' ? value) limit 1) then raise exception 'Stale Discover position';end if;
  select item into candidate from public.noted_japanese_bank() item where item->>'id'=p_item;
  if candidate is null then raise exception 'Unknown vocabulary';end if;
  if p_action='save' then
   select id into saved from public.words where user_id=actor and collection_id=c.id and lower(btrim(normalize(word,NFKC)))=lower(btrim(normalize(candidate->>'word',NFKC))) limit 1;
   if saved is null then
    payload:=jsonb_build_object('source','reference','reference','noted-japanese-v1','reading',candidate->'reading','partOfSpeech',candidate->>'partOfSpeech','explanationLanguage',c.explanation_language,'exampleTranslation',candidate->'exampleTranslation'->>c.explanation_language);
    begin
     insert into public.words(user_id,collection_id,word,meaning,example,item_type,due_at,interval_days,learning_details)
     values(actor,c.id,candidate->>'word',candidate->'meaning'->>c.explanation_language,candidate->>'example',candidate->>'item_type',now(),0,payload) returning id into saved;
    exception when unique_violation then
     select id into saved from public.words where user_id=actor and collection_id=c.id and lower(btrim(normalize(word,NFKC)))=lower(btrim(normalize(candidate->>'word',NFKC))) limit 1;
     if saved is null then raise;end if;
    end;
   end if;
  end if;
  s:=jsonb_set(s,'{responses}',(s->'responses')||jsonb_build_object(p_item,jsonb_build_object('action',p_action,'library_id',saved,'at',now())));
 elsif p_action='next' and exists(select 1 from jsonb_array_elements_text(s->'batch') where not (s->'responses' ? value)) then
  raise exception 'Finish the current batch first';
 end if;
 if p_action='next' or s->>'level'<>lvl or jsonb_array_length(s->'batch')=0 then
  select coalesce(jsonb_agg(item->>'id' order by item->>'id'),'[]') into batch from (
   select item from public.noted_japanese_bank() item where item->>'level'=lvl and not (s->'responses' ? (item->>'id'))
   and not exists(select 1 from public.words w where w.user_id=actor and w.collection_id=c.id and lower(btrim(normalize(w.word,NFKC)))=lower(btrim(normalize(item->>'word',NFKC))))
   order by item->>'id' limit 10
  ) selected;
  s:=s||jsonb_build_object('level',lvl,'batch',batch);
 end if;
 if c.preferences->'japanese_discover_v1' is distinct from s then update public.learning_collections set preferences=jsonb_set(preferences,'{japanese_discover_v1}',s) where id=c.id and user_id=actor;end if;
 return s;
end $$;
comment on function public.noted_japanese_discover(uuid,text,text) is 'noted-japanese-v1';
revoke all on function public.noted_japanese_discover(uuid,text,text) from public,anon;
grant execute on function public.noted_japanese_discover(uuid,text,text) to authenticated;

-- Merge only user-facing pronunciation/reading preferences; never replace Discover history.
create or replace function public.noted_japanese_preferences(p_collection uuid,p_preferences jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); patch jsonb;begin
 if actor is null then raise exception 'Sign in first' using errcode='42501';end if;
 if jsonb_typeof(p_preferences) is distinct from 'object' then raise exception 'Invalid preferences';end if;
 select coalesce(jsonb_object_agg(key,value),'{}') into patch from jsonb_each(p_preferences) where key in ('auto_pronunciation','furigana','romaji') and jsonb_typeof(value)='boolean';
 update public.learning_collections set preferences=preferences||patch where id=p_collection and user_id=actor and target_language='ja-JP';
 if not found then raise exception 'Collection unavailable' using errcode='42501';end if;return true;
end $$;
comment on function public.noted_japanese_preferences(uuid,jsonb) is 'noted-japanese-v1';
revoke all on function public.noted_japanese_preferences(uuid,jsonb) from public,anon;
grant execute on function public.noted_japanese_preferences(uuid,jsonb) to authenticated;

-- Activation is separate: verify fingerprints and japanese_verify.sql before japanese_activate.sql.
commit;
