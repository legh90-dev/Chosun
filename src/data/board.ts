import type { ItemStack } from '../characters/Inventory';

/** 마을 게시판의 갈래와 한도. 한도는 DB(20261227000011_board.sql)도 따로 지킨다 */
export type BoardId = 'notice' | 'free' | 'trade';
export const BOARD_LABEL: Record<BoardId, string> = { notice: '공지사항', free: '자유게시판', trade: '아이템 매매' };
export const BOARD_PAGE = 10;
export const TITLE_MAX = 40;
export const BODY_MAX = 1000;
export const PRICE_MAX = 1_000_000_000_000;

export type TradeStatus = 'open' | 'sold' | 'closed';
export const TRADE_LABEL: Record<TradeStatus, string> = { open: '판매 중', sold: '판매 완료', closed: '판매 종료' };
/** 팔고 싶은 아이템. 글일 뿐이며 아이템을 묶거나 옮기지 않는다 */
export interface TradeOffer extends Pick<ItemStack, 'itemId' | 'enhancementLevel' | 'count'> { price: number }
export interface PostLine {
  id: number;
  board: BoardId;
  title: string;
  author: string;
  /** 관리자가 쓴 글 */
  staff: boolean;
  pinned: boolean;
  at: number;
  editedAt: number | null;
  canEdit: boolean;
  canDelete: boolean;
  item?: TradeOffer & { status: TradeStatus };
}
export interface Post extends PostLine { body: string }
/** admin은 내가 공지를 쓸 수 있는 관리자인지 */
export interface PostList { admin: boolean; total: number; rows: PostLine[] }
export interface PostQuery { board: BoardId; page: number; search: string; onlyOpen: boolean }
export interface PostDraft { board: BoardId; title: string; body: string; pinned: boolean; offer: TradeOffer | null }

/** 실패하면 code에 까닭이 담긴 오류를 던진다 */
export interface BoardApi {
  list(q: PostQuery): Promise<PostList>;
  read(id: number): Promise<Post>;
  /** 새 글의 번호. request가 같으면 다시 보내도 한 편만 생긴다 */
  write(draft: PostDraft, request: string): Promise<number>;
  edit(id: number, draft: PostDraft): Promise<void>;
  remove(id: number): Promise<void>;
  finish(id: number, result: 'sold' | 'closed'): Promise<void>;
}
