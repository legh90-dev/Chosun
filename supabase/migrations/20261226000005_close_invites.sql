-- v0.10.0 공개 회원가입: 쓰지 않는 초대 코드 함수를 아무도 부르지 못하게 닫는다.
-- 새 가입 함수가 배포된 뒤에 적용한다. 표와 기록, 함수는 남겨 두므로 권한만 돌려주면 다시 쓸 수 있다.
revoke execute on function public.admin_create_invite, public.admin_invites, public.admin_revoke_invite, public.signup_check, public.signup_finish from public, anon, authenticated, service_role;
