-- market.sql을 먼저 되돌린 뒤에 실행한다.
-- 20261227000011_board.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다. 게시글은 모두 사라지므로 필요하면 private.posts를 따로 보관한다.
drop function public.ranking_by(int, text);
drop function public.board_finish(bigint, text);
drop function public.board_delete(bigint);
drop function public.board_edit(bigint, text, text, boolean, bigint);
drop function public.board_write(text, uuid, text, text, uuid, boolean, jsonb);
drop function public.board_read(bigint);
drop function public.board_list(text, int, text, jsonb, boolean);
drop function private.clean_text(text, boolean);
drop function private.post(bigint);
drop function private.post_view(private.posts, public.profiles, boolean);
drop table private.posts;
