-- 공개 회원가입을 초대 코드 방식으로 되돌린다. 그 사이에 가입한 계정과 캐릭터는 그대로 남는다.
-- 순서: 이 SQL → 앞의 signup 함수(커밋 182dcfe) 다시 배포 → 화면을 앞의 배포로 되돌리기
grant execute on function public.admin_create_invite, public.admin_invites, public.admin_revoke_invite to authenticated;
grant execute on function public.signup_check, public.signup_finish to service_role;
drop function public.signup_open_check(text, text, text);
drop function public.signup_open(text, uuid);
drop table private.signup_tries;
