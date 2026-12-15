begin;
do $$
declare a uuid; b uuid; h uuid; m uuid;
begin
 select household_id,user_id into h,a from household_members limit 1;
 select user_id into strict b from household_members where household_id=h and user_id<>a;
 set local role authenticated;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'aal','aal1')::text,true);
 assert not exists(select from household_members);
 perform set_config('request.jwt.claims',json_build_object('sub',a,'aal','aal2','amr',json_build_array(json_build_object('method','phone')))::text,true);
 assert not exists(select from household_members);
 perform set_config('request.jwt.claims',json_build_object('sub',a,'aal','aal2','amr',json_build_array(json_build_object('method','totp')))::text,true);
 begin
 insert into movements(household_id,created_by,direction,currency,amount,category,occurred_on) values(h,b,'income','ARS',10,'Prueba',current_date);
 raise exception 'spoof';
 exception when insufficient_privilege then null; end;
 insert into movements(household_id,direction,currency,amount,category,occurred_on) values(h,'income','ARS',10,'Prueba',current_date) returning id into strict m;
 perform set_config('request.jwt.claims',json_build_object('sub',gen_random_uuid(),'aal','aal2','amr',json_build_array(json_build_object('method','totp')))::text,true);
 assert not exists(select from movements where id=m);
 perform set_config('request.jwt.claims',json_build_object('sub',b,'aal','aal2','amr',json_build_array(json_build_object('method','totp')))::text,true);
 update movements set amount=20,direction='expense' where id=m and created_by=a and revision=0;
 assert found;
 update movements set amount=30 where id=m and revision=0;
 assert not found;
 update movements set archived=true where id=m and revision=1 and created_by=a;
 assert found;
 assert exists(select from record_changes where record_id=m and changed_by=b);
end $$;
select 'ok' as tests;
rollback;
