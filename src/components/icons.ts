/**
 * The icons the customer side draws, by the comps' Lucide names (Lucide 0.469
 * on the boards; the same names in `lucide-react`). One map, so a board's icon
 * name is the code's, and only these are bundled.
 */
import {
  ArrowLeft, Award, BookMarked, BookOpen, CalendarDays, Check, ChevronRight, CircleAlert, CircleCheck, CirclePause, CircleX,
  Globe, Hourglass, House, Info, Layers, LayoutGrid, LoaderCircle, Lock, LogOut, Mail, MessageSquare, NotebookPen, Receipt,
  RefreshCw, Repeat, Search, Smartphone, UserRound, UsersRound, WifiOff, X, type LucideIcon,
} from "lucide-react";

export const ICONS = {
  "arrow-left": ArrowLeft, award: Award, "book-marked": BookMarked, "book-open": BookOpen, "calendar-days": CalendarDays,
  check: Check, "chevron-right": ChevronRight, "circle-alert": CircleAlert, "circle-check": CircleCheck, "circle-pause": CirclePause,
  "circle-x": CircleX, globe: Globe, hourglass: Hourglass, house: House, info: Info, layers: Layers, "layout-grid": LayoutGrid,
  "loader-circle": LoaderCircle, lock: Lock, "log-out": LogOut, mail: Mail, "message-square": MessageSquare, "notebook-pen": NotebookPen,
  receipt: Receipt, "refresh-cw": RefreshCw, repeat: Repeat, search: Search, smartphone: Smartphone, "user-round": UserRound,
  "users-round": UsersRound, "wifi-off": WifiOff, x: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Icons that point a way: mirrored right-to-left (the comps' `data-flip`). */
export const FLIPPED: ReadonlySet<IconName> = new Set(["arrow-left", "chevron-right", "log-out"]);
