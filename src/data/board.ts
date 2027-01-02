import type { ItemStack } from '../characters/Inventory';

/** 마을 게시판의 갈래와 한도. 한도는 DB(20261227000011_board.sql, 20270102000015_market.sql)도 따로 지킨다 */
export type BoardId = 'notice' | 'free' | 'trade';
export const BOARD_LABEL: Record<BoardId, string> = { notice: '공지사항', free: '자유게시판', trade: '아이템 매매' };
export const BOARD_PAGE = 10;
export const TITLE_MAX = 40;
export const BODY_MAX = 1000;
export const PRICE_MAX = 1_000_000_000_000;

export type TradeStatus = 'open' | 'sold' | 'closed';
export const TRADE_LABEL: Record<TradeStatus, string> = { open: '판매 중', sold: '판매 완료', closed: '판매 종료' };
/** 팔 아이템. 온라인에서는 글을 올릴 때 서버가 가방에서 빼어 맡아 둔다 */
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
  /** held는 서버가 아이템을 맡아 두어 살 수 있는 글인지, own은 내가 올린 것인지 */
  item?: TradeOffer & { status: TradeStatus; held?: boolean; own?: boolean };
}
export interface Post extends PostLine { body: string }
/** admin은 내가 공지를 쓸 수 있는 관리자인지 */
export interface PostList { admin: boolean; total: number; rows: PostLine[] }
export interface PostQuery { board: BoardId; page: number; search: string; onlyOpen: boolean }
export interface PostDraft { board: BoardId; title: string; body: string; pinned: boolean; offer: (TradeOffer & { uid: number }) | null }
/** 수령함의 한 줄. sold면 대금을, 아니면 아이템을 찾는다 */
export interface BoxItem extends TradeOffer { id: number; sold: boolean }

/** 실패하면 code에 까닭이 담긴 오류를 던진다 */
export interface BoardApi {
  list(q: PostQuery): Promise<PostList>;
  read(id: number): Promise<Post>;
  /** 새 글의 번호. request가 같으면 다시 보내도 한 편만 생긴다 */
  write(draft: PostDraft, request: string): Promise<number>;
  edit(id: number, draft: PostDraft): Promise<void>;
  remove(id: number): Promise<void>;
  finish(id: number, result: 'sold' | 'closed'): Promise<void>;
  /** 맡아 둔 것을 산다. price는 화면에서 본 값이며 그사이 바뀌었으면 사지 않는다 */
  buy(id: number, price: number): Promise<void>;
  /** 판 대금과 팔지 못한 아이템 가운데 찾아가지 않은 것 */
  box(): Promise<BoxItem[]>;
  collect(id: number): Promise<void>;
}
